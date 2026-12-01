# Architecture

Perfect Pasture is a static single-page app: Vite + TypeScript + Preact, no server. Everything,
including the solver, runs in the browser.

## Data flow

1. **Upload:** the user drops a screenshot (`src/app/legacyController.js`).
2. **Recognize:** `detectGridDimensions` estimates the grid size from the spacing of the grid lines,
   then `parseImageToGrid` classifies every tile and pairs portals by color (`src/legacy/recognizer.js`).
3. **Solve:** `solveEnclosure` (`src/solver/solve.js`) sends the grid to a Web Worker
   (`src/solver/milp.worker.js`), which builds the MILP and solves it with GLPK compiled to WASM.
   `src/solver/milpClient.js` verifies the answer with a flood fill from the horse and computes the score.
4. **Render:** `renderResults` draws the board, walls, and pen on a canvas (`src/legacy/render.js`).

## The model

For each passable tile _v_: binary `r_v` (in the pen) and `w_v` (wall).

- `r_horse = 1`, `w_horse = 0`; `r_v = 0` on every edge tile.
- Closure: for every adjacent pair (and every portal pair) _u_, _v_: `r_u ≤ r_v + w_v`.
- Connectivity: single-commodity flow from the horse, with flow only between pen tiles, so every pen
  tile is reachable from the horse.
- Budget: `Σ w_v ≤ k`. Walls are forbidden on cherries and portals.
- Objective: maximize `Σ r_v · value(v)`, where each tile is worth 1 and a cherry adds 3.

If the time budget runs out, `solve.js` retries on smaller crops around the horse.

## Layout

```
index.html               Vite entry
src/main.tsx             mounts <App/>
src/app/App.tsx          page markup (Preact)
src/app/legacyController.js   UI wiring from the original project
src/core/constants.ts    scoring and time-budget constants
src/legacy/              original recognizer and renderer (ES modules)
src/solver/              solve entry point, worker client, MILP worker
vendor/glpk/             glpk.js + WASM
tests/                   Vitest suites and fixture screenshots
```

Files under `src/legacy/`, `src/solver/`, and `src/app/legacyController.js` are ported from the original
project with minimal changes. The roadmap replaces them in stages: solver (HiGHS, full scoring), map
editor, recognizer, and UI.
