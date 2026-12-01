# Architecture

Perfect Pasture is a static single-page app: Vite + TypeScript + Preact, no server. Everything, including
the solver, runs in the browser.

## Data flow

1. **Input** (`src/ui/Landing.tsx`): drop, choose, or paste a screenshot, or start a blank board.
2. **Recognize** (`src/recognize/`, called from `src/app/recognize.ts`): `grid.ts` fits the tile grid
   from the game's grid lines; `classify.ts` measures each tile's color mix and shape and decides its kind;
   `index.ts` assigns portal colors (nearest of the 9 measured colors), picks the horse (most white), and
   flags uncertain tiles, which the editor outlines in amber.
3. **Edit** (`src/editor/`): the user fixes tiles. Operations are pure functions in `state.ts` (paint,
   resize, undo/redo history); `Editor.tsx` handles tools, pointer and keyboard input, and the screenshot
   comparison overlay.
4. **Validate** (`src/core/validate.ts`): problems are listed and outlined on the board. Errors, such as a
   missing horse or an unpaired portal, block solving.
5. **Solve** (`src/ui/SolveCard.tsx` → `src/solver/client.ts`): builds the model (`src/solver/model.ts`)
   and runs it in a Web Worker (`src/solver/highs.worker.ts`) with HiGHS, streaming progress. Cancel
   terminates the worker.
6. **Verify** (`src/solver/pipeline.ts`): decodes the walls, prunes any that don't matter, and re-checks the
   pen with an independent flood fill (`src/core/evaluate.ts`). A pen that leaks is an error, never a result.
7. **Render** (`src/render/boardCanvas.ts`): draws the board with the pixel-art sprites in
   `src/render/sprites.ts` (the same rectangles also draw the UI icons, `SpriteIcon.tsx`): the wheat pen
   and walls, portal pair numbers, highlighted problems, the hovered tile and its portal partner, and the
   screenshot overlay. `src/ui/ResultCard.tsx` shows the score breakdown.

`src/app/App.tsx` moves between the three screens: upload, check the board, and solved.

## Core model (`src/core/`)

- `board.ts`: `Board` = width, height, row-major `tiles`, and the horse's position. Tile kinds: grass,
  water, cherry, apple, bee, portal (with a color id; two portals of one color are a pair). Also the move
  graph (4 directions + portal jumps), `canWall` (empty grass only, never under the horse), and a compact
  text format used by tests: `.` grass, `~` water, `H` horse, `c` cherry, `A` apple, `B` bee, other
  lowercase letters are portals.
- `scoring.ts`: each enclosed tile scores 1, plus cherry +3, golden apple +10, bee −5.
- `evaluate.ts`: plays a set of walls out on the board and scores the result.
- `validate.ts`: board checks with user-facing messages.
- `portals.ts`: the 8 portal colors (ids, labels, display colors).
- Fixture format (`boardToFixture` / `boardFromFixture`): text rows plus a legend mapping portal letters to
  color ids. The editor's "Copy board as text" produces it, for labeling test boards.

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

`tests/recognize/` checks the reader on 12 real puzzles: the exact board (`tests/fixtures/maps/expected/`),
no uncertain tiles, and the game's optimal score after solving. Every map must also read identically at 75%
and 50% size and after JPEG compression. The original project's screenshots and their distorted variants are
kept as further regression tests.

`tests/solver/` cross-checks the solver against brute force (every set of at most _k_ walls) on 200
random boards with water, items, and portals, and checks every answer: walls only on grass, within the
budget, no escape, score re-computed independently, and no wall that could be removed. `tests/helpers/solve.ts`
runs the same model, HiGHS runner, and pipeline as the browser worker.

## Layout

```
index.html                   Vite entry
src/main.tsx                 mounts <App/>
src/app/                     App shell (screens, stepper) and the screenshot recognition wrapper
src/ui/                      landing page, solve card, result card, legend
src/editor/                  editor operations (state.ts) and the Editor component
src/render/                  sprites, board canvas renderer, read-only board, sprite icons
src/core/                    board model, portals, scoring, evaluation, validation
src/solver/                  MIP model, HiGHS runner, worker, client, pipeline
src/recognize/               screenshot reader: grid fitting, tile classification, board assembly
tests/                       Vitest suites and fixture screenshots
```
