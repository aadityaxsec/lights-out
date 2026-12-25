# Lights Out Game – Project Report (IWT Project)

## 1. Project Overview
This project is a web-based **Lights Out** puzzle game made using **HTML, CSS, and JavaScript**.  
The goal of the game is to turn **all lights OFF** on the board.

This version is inspired by `lightsout.ir` and includes extra features like board size selection, dark/light mode, color themes, level system, scoring, win animation, tutorial, and save/resume.

---

## 2. Technologies Used
- **HTML**: Structure of the game (board, buttons, stats, modal, etc.)
- **CSS**: Styling, layout, responsive design, dark mode, themes, animations
- **JavaScript**: Game logic, timer, level generation, scoring, save/resume, interactions

No external libraries/frameworks are required for the game logic. (Only Google Fonts link is used for font styling; game still works if font does not load.)

---

## 3. Project Files
Project folder: `lights-out/`

- `index.html` – Main page structure/UI
- `style.css` – All styles (themes, dark mode, board, modal, animations)
- `script.js` – Complete game logic and feature handling
- `REPORT.md` – This project report

---

## 4. How to Run the Project
1. Download/unzip the project folder.
2. Open `lights-out/index.html` in any modern browser (Chrome/Edge/Firefox).
3. The game will start immediately (no server needed).

---

## 5. Game Rules (How Lights Out Works)
- The board contains lights in a grid (some ON, some OFF).
- When you click a light:
  - That light toggles (ON -> OFF or OFF -> ON)
  - Its **4 neighbors** also toggle (Up, Down, Left, Right)
- You win the round when **all lights are OFF**.

### Example
If you click the center cell, it affects a `+` shape:
- center
- top
- bottom
- left
- right

---

## 6. Features Implemented

### 6.1 Difficulty / Board Size Selector
Options:
- `3x3` (Easy)
- `5x5` (Classic)
- `7x7` (Hard)

**How it works:**
- User selects size from the top selector.
- JavaScript changes `gridSize`, rebuilds the board (`buildBoard()`), and loads Level 1 for that size.
- If a run is already in progress, confirmation modal is shown before switching.

---

### 6.2 Dark/Light Mode Toggle
- A button in the top bar toggles dark and light mode.
- **How it works:**
  - JS sets `data-mode="dark"` or `data-mode="light"` on `<body>`.
  - CSS variables change colors based on `body[data-mode="dark"]`.
  - Mode is saved in `localStorage`.

---

### 6.3 Color Themes (Different Skins)
Available themes:
- Lime
- Ocean
- Sunset
- Violet

**How it works:**
- Theme swatches are buttons in the UI.
- JS sets `data-theme="..."` on `<body>`.
- CSS defines different variable values (accent color, glow color, on-light color, board colors) for each theme.
- Selected theme is saved in `localStorage`.

---

### 6.4 Win Animation (Confetti / Glow)
When a level is solved:
- Board gets a win pulse animation (`.win` CSS animation)
- Confetti pieces are generated dynamically in JavaScript
- A score popup (`+X points!`) appears

**How it works:**
- `handleWin()` adds `.win` class to board and calls `triggerConfetti()`.
- `triggerConfetti()` creates small `<span>` elements with random positions, colors, durations, and fall animation.
- Pieces are removed after animation.

---

### 6.5 Better Scoring System
Score is calculated on every level win using:

`roundScore = max(10, (timeLeft * 2) - moves + (level * 5))`

- `timeLeft` = remaining seconds in timer
- `moves` = moves used in current level
- `level` = current level number
- Minimum score is kept as `10` (to avoid negative/too low score)

**How it works:**
- On win, `handleWin()` calculates `roundScore`.
- Adds it to `totalScore`.
- Updates best score (`bestScores` per board size).
- Shows score popup and saves progress.

---

### 6.6 Level System (1–20 Predefined Levels)
- 20 levels for each board size (3x3, 5x5, 7x7)
- Difficulty increases with level
- "Levels" menu allows jumping to any level

**How it works (important):**
- Levels are **predefined/deterministic** (not random every refresh).
- A seeded random function (`mulberry32`) generates the same pattern for the same `(board size, level)`.
- `getLevelPattern(size, lvl)` returns a list of cell indexes to toggle from a solved board.
- Because puzzle is created by toggling from a solved board, it is always **solvable**.
- Completed levels are tracked and saved.

---

### 6.7 Save & Resume (Auto Save)
The game saves progress automatically in browser `localStorage`.

**What is saved:**
- Settings: dark/light mode, color theme, sound on/off
- Best scores (per board size)
- Completed levels
- Current game state:
  - board size
  - level
  - board lights state
  - moves
  - total score
  - timer remaining
  - resets/hints
  - run progress

**How it works:**
- `saveState()` stores data as JSON in `localStorage`.
- `loadState()` reads it on page load.
- `applyLoadedState()` restores board/settings/state.
- If a game was in progress, it resumes (timer resumes on next move).

---

### 6.8 Instructions / Tutorial Mode
- "How to Play" modal explains rules.
- "Tutorial" button (or `T` key) shows step-by-step demo.

**How it works:**
- Tutorial uses predefined steps (`tutorialSteps` array).
- Each step contains:
  - caption/text
  - mini 3x3 board pattern
  - focused cell (optional)
- `renderTutorialStep()` displays the current step and Next/Back buttons.

---

## 7. Main JavaScript Logic (Key Parts)

### 7.1 Important State Variables
- `gridSize` – current board size (3/5/7)
- `board[]` – current board state (`true` = ON, `false` = OFF)
- `level` – current level (1-20)
- `moveCount` – moves in current level
- `totalScore` – total run score
- `timeRemaining` – timer seconds left
- `firstMove` – whether timer has started
- `completedLevels` – completed levels per size
- `bestScores` – best score per size

### 7.2 Core Functions
- `buildBoard()` – creates board cells dynamically
- `applyMove(index, countMove)` – toggles clicked cell + neighbors
- `toggleCell(index)` – toggles one cell ON/OFF
- `isSolved()` – checks if all lights are OFF
- `loadLevel(lvl, resetMoves)` – loads predefined level pattern
- `handleWin()` – calculates score, animation, next level
- `startTimer()` / `handleTimeUp()` – timer logic
- `saveState()` / `loadState()` / `applyLoadedState()` – save & resume
- `showModal()` / `closeModal()` – popup system
- `showTutorial()` / `renderTutorialStep()` – tutorial mode

### 7.3 Board Neighbor Logic
For a clicked cell, neighbors are calculated using row/column:
- Up: `row - 1`
- Down: `row + 1`
- Left: `col - 1`
- Right: `col + 1`

Boundary checks are used so edge/corner cells do not access invalid cells.

---

## 8. UI / UX Features
- Responsive design (works on desktop and mobile)
- Stats bar (Time, Moves, Score, Best)
- Level indicator (`Level X / 20`)
- Hint button and modal
- Reset and Restart buttons
- Keyboard shortcuts
- Accessible labels/ARIA attributes for buttons and board cells

### Keyboard Shortcuts
- `H` – Hint
- `R` – Reset level
- `Q` – Help / How to Play
- `T` – Tutorial
- `Ctrl` – Restart run

---

## 9. How to Explain in Viva (Short Points)
- "This is a Lights Out puzzle built using HTML, CSS, and JavaScript."
- "The board is generated dynamically using JavaScript based on selected grid size."
- "Each click toggles the selected cell and its 4 adjacent neighbors."
- "Levels are predefined using a deterministic pattern generator, so puzzles are solvable and consistent."
- "Score is based on remaining time, moves, and level."
- "Game state and settings are stored in localStorage for save/resume."
- "Dark mode and themes are implemented using CSS variables and body attributes."

---

## 10. Conclusion
This project successfully implements a fully working Lights Out game with multiple advanced features.  
It demonstrates DOM manipulation, event handling, game logic, timers, state management, responsive UI design, and browser storage using core web technologies (HTML, CSS, JavaScript).