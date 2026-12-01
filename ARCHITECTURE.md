# Architecture

Perfect Pasture is a static single-page app: Vite + TypeScript + Preact, no server. Everything, including
the solver, runs in the browser.

## Data flow

1. **Upload:** the user drops a screenshot (`src/app/legacyController.js`).
2. **Recognize:** the legacy recognizer (`src/legacy/recognizer.js`) detects the grid and classifies tiles;
   `src/legacy/toBoard.ts` converts its output into a `Board`.
3. **Validate:** `validateBoard` (`src/core/validate.ts`) reports problems in plain language. Errors, such
   as a missing horse or an unpaired portal, block solving.
4. **Solve:** `startSolve` (`src/solver/client.ts`) builds the model (`src/solver/model.ts`) and runs it in
   a Web Worker (`src/solver/highs.worker.ts`) with HiGHS, streaming progress. Cancel terminates the worker.
5. **Verify:** `finishSolve` (`src/solver/pipeline.ts`) decodes the walls, prunes any that don't matter, and
   re-checks the pen with an independent flood fill (`src/core/evaluate.ts`). A pen that leaks is an error,
   never a result.
6. **Render:** `renderResults` draws the board, walls, and pen (`src/legacy/render.js`).

## Core model (`src/core/`)

- `board.ts`: `Board` = width, height, row-major `tiles`, and the horse's position. Tile kinds: grass,
  water, cherry, apple, bee, portal (with a color id; two portals of one color are a pair). Also the move
  graph (4 directions + portal jumps), `canWall` (empty grass only, never under the horse), and a compact
  text format used by tests: `.` grass, `~` water, `H` horse, `c` cherry, `A` apple, `B` bee, other
  lowercase letters are portals.
- `scoring.ts`: each enclosed tile scores 1, plus cherry +3, golden apple +10, bee −5.
- `evaluate.ts`: plays a set of walls out on the board and scores the result.
- `validate.ts`: board checks with user-facing messages.

## The MIP (`src/solver/model.ts`)

For every tile _v_ the horse could reach with no walls (others can't matter):

- `r_v ∈ {0,1}`: in the pen. No variable on edge tiles; they can never be inside.
- `w_v ∈ {0,1}`: wall. Only on empty grass.
- `f_uv ≥ 0`: flow on each move between candidate pen tiles.

Constraints: `r_horse = 1`; `r_v + w_v ≤ 1`; closure `r_u ≤ r_v + w_v` for every move u→v, including
portal jumps; `Σ w_v ≤ k`; and a single-commodity flow from the horse, carried only between pen tiles, that
forces the pen to be one region the horse can actually reach.

Objective: maximize `Σ value(v)·r_v − ε·Σ w_v` with `ε = 1/(2(k+1))`. Scores are integers and the total
penalty stays below 1/2, so the best score is unchanged while useless walls are avoided. For the same
reason the solver stops once the absolute gap is below 0.49: that already proves the best score.

## Testing

`tests/solver/` cross-checks the solver against brute force (every set of at most _k_ walls) on 200
random boards with water, items, and portals, and checks every answer: walls only on grass, within the
budget, no escape, score re-computed independently, and no wall that could be removed. `tests/helpers/solve.ts`
runs the same model, HiGHS runner, and pipeline as the browser worker.

## Layout

```
index.html                   Vite entry
src/main.tsx                 mounts <App/>
src/app/App.tsx              page markup (Preact)
src/app/legacyController.js  UI wiring from the original project
src/core/                    board model, scoring, evaluation, validation
src/solver/                  MIP model, HiGHS runner, worker, client, pipeline
src/legacy/                  original recognizer and renderer, plus the Board adapter
tests/                       Vitest suites and fixture screenshots
```

`src/legacy/` and `src/app/legacyController.js` come from the original project with minimal changes. The
roadmap replaces them in stages: map editor, recognizer, and UI.
