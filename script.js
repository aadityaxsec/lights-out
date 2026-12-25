/**
 * Lights Out - IWT Project (Enhanced)
 * Features: 3x3/5x5/7x7, dark mode, color themes, confetti win animation,
 *           score formula (timeLeft*2 - moves), 20 predefined levels per size,
 *           save & resume, tutorial mode.
 */
(() => {
  'use strict';

  // -----------------------------
  // CONSTANTS
  // -----------------------------
  const ROUND_TIME = 180; // 3 minutes
  const MAX_LEVEL = 20;
  const INACTIVITY_LIMIT = 60;
  const INACTIVITY_MIN_TIME = 100;
  const STORAGE_KEY = 'lightsout_iwt_v2';

  const SIZE_CONFIG = {
    3: { label: '3×3', size: 3 },
    5: { label: '5×5', size: 5 },
    7: { label: '7×7', size: 7 }
  };

  // -----------------------------
  // DOM
  // -----------------------------
  const boardEl = document.getElementById('board');
  const timeTextEl = document.getElementById('timeText');
  const moveCountEl = document.getElementById('moveCount');
  const scoreCountEl = document.getElementById('scoreCount');
  const bestCountEl = document.getElementById('bestCount');
  const levelNumEl = document.getElementById('levelNum');
  const levelHintEl = document.getElementById('levelHint');
  const hintBtn = document.getElementById('hintBtn');
  const resetBtn = document.getElementById('resetBtn');
  const restartBtn = document.getElementById('restartBtn');
  const hintCountEl = document.getElementById('hintCount');
  const resetCountEl = document.getElementById('resetCount');
  const soundBtn = document.getElementById('soundBtn');
  const helpBtnTop = document.getElementById('helpBtnTop');
  const themeModeBtn = document.getElementById('themeModeBtn');
  const themeModeIcon = document.getElementById('themeModeIcon');
  const sizeSelector = document.getElementById('sizeSelector');
  const themeSwatches = document.getElementById('themeSwatches');
  const levelsBtn = document.getElementById('levelsBtn');
  const tutorialBtn = document.getElementById('tutorialBtn');
  const scorePopEl = document.getElementById('scorePop');
  const saveNoteEl = document.getElementById('saveNote');
  const confettiLayer = document.getElementById('confettiLayer');

  // Modal
  const modalEl = document.getElementById('modal');
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalClose = document.getElementById('modalClose');
  const modalIcon = document.getElementById('modalIcon');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');
  const modalActions = document.getElementById('modalActions');

  // -----------------------------
  // STATE
  // -----------------------------
  let gridSize = 5;
  let totalCells = 25;
  let board = [];

  let level = 1;
  let completedLevels = { 3: [], 5: [], 7: [] };

  let moveCount = 0;
  let totalMovesThisRun = 0;
  let totalScore = 0;
  let roundsWonThisRun = 0;

  let resetCount = 0;
  let hintCount = 0;

  let bestScores = { 3: 0, 5: 0, 7: 0 };

  let firstMove = true;
  let initFlag = false;
  let restartRequested = false;
  let transitioning = false;

  // Timer
  let timerInterval = null;
  let timeRemaining = ROUND_TIME;
  let timerRunning = false;
  let pausedByBlur = false;
  let noMoveSeconds = 0;

  // Settings
  let soundEnabled = false;
  let colorMode = 'light'; // 'light' | 'dark'
  let colorTheme = 'lime'; // lime | ocean | sunset | violet
  let audioCtx = null;

  // Modal focus
  let lastFocusedBeforeModal = null;
  let ctrlDownAlone = false;

  // -----------------------------
  // UTILITIES
  // -----------------------------
  function pad2(n) { return String(n).padStart(2, '0'); }
  function formatTime(seconds) {
    const s = Math.max(0, seconds);
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Seeded PRNG (deterministic levels)
  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ (t >>> 15), t | 1);
      r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function levelSeed(size, lvl) {
    // Stable seed per (size, level)
    return (size * 10007) + (lvl * 7919) + 12345;
  }

  // -----------------------------
  // LEVELS (PREDEFINED / DETERMINISTIC)
  // -----------------------------
  function getLevelPattern(size, lvl) {
    // Returns an array of cell indices to toggle from solved state.
    // Difficulty increases with level.
    const count = totalCellsFor(size);
    const rnd = mulberry32(levelSeed(size, lvl));

    // Number of toggles grows with level (capped so it's not trivial/too dense)
    const minToggles = size === 3 ? 1 : (size === 5 ? 2 : 3);
    const maxToggles = Math.min(count, size === 3 ? 6 : (size === 5 ? 14 : 20));
    const toggles = Math.round(minToggles + ((lvl - 1) / (MAX_LEVEL - 1)) * (maxToggles - minToggles));

    const picks = [];
    const used = new Set();
    while (picks.length < toggles) {
      const idx = Math.floor(rnd() * count);
      if (!used.has(idx)) {
        used.add(idx);
        picks.push(idx);
      }
    }
    return picks;
  }

  function totalCellsFor(size) { return size * size; }

  function isLevelCompleted(size, lvl) {
    return Array.isArray(completedLevels[size]) && completedLevels[size].includes(lvl);
  }

  function markLevelCompleted(size, lvl) {
    if (!Array.isArray(completedLevels[size])) completedLevels[size] = [];
    if (!completedLevels[size].includes(lvl)) completedLevels[size].push(lvl);
  }

  // -----------------------------
  // STORAGE (SAVE & RESUME)
  // -----------------------------
  function getSavePayload() {
    return {
      version: 2,
      settings: {
        soundEnabled,
        colorMode,
        colorTheme
      },
      bestScores,
      completedLevels,
      game: {
        gridSize,
        level,
        board: board.slice(),
        moveCount,
        totalMovesThisRun,
        totalScore,
        roundsWonThisRun,
        resetCount,
        hintCount,
        timeRemaining,
        firstMove,
        timerRunning,
        pausedByBlur
      }
    };
  }

  function saveState(note) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(getSavePayload()));
      if (note) showSaveNote(note);
    } catch (e) { /* ignore */ }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function applyLoadedState(data) {
    if (data.settings) {
      soundEnabled = data.settings.soundEnabled === true;
      colorMode = data.settings.colorMode === 'dark' ? 'dark' : 'light';
      colorTheme = ['lime', 'ocean', 'sunset', 'violet'].includes(data.settings.colorTheme) ? data.settings.colorTheme : 'lime';
    }
    if (data.bestScores && typeof data.bestScores === 'object') {
      bestScores[3] = Number(data.bestScores[3]) || 0;
      bestScores[5] = Number(data.bestScores[5]) || 0;
      bestScores[7] = Number(data.bestScores[7]) || 0;
    }
    if (data.completedLevels && typeof data.completedLevels === 'object') {
      [3, 5, 7].forEach((s) => {
        if (Array.isArray(data.completedLevels[s])) {
          completedLevels[s] = data.completedLevels[s].filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_LEVEL);
        }
      });
    }

    const g = data.game;
    if (!g || typeof g !== 'object') return false;
    if (![3, 5, 7].includes(g.gridSize)) return false;

    gridSize = g.gridSize;
    totalCells = gridSize * gridSize;
    level = clamp(Number(g.level) || 1, 1, MAX_LEVEL);
    moveCount = Math.max(0, Number(g.moveCount) || 0);
    totalMovesThisRun = Math.max(0, Number(g.totalMovesThisRun) || 0);
    totalScore = Math.max(0, Number(g.totalScore) || 0);
    roundsWonThisRun = Math.max(0, Number(g.roundsWonThisRun) || 0);
    resetCount = Math.max(0, Number(g.resetCount) || 0);
    hintCount = Math.max(0, Number(g.hintCount) || 0);
    timeRemaining = clamp(Number(g.timeRemaining) || ROUND_TIME, 0, ROUND_TIME);
    firstMove = g.firstMove !== false;
    pausedByBlur = g.pausedByBlur === true;
    // We don't auto-run timer on restore; we resume on next interaction if it was running.
    const wasRunning = g.timerRunning === true;

    // Restore board if valid, else rebuild from level
    buildBoard();
    if (Array.isArray(g.board) && g.board.length === totalCells) {
      board = g.board.map(Boolean);
      renderBoard();
      // If board is already solved (edge case), load level fresh
      if (isSolved()) {
        loadLevel(level, false);
      }
    } else {
      loadLevel(level, false);
    }

    // If timer was running, mark as paused so next move resumes
    if (wasRunning && !firstMove && timeRemaining > 0) {
      pausedByBlur = true;
      timerRunning = false;
    }
    return true;
  }

  let saveNoteTimer = null;
  function showSaveNote(msg) {
    saveNoteEl.textContent = msg;
    clearTimeout(saveNoteTimer);
    saveNoteTimer = setTimeout(() => {
      saveNoteEl.textContent = 'Progress auto-saves locally.';
    }, 1800);
  }

  // -----------------------------
  // THEME / SETTINGS
  // -----------------------------
  function applyThemeMode() {
    document.body.setAttribute('data-mode', colorMode);
    const isDark = colorMode === 'dark';
    themeModeBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    themeModeBtn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
    themeModeIcon.innerHTML = isDark
      ? '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>'
      : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  }

  function applyColorTheme() {
    document.body.setAttribute('data-theme', colorTheme);
    themeSwatches.querySelectorAll('.swatch').forEach((btn) => {
      const active = btn.dataset.theme === colorTheme;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function toggleColorMode() {
    colorMode = colorMode === 'dark' ? 'light' : 'dark';
    applyThemeMode();
    saveState('Theme saved.');
  }

  function setColorTheme(theme) {
    if (!['lime', 'ocean', 'sunset', 'violet'].includes(theme)) return;
    colorTheme = theme;
    applyColorTheme();
    saveState('Color theme saved.');
  }

  // -----------------------------
  // SOUND
  // -----------------------------
  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }
  function playTone(freq, duration, type, volume) {
    if (!soundEnabled) return;
    ensureAudioContext();
    if (!audioCtx) return;
    try {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(volume || 0.08, audioCtx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(audioCtx.currentTime);
      osc.stop(audioCtx.currentTime + duration + 0.02);
    } catch (e) { /* ignore */ }
  }
  function sfxClick() { playTone(520, 0.07, 'sine', 0.07); }
  function sfxWin() {
    playTone(660, 0.12, 'sine', 0.08);
    setTimeout(() => playTone(880, 0.16, 'sine', 0.08), 100);
    setTimeout(() => playTone(1100, 0.22, 'sine', 0.07), 220);
  }
  function sfxTick() { playTone(440, 0.04, 'square', 0.02); }

  function updateSoundUI() {
    soundBtn.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
    soundBtn.title = soundEnabled ? 'Sound on (click to mute)' : 'Sound off (click to enable)';
    const icon = document.getElementById('soundIcon');
    icon.innerHTML = soundEnabled
      ? '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>'
      : '<path d="M11 5 6 9H2v6h4l5 4V5z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/>';
  }
  function toggleSound() {
    soundEnabled = !soundEnabled;
    if (soundEnabled) ensureAudioContext();
    updateSoundUI();
    saveState('Sound setting saved.');
    if (soundEnabled) playTone(660, 0.08, 'sine', 0.06);
  }

  // -----------------------------
  // BOARD
  // -----------------------------
  function buildBoard() {
    totalCells = gridSize * gridSize;
    boardEl.innerHTML = '';
    board = new Array(totalCells).fill(false);
    boardEl.style.setProperty('--size', String(gridSize));
    boardEl.className = 'board size-' + gridSize;
    boardEl.setAttribute('aria-label', 'Lights Out ' + gridSize + ' by ' + gridSize + ' grid');

    for (let i = 0; i < totalCells; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell is-off';
      btn.dataset.index = String(i);
      btn.setAttribute('role', 'gridcell');
      btn.setAttribute('aria-label', cellAriaLabel(i, false));
      btn.setAttribute('aria-pressed', 'false');
      btn.innerHTML = bulbSVG();
      btn.addEventListener('click', onCellClick);
      boardEl.appendChild(btn);
    }
  }

  function bulbSVG() {
    return '<svg class="cell__bulb" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
      + '<path d="M9 18h6"/><path d="M10 22h4"/>'
      + '<path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.2 1 2.3V18h6v-1c0-1.1.3-1.7 1-2.3A7 7 0 0 0 12 2z" fill="currentColor" fill-opacity="0.18"/>'
      + '<path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.2 1 2.3V18h6v-1c0-1.1.3-1.7 1-2.3A7 7 0 0 0 12 2z"/>'
      + '</svg>';
  }

  function cellAriaLabel(index, isOn) {
    const row = Math.floor(index / gridSize) + 1;
    const col = (index % gridSize) + 1;
    return 'Row ' + row + ', column ' + col + ', light ' + (isOn ? 'on' : 'off');
  }

  function renderCell(index) {
    const cell = boardEl.children[index];
    if (!cell) return;
    const isOn = !!board[index];
    cell.classList.toggle('is-on', isOn);
    cell.classList.toggle('is-off', !isOn);
    cell.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    cell.setAttribute('aria-label', cellAriaLabel(index, isOn));
  }

  function renderBoard() {
    for (let i = 0; i < totalCells; i++) renderCell(i);
  }

  function indexToRowCol(index) {
    return { row: Math.floor(index / gridSize), col: index % gridSize };
  }
  function rowColToIndex(row, col) { return row * gridSize + col; }

  function toggleCell(index) {
    if (index < 0 || index >= totalCells) return;
    board[index] = !board[index];
    renderCell(index);
  }

  function applyMove(index, countMove) {
    const { row, col } = indexToRowCol(index);
    toggleCell(index);
    if (row > 0) toggleCell(rowColToIndex(row - 1, col));
    if (row < gridSize - 1) toggleCell(rowColToIndex(row + 1, col));
    if (col > 0) toggleCell(rowColToIndex(row, col - 1));
    if (col < gridSize - 1) toggleCell(rowColToIndex(row, col + 1));

    if (countMove) {
      moveCount += 1;
      totalMovesThisRun += 1;
      updateStatsUI();
    }
  }

  function isSolved() {
    for (let i = 0; i < totalCells; i++) if (board[i]) return false;
    return true;
  }

  function loadLevel(lvl, resetMoves) {
    initFlag = true;
    level = clamp(lvl, 1, MAX_LEVEL);
    board.fill(false);
    renderBoard();

    const pattern = getLevelPattern(gridSize, level);
    pattern.forEach((idx) => applyMove(idx, false));

    if (resetMoves) moveCount = 0;
    initFlag = false;
    updateLevelUI();
    updateStatsUI();
  }

  // -----------------------------
  // GAME ACTIONS
  // -----------------------------
  function onCellClick(e) {
    if (transitioning) return;
    const index = Number(e.currentTarget.dataset.index);
    if (Number.isNaN(index)) return;

    if (firstMove && !initFlag) {
      startTimer();
      firstMove = false;
    }
    if (pausedByBlur && !timerRunning && !firstMove && timeRemaining > 0) {
      pausedByBlur = false;
      startTimer();
    }

    applyMove(index, !initFlag);
    noMoveSeconds = 0;
    if (!initFlag) sfxClick();

    if (!initFlag && isSolved()) {
      handleWin();
    } else if (!initFlag) {
      saveState();
    }
  }

  function handleWin() {
    transitioning = true;
    stopTimerInterval();
    timerRunning = false;

    // Compute score: (timeLeft * 2) - moves + level bonus (minimum 10)
    const roundScore = Math.max(10, (timeRemaining * 2) - moveCount + (level * 5));
    totalScore += roundScore;
    roundsWonThisRun += 1;
    markLevelCompleted(gridSize, level);

    if (totalScore > (bestScores[gridSize] || 0)) {
      bestScores[gridSize] = totalScore;
    }

    updateStatsUI();
    updateBestUI();
    showScorePop('+' + roundScore + ' points!');
    sfxWin();
    triggerConfetti();
    boardEl.classList.add('win');

    saveState('Progress saved.');

    const nextLevel = level < MAX_LEVEL ? level + 1 : null;

    setTimeout(() => {
      boardEl.classList.remove('win');

      if (nextLevel) {
        level = nextLevel;
        loadLevel(level, true);
        transitioning = false;
        if (timeRemaining > 0 && !firstMove) {
          startTimer();
        }
        saveState('Level ' + level + ' loaded.');
      } else {
        transitioning = false;
        handleAllLevelsComplete();
      }
    }, 900);
  }

  function handleAllLevelsComplete() {
    stopTimerInterval();
    timerRunning = false;
    const msg = buildRunSummaryHTML(true);
    showModal({
      title: 'All 20 Levels Complete!',
      icon: 'trophy',
      bodyHTML: '<div class="stats-wrap"><div class="stats-highlight">Amazing! You cleared all levels.</div>' + msg + '</div>',
      actions: [
        { label: 'Play Again', primary: true, onClick: () => { closeModal(); fullRestart(); } },
        { label: 'Close', onClick: () => { closeModal(); fullRestart(); } }
      ]
    });
    saveState();
  }

  function resetPuzzle() {
    // Reset current level (rearrange = reload same predefined level), counts as reset.
    resetCount += 1;
    // Per-level reset: just reload the same level pattern and clear moves.
    moveCount = 0;
    noMoveSeconds = 0;
    updateResetUI();
    updateStatsUI();
    loadLevel(level, true);
    showSaveNote('Level reset.');
    saveState();
    sfxClick();
  }

  function fullRestart() {
    stopTimerInterval();
    timerRunning = false;
    restartRequested = false;
    pausedByBlur = false;
    transitioning = false;
    firstMove = true;
    timeRemaining = ROUND_TIME;
    moveCount = 0;
    totalMovesThisRun = 0;
    totalScore = 0;
    roundsWonThisRun = 0;
    resetCount = 0;
    hintCount = 0;
    noMoveSeconds = 0;
    level = 1;
    boardEl.classList.remove('win');
    updateTimerUI();
    updateStatsUI();
    updateBestUI();
    updateResetUI();
    updateHintUI();
    loadLevel(level, true);
    saveState('Game restarted.');
  }

  function requestRestart() {
    if (firstMove && resetCount === 0 && hintCount === 0 && totalScore === 0 && moveCount === 0) {
      showModal({
        title: 'Nothing to restart yet',
        icon: 'info',
        bodyHTML: '<p class="lead">Make a move first, then you can restart the game.</p>',
        actions: [{ label: 'OK', primary: true, onClick: closeModal }]
      });
      return;
    }
    showModal({
      title: 'Restart Game?',
      icon: 'warn',
      bodyHTML: '<p class="lead">This will reset your current run (score, timer, moves, resets) and start again from Level 1.</p>',
      actions: [
        { label: 'Cancel', onClick: closeModal },
        { label: 'Yes, Restart', primary: true, danger: true, onClick: () => { closeModal(); fullRestart(); } }
      ]
    });
  }

  function changeBoardSize(newSize) {
    newSize = Number(newSize);
    if (![3, 5, 7].includes(newSize) || newSize === gridSize) return;

    const doSwitch = () => {
      stopTimerInterval();
      timerRunning = false;
      pausedByBlur = false;
      transitioning = false;
      firstMove = true;
      timeRemaining = ROUND_TIME;
      moveCount = 0;
      totalMovesThisRun = 0;
      totalScore = 0;
      roundsWonThisRun = 0;
      resetCount = 0;
      hintCount = 0;
      noMoveSeconds = 0;
      gridSize = newSize;
      totalCells = gridSize * gridSize;
      level = 1;
      buildBoard();
      updateSizeUI();
      updateTimerUI();
      updateStatsUI();
      updateBestUI();
      updateResetUI();
      updateHintUI();
      loadLevel(level, true);
      saveState('Switched to ' + gridSize + '×' + gridSize + '.');
    };

    const hasProgress = !firstMove || moveCount > 0 || totalScore > 0 || resetCount > 0 || hintCount > 0;
    if (hasProgress) {
      showModal({
        title: 'Change Board Size?',
        icon: 'warn',
        bodyHTML: '<p class="lead">Switching to <strong>' + newSize + '×' + newSize + '</strong> will start a new run for that board size. Your best score is saved.</p>',
        actions: [
          { label: 'Cancel', onClick: () => { closeModal(); updateSizeUI(); } },
          { label: 'Switch', primary: true, onClick: () => { closeModal(); doSwitch(); } }
        ]
      });
    } else {
      doSwitch();
    }
  }

  // -----------------------------
  // TIMER
  // -----------------------------
  function startTimer() {
    stopTimerInterval();
    timerRunning = true;
    pausedByBlur = false;
    timerInterval = setInterval(() => {
      if (!document.hasFocus()) {
        pausedByBlur = true;
        timerRunning = false;
        stopTimerInterval();
        saveState();
        return;
      }
      if (restartRequested) {
        handleRestartAfterTimerStop();
        return;
      }
      timeRemaining -= 1;
      noMoveSeconds += 1;
      updateTimerUI();

      if (noMoveSeconds >= INACTIVITY_LIMIT && timeRemaining > INACTIVITY_MIN_TIME) {
        noMoveSeconds = 0;
        showHurryUp();
      }
      if (timeRemaining <= 0) {
        timeRemaining = 0;
        updateTimerUI();
        handleTimeUp();
      }
      // periodic save every 10 seconds
      if (timeRemaining % 10 === 0) saveState();
    }, 1000);
  }

  function stopTimerInterval() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  }

  function handleTimeUp() {
    stopTimerInterval();
    timerRunning = false;
    firstMove = true;
    const isBest = totalScore > 0 && totalScore >= (bestScores[gridSize] || 0);
    saveState();

    showModal({
      title: "Time's Up!",
      icon: 'clock',
      bodyHTML: '<div class="stats-wrap">' + (isBest ? '<div class="stats-highlight">New Best Score!</div>' : '') + buildRunSummaryHTML(false) + '</div>',
      actions: [
        { label: 'Play Again', primary: true, onClick: () => { closeModal(); fullRestart(); } },
        { label: 'Close', onClick: () => { closeModal(); fullRestart(); } }
      ]
    });
  }

  function buildRunSummaryHTML(allComplete) {
    return '<table class="stats-table">'
      + row('Board', gridSize + '×' + gridSize)
      + row('Level Reached', level + (allComplete ? ' (cleared!)' : ''))
      + row('Rounds Won', roundsWonThisRun)
      + row('Total Score', totalScore)
      + row('Best Score', bestScores[gridSize] || 0)
      + row('Moves', totalMovesThisRun)
      + row('Resets', resetCount)
      + row('Hints', hintCount)
      + '</table>';
    function row(label, value) {
      return '<tr><td>' + escapeHtml(String(label)) + '</td><td>' + escapeHtml(String(value)) + '</td></tr>';
    }
  }

  function showHurryUp() {
    if (modalEl.classList.contains('is-open')) return;
    sfxTick();
    showModal({
      title: 'Hurry Up!',
      icon: 'clock',
      bodyHTML: '<p class="lead">Time is running low. You can still win more rounds!</p>',
      actions: [{ label: 'Keep Going', primary: true, onClick: closeModal }]
    });
  }

  function handleRestartAfterTimerStop() {
    stopTimerInterval();
    timerRunning = false;
    restartRequested = false;
    fullRestart();
  }

  // -----------------------------
  // UI UPDATES
  // -----------------------------
  function updateTimerUI() {
    timeTextEl.textContent = formatTime(timeRemaining);
    timeTextEl.classList.remove('warning', 'danger');
    if (timeRemaining <= 30) timeTextEl.classList.add('danger');
    else if (timeRemaining <= 60) timeTextEl.classList.add('warning');
  }
  function updateStatsUI() {
    moveCountEl.textContent = String(moveCount);
    scoreCountEl.textContent = String(totalScore);
  }
  function updateBestUI() {
    bestCountEl.textContent = String(bestScores[gridSize] || 0);
  }
  function updateResetUI() { resetCountEl.textContent = '(' + resetCount + ')'; }
  function updateHintUI() { hintCountEl.textContent = '(' + hintCount + ')'; }
  function updateLevelUI() {
    levelNumEl.textContent = String(level);
    levelHintEl.textContent = 'Turn all the lights off';
  }
  function updateSizeUI() {
    sizeSelector.querySelectorAll('.segmented__btn').forEach((btn) => {
      const active = Number(btn.dataset.size) === gridSize;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  function showScorePop(text) {
    scorePopEl.textContent = text;
    scorePopEl.classList.add('show');
    setTimeout(() => { scorePopEl.classList.remove('show'); }, 1400);
  }

  // -----------------------------
  // CONFETTI
  // -----------------------------
  function triggerConfetti() {
    confettiLayer.innerHTML = '';
    const colors = getConfettiColors();
    const pieces = 70;
    for (let i = 0; i < pieces; i++) {
      const el = document.createElement('span');
      el.className = 'confetti-piece';
      const sizeW = 6 + Math.random() * 8;
      const sizeH = 10 + Math.random() * 10;
      el.style.left = (Math.random() * 100) + '%';
      el.style.width = sizeW + 'px';
      el.style.height = sizeH + 'px';
      el.style.background = colors[Math.floor(Math.random() * colors.length)];
      el.style.animationDuration = (1.8 + Math.random() * 1.8) + 's';
      el.style.animationDelay = (Math.random() * 0.25) + 's';
      el.style.setProperty('--drift', ((Math.random() - 0.5) * 160) + 'px');
      el.style.setProperty('--spin', ((Math.random() - 0.5) * 720) + 'deg');
      confettiLayer.appendChild(el);
    }
    setTimeout(() => { confettiLayer.innerHTML = ''; }, 3800);
  }

  function getConfettiColors() {
    const map = {
      lime: ['#c6e07a', '#8bc34f', '#ffd54a', '#fff59d', '#7cb342', '#f4ffb0'],
      ocean: ['#8fd8f2', '#3aaed8', '#ffe082', '#b3e5fc', '#1f7fa6', '#e0f7fa'],
      sunset: ['#ffc28f', '#ff9f4f', '#ffd54a', '#ffab91', '#f08a4b', '#fff3e0'],
      violet: ['#d3c0ff', '#ad8ef5', '#ffd54a', '#e1bee7', '#8b6fd6', '#f3e5f5']
    };
    return map[colorTheme] || map.lime;
  }

  // -----------------------------
  // HINT / HELP / LEVELS / TUTORIAL
  // -----------------------------
  function showHint() {
    hintCount += 1;
    updateHintUI();
    saveState();

    let body = '<p class="lead">Use the classic <strong>"chase the lights"</strong> method: clear lights row by row from top to bottom, then finish the last row using a pattern.</p>';

    if (gridSize === 5) {
      body += '<div class="hint-table-wrap"><table class="hint-table" aria-label="Lights Out last row hint table">'
        + '<thead><tr><th>Bottom Row</th><th>Press Top Row</th></tr></thead><tbody>'
        + hintRow('O---O', 'OO---') + hintRow('-O-O-', 'O--O-') + hintRow('OOO--', '-O---')
        + hintRow('--OOO', '---O-') + hintRow('O-OO-', '----O') + hintRow('-OO-O', 'O----')
        + hintRow('OO-OO', '--O--')
        + '</tbody></table></div>'
        + '<p class="hint-note"><strong>O</strong> = light ON, <strong>-</strong> = light OFF. Match the bottom row pattern, press the shown top-row lights, then chase down again.</p>';
    } else if (gridSize === 3) {
      body += '<div class="hint-table-wrap"><table class="hint-table" aria-label="3x3 hint">'
        + '<thead><tr><th>Tip</th><th>What to do</th></tr></thead><tbody>'
        + '<tr><td style="font-family:inherit;letter-spacing:0">Center</td><td style="font-family:inherit;letter-spacing:0;font-size:14px">Pressing center toggles center + 4 neighbors</td></tr>'
        + '<tr><td style="font-family:inherit;letter-spacing:0">Corners</td><td style="font-family:inherit;letter-spacing:0;font-size:14px">Corner affects itself + 2 adjacent sides</td></tr>'
        + '</tbody></table></div>'
        + '<p class="hint-note">For 3×3, try to leave a single simple pattern, then finish with one or two moves. Corners and center are powerful.</p>';
    } else {
      body += '<p class="hint-note">For 7×7, use the same strategy: <strong>chase lights downward</strong> row by row. When only the bottom row remains, use a 7×7 chase table (advanced) or work upward in pairs. Focus on clearing one row at a time.</p>';
    }

    showModal({
      title: 'Hint',
      icon: 'bulb',
      bodyHTML: body,
      actions: [{ label: 'Got it', primary: true, onClick: closeModal }]
    });
  }
  function hintRow(bottom, top) {
    return '<tr><td>' + escapeHtml(bottom) + '</td><td>' + escapeHtml(top) + '</td></tr>';
  }

  function showHelp() {
    const body =
      '<p class="lead">Turn all the lights off to win the round.</p>'
      + '<ul class="rule-list">'
      + '<li><span class="rule-em">Goal:</span> Switch every light off.</li>'
      + '<li><span class="rule-em">How to play:</span> Press any light. It toggles itself and its 4 neighbors (up, down, left, right).</li>'
      + '<li><span class="rule-em">Levels:</span> 20 predefined levels per board size. Solve one to unlock the next.</li>'
      + '<li><span class="rule-em">Scoring:</span> Each win gives points: <strong>(time left × 2) − moves + (level × 5)</strong> (minimum 10).</li>'
      + '<li><span class="rule-em">Timer:</span> 3 minutes for your run. Timer continues across levels.</li>'
      + '<li><span class="rule-em">Board sizes:</span> 3×3 (easy), 5×5 (classic), 7×7 (hard).</li>'
      + '<li><span class="rule-em">Save:</span> Your progress and settings auto-save in this browser.</li>'
      + '</ul>';
    showModal({
      title: 'How to Play',
      icon: 'info',
      bodyHTML: body,
      actions: [{ label: "Let's Play", primary: true, onClick: closeModal }]
    });
  }

  function showLevels() {
    const done = completedLevels[gridSize] || [];
    let html = '<p class="levels-meta">' + gridSize + '×' + gridSize + ' board &middot; ' + done.length + ' / ' + MAX_LEVEL + ' completed</p>';
    html += '<div class="levels-grid">';
    for (let i = 1; i <= MAX_LEVEL; i++) {
      const isCurrent = i === level;
      const isDone = done.includes(i);
      const cls = 'level-pick' + (isCurrent ? ' is-current' : (isDone ? ' is-done' : ''));
      html += '<button type="button" class="' + cls + '" data-level="' + i + '">' + i + '</button>';
    }
    html += '</div>';
    html += '<p class="hint-note">Pick a level to play. Your run score/timer stays the same.</p>';

    showModal({
      title: 'Levels',
      icon: 'grid',
      bodyHTML: html,
      actions: [{ label: 'Close', primary: true, onClick: closeModal }]
    });

    // Wire level buttons
    modalBody.querySelectorAll('.level-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.dataset.level);
        if (!Number.isInteger(lvl)) return;
        closeModal();
        jumpToLevel(lvl);
      });
    });
  }

  function jumpToLevel(lvl) {
    transitioning = false;
    level = clamp(lvl, 1, MAX_LEVEL);
    moveCount = 0;
    noMoveSeconds = 0;
    loadLevel(level, true);
    saveState('Level ' + level + ' loaded.');
  }

  // -----------------------------
  // TUTORIAL MODE
  // -----------------------------
  const tutorialSteps = [
    {
      caption: '<strong>Goal:</strong> Turn <em>all</em> the lights off. This 3×3 board shows some lights ON (glowing).',
      board: [1,0,1,0,1,0,1,0,1],
      focus: -1
    },
    {
      caption: '<strong>How a move works:</strong> Press the center light. It toggles itself and its 4 neighbors (up, down, left, right).',
      board: [1,0,1,0,1,0,1,0,1],
      focus: 4
    },
    {
      caption: '<strong>After pressing center:</strong> the center and its neighbors flipped. Notice how one move changes a pattern.',
      board: [1,1,1,1,0,1,1,1,1],
      focus: 4
    },
    {
      caption: '<strong>Plan your moves:</strong> each press affects a + shape. Try to clear rows from top to bottom ("chase the lights").',
      board: [0,1,0,1,1,1,0,1,0],
      focus: -1
    },
    {
      caption: '<strong>Win!</strong> When every light is off, you clear the level and earn points: <strong>(time left × 2) − moves + (level × 5)</strong>.',
      board: [0,0,0,0,0,0,0,0,0],
      focus: -1
    }
  ];

  let tutorialIndex = 0;

  function showTutorial() {
    tutorialIndex = 0;
    renderTutorialStep();
  }

  function renderTutorialStep() {
    const step = tutorialSteps[tutorialIndex];
    const total = tutorialSteps.length;
    const cells = step.board.map((val, i) => {
      const on = val === 1;
      const focus = i === step.focus ? ' is-focus' : '';
      return '<div class="demo-cell ' + (on ? 'is-on' : 'is-off') + focus + '" aria-label="' + (on ? 'On' : 'Off') + '">'
        + '<svg class="mini-bulb" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'
        + '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.2 1 2.3V18h6v-1c0-1.1.3-1.7 1-2.3A7 7 0 0 0 12 2z"/></svg></div>';
    }).join('');

    const body = '<div class="tutorial-step">'
      + '<p class="tutorial-progress">Step ' + (tutorialIndex + 1) + ' of ' + total + '</p>'
      + '<div class="tutorial-demo size-3" aria-label="Tutorial demo board">' + cells + '</div>'
      + '<p class="tutorial-caption">' + step.caption + '</p>'
      + '</div>';

    const actions = [];
    if (tutorialIndex > 0) {
      actions.push({ label: 'Back', onClick: () => { tutorialIndex -= 1; renderTutorialStep(); } });
    }
    if (tutorialIndex < total - 1) {
      actions.push({ label: 'Next', primary: true, onClick: () => { tutorialIndex += 1; renderTutorialStep(); } });
    } else {
      actions.push({ label: 'Start Playing', primary: true, onClick: closeModal });
    }

    showModal({
      title: 'Tutorial',
      icon: 'info',
      bodyHTML: body,
      actions: actions
    });
  }

  // -----------------------------
  // MODAL SYSTEM
  // -----------------------------
  function iconSVG(type) {
    const icons = {
      bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.2 1 2.3V18h6v-1c0-1.1.3-1.7 1-2.3A7 7 0 0 0 12 2z"/></svg>',
      info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
      warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
      clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
      trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10"/><path d="M17 4v5a5 5 0 0 1-10 0V4"/><path d="M5 8H4a2 2 0 0 0 0 4h1"/><path d="M19 8h1a2 2 0 0 1 0 4h-1"/></svg>'
    };
    return icons[type] || icons.info;
  }

  function showModal({ title, icon, bodyHTML, actions }) {
    lastFocusedBeforeModal = document.activeElement;
    modalIcon.innerHTML = icon ? iconSVG(icon) : '';
    modalTitle.textContent = title || '';
    modalBody.innerHTML = bodyHTML || '';
    modalActions.innerHTML = '';

    (actions || []).forEach((action) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'modal-btn' + (action.primary ? ' modal-btn--primary' : '') + (action.danger ? ' modal-btn--danger' : '');
      btn.textContent = action.label;
      btn.addEventListener('click', () => {
        if (typeof action.onClick === 'function') action.onClick();
      });
      modalActions.appendChild(btn);
    });

    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      const primary = modalActions.querySelector('.modal-btn--primary');
      const target = primary || modalActions.querySelector('button') || modalClose;
      if (target) target.focus();
    });
  }

  function closeModal() {
    if (!modalEl.classList.contains('is-open')) return;
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    modalIcon.innerHTML = '';
    modalTitle.textContent = '';
    modalBody.innerHTML = '';
    modalActions.innerHTML = '';
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      lastFocusedBeforeModal.focus();
      lastFocusedBeforeModal = null;
    }
  }

  function isModalOpen() { return modalEl.classList.contains('is-open'); }

  // -----------------------------
  // KEYBOARD SHORTCUTS
  // -----------------------------
  function handleKeydown(e) {
    if (e.key === 'Escape' && isModalOpen()) { e.preventDefault(); closeModal(); return; }

    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;

    if (e.key === 'Control') { ctrlDownAlone = !e.repeat; return; }
    if (e.ctrlKey || e.metaKey || e.altKey) { ctrlDownAlone = false; return; }
    ctrlDownAlone = false;
    if (isModalOpen()) return;

    const key = e.key.toLowerCase();
    if (key === 'h') { e.preventDefault(); showHint(); }
    else if (key === 'r') { e.preventDefault(); resetPuzzle(); }
    else if (key === 'q') { e.preventDefault(); showHelp(); }
    else if (key === 't') { e.preventDefault(); showTutorial(); }
  }

  function handleKeyup(e) {
    if (e.key === 'Control' && ctrlDownAlone) {
      ctrlDownAlone = false;
      if (!isModalOpen()) requestRestart();
    }
  }

  // -----------------------------
  // EVENTS
  // -----------------------------
  function bindEvents() {
    hintBtn.addEventListener('click', showHint);
    resetBtn.addEventListener('click', resetPuzzle);
    restartBtn.addEventListener('click', requestRestart);
    soundBtn.addEventListener('click', toggleSound);
    helpBtnTop.addEventListener('click', showHelp);
    themeModeBtn.addEventListener('click', toggleColorMode);
    levelsBtn.addEventListener('click', showLevels);
    tutorialBtn.addEventListener('click', showTutorial);

    sizeSelector.querySelectorAll('.segmented__btn').forEach((btn) => {
      btn.addEventListener('click', () => changeBoardSize(Number(btn.dataset.size)));
    });

    themeSwatches.querySelectorAll('.swatch').forEach((btn) => {
      btn.addEventListener('click', () => setColorTheme(btn.dataset.theme));
    });

    modalBackdrop.addEventListener('click', closeModal);
    modalClose.addEventListener('click', closeModal);
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('keyup', handleKeyup);

    window.addEventListener('keydown', (e) => {
      if (e.key === ' ' && e.target && e.target.classList && e.target.classList.contains('cell')) {
        e.preventDefault();
        e.target.click();
      }
    });
  }

  // -----------------------------
  // INIT
  // -----------------------------
  function init() {
    const saved = loadState();
    let resumed = false;

    if (saved) {
      // Apply settings first
      if (saved.settings) {
        soundEnabled = saved.settings.soundEnabled === true;
        colorMode = saved.settings.colorMode === 'dark' ? 'dark' : 'light';
        colorTheme = ['lime', 'ocean', 'sunset', 'violet'].includes(saved.settings.colorTheme) ? saved.settings.colorTheme : 'lime';
      }
      if (saved.bestScores && typeof saved.bestScores === 'object') {
        bestScores[3] = Number(saved.bestScores[3]) || 0;
        bestScores[5] = Number(saved.bestScores[5]) || 0;
        bestScores[7] = Number(saved.bestScores[7]) || 0;
      }
      if (saved.completedLevels && typeof saved.completedLevels === 'object') {
        [3, 5, 7].forEach((s) => {
          if (Array.isArray(saved.completedLevels[s])) {
            completedLevels[s] = saved.completedLevels[s].filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_LEVEL);
          }
        });
      }
    }

    applyThemeMode();
    applyColorTheme();
    updateSoundUI();

    // Try to resume game
    if (saved && saved.game) {
      resumed = applyLoadedState(saved);
    }

    if (!resumed) {
      gridSize = 5;
      totalCells = 25;
      level = 1;
      buildBoard();
      loadLevel(level, true);
    }

    updateSizeUI();
    updateTimerUI();
    updateStatsUI();
    updateBestUI();
    updateResetUI();
    updateHintUI();
    updateLevelUI();
    bindEvents();

    if (resumed) {
      showSaveNote('Game resumed.');
      // Don't show welcome/help on resume; be unobtrusive
    } else {
      showHelp();
      saveState();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
