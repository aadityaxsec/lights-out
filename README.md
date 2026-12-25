# Lights Out

A classic puzzle game reimagined for the web — turn all the lights off in as few moves as possible.

Click a tile and it toggles itself and its neighbours. Clear the whole board to win.

## Play

**Live demo:** https://lights-out.onrender.com *(coming soon — deploy in progress)*

Or run it locally:

```bash
# just open the file in your browser
open index.html
```

No build step, no dependencies. Pure HTML, CSS and JavaScript.

## Features

- **3 board sizes** — 3×3, 5×5 and 7×7
- **20 levels per size** — deterministic seeded patterns, difficulty grows as you progress
- **Timer + scoring** — score = timeLeft × 2 − moves, with a per-size best score
- **4 color themes** — Lime, Ocean, Sunset, Violet
- **Dark / light mode** toggle
- **Sound effects** toggle
- **Confetti** win animation and score popups
- **Tutorial & help** built in (press `T` for tutorial, `Q` for help)
- Fully responsive, works on mobile

## How to play

1. Pick a board size (3×3 / 5×5 / 7×7) and a theme.
2. Click any tile — it and its up/down/left/right neighbours toggle.
3. Turn **every light off** before the timer runs out.
4. Fewer moves and faster clear = higher score.

## Project files

| File | Purpose |
|---|---|
| `index.html` | Page structure and UI |
| `style.css` | All styling, themes and animations |
| `script.js` | Game logic — levels, timer, scoring, sounds |
| `docs/REPORT.md` | Project report (Markdown) |
| `docs/REPORT.html` | Project report (web version) |
| `docs/REPORT.pdf` | Project report (PDF) |

## Deploy (Render)

This is a static site — deploy it as a **Static Site** on [Render](https://render.com):

1. Connect this GitHub repository in Render.
2. Build command: *(leave empty)*
3. Publish directory: `.` (repo root)

Render will serve `index.html` at the root automatically.

## Credits

Built by [Aaditya Rathore](https://github.com/aadityaxsec).
