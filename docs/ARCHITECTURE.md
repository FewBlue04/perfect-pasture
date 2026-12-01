# Architecture

Perfect Pasture is a static single-page app: Vite + TypeScript + Preact, with no server. Everything,
including the screenshot reader and the solver, runs in the browser. The site is built into `dist/` and
deployed to GitHub Pages.

For the two algorithms in depth, read the explainers:

- [How the solver finds the provably best pen](solver/README.md)
- [How a screenshot becomes a board](recognizer/README.md)

## Data flow

```mermaid
flowchart LR
    A["Upload<br/>Landing.tsx"] --> B["Read the screenshot<br/>readScreenshot.ts → recognize/"]
    A -- "blank board" --> C
    B --> C["Check and edit<br/>editor/"]
    C --> D["Validate<br/>core/validate.ts"]
    D --> E["Solve in a Web Worker<br/>solver/"]
    E --> F["Verify<br/>core/evaluate.ts"]
    F --> G["Result<br/>ResultCard.tsx + board canvas"]
```

1. **Input** ([`src/ui/Landing.tsx`](../src/ui/Landing.tsx)): drop, choose, or paste a screenshot, or start
   a blank board.
2. **Recognize** ([`src/recognize/`](../src/recognize), called from
   [`src/app/readScreenshot.ts`](../src/app/readScreenshot.ts), which decodes the file in the browser):
   `grid.ts` fits the tile grid from the game's grid lines; `classify.ts` measures each tile's color mix
   and shape and decides its kind; `index.ts` assigns portal colors (nearest of the 9 measured colors),
   picks the horse (most white), and flags uncertain tiles, which the editor outlines in amber. Details:
   [recognizer explainer](recognizer/README.md).
3. **Edit** ([`src/editor/`](../src/editor)): the user fixes tiles. Operations are pure functions in
   `state.ts`: paint, resize (up to `MAX_BOARD_SIZE`, 45, on each side), undo/redo history (200 steps),
   and which flagged tiles are still unchanged. `Editor.tsx` handles tools, pointer and keyboard input,
   the screenshot comparison overlay, and "Copy board as text".
4. **Validate** ([`src/core/validate.ts`](../src/core/validate.ts)): problems are listed and outlined on
   the board. Errors block solving: no horse, a horse on water, an item or the edge, an unpaired portal,
   or a board smaller than 3 × 3.
5. **Solve** ([`src/ui/SolveCard.tsx`](../src/ui/SolveCard.tsx) →
   [`src/solver/client.ts`](../src/solver/client.ts)):
   `pipeline.ts` validates the board and builds the model (`model.ts`); the client runs it in a Web Worker
   (`highs.worker.ts`), which hands it to HiGHS through `runHighs.ts` and streams progress back. Cancel
   terminates the worker. The time limit defaults to 10 s (1–120 s); the wall count and time limit are
   remembered in `localStorage`.
6. **Verify** ([`src/solver/pipeline.ts`](../src/solver/pipeline.ts)): decodes the walls, prunes any that
   don't matter, and re-checks the pen with an independent flood fill
   ([`src/core/evaluate.ts`](../src/core/evaluate.ts)). A pen that leaks is an error, never a result.
   Details: [solver explainer](solver/README.md).
7. **Render** ([`src/render/boardCanvas.ts`](../src/render/boardCanvas.ts)): draws the board with the
   pixel-art sprites in [`src/render/sprites.ts`](../src/render/sprites.ts) (the same rectangles also draw
   the UI icons, `SpriteIcon.tsx`, and the favicon): the wheat pen and walls, portal pair numbers,
   highlighted problems, the hovered tile and its portal partner, and the screenshot overlay.
   `useFitCell.ts` sizes the tiles to the window. [`src/ui/ResultCard.tsx`](../src/ui/ResultCard.tsx)
   shows the score breakdown and the wall list.

[`src/app/App.tsx`](../src/app/App.tsx) moves between the three screens: upload, check the board, and
solved.

## Core model (`src/core/`)

- `board.ts`: `Board` = width, height, row-major `tiles`, and the horse's position. Tile kinds: grass,
  water, cherry, apple, bee, portal (with a color id; two portals of one color are a pair). Also the move
  graph (4 directions + portal jumps), `canWall` (empty grass only, never under the horse), and a compact
  text format used by tests: `.` grass, `~` water, `H` horse, `c` cherry, `A` apple, `B` bee, other
  lowercase letters are portals.
- `scoring.ts`: each enclosed tile scores 1, plus cherry +3, golden apple +10, bee −5.
- `evaluate.ts`: plays a set of walls out on the board and scores the result.
- `validate.ts`: board checks with user-facing messages.
- `portals.ts`: the game's 9 portal colors (ids, labels, display colors, measured hues). The recognizer
  gives each portal the color with the nearest hue.
- `format.ts`: small text helpers ("3 walls", "+10").
- Fixture format (`boardToFixture` / `boardFromFixture` in `board.ts`): text rows plus a legend mapping
  portal letters to color ids. Used by the test fixtures, the landing page's example board
  (`src/ui/heroBoard.ts`, the real Day 317 puzzle), and the editor's "Copy board as text".

## The MILP (`src/solver/model.ts`)

For every tile _v_ the horse could reach with no walls (others can't matter):

- `r_v ∈ {0,1}`: in the pen. No variable on edge tiles; they can never be inside.
- `w_v ∈ {0,1}`: wall. Only on empty grass.
- `f_uv ≥ 0`: flow on each move between candidate pen tiles.

Constraints: `r_horse = 1`; `r_v + w_v ≤ 1`; closure `r_u ≤ r_v + w_v` for every move u→v, including
portal jumps; `Σ w_v ≤ k`; and a single-commodity flow from the horse, carried only between pen tiles,
that forces the pen to be one region the horse can actually reach.

Objective: maximize `Σ value(v)·r_v − ε·Σ w_v` with `ε = 1/(2(k+1))`. Scores are integers and the total
penalty stays below 1/2, so the best score is unchanged while useless walls are avoided. For the same
reason the solver stops once the absolute gap is below 0.49: that already proves the best score. The
[solver explainer](solver/README.md) walks through each piece, with a worked example.

## Testing

The test folders mirror `src/`; [tests/README.md](../tests/README.md) lists every suite and fixture.

`tests/recognize/` checks the reader on 12 real puzzles: the exact board
(`tests/fixtures/maps/expected/`), no uncertain tiles, and the game's optimal score after solving. Every
map must also read identically at 75% and 50% size and after JPEG compression. The original project's
screenshots and their distorted variants are kept as further regression tests.

`tests/solver/` cross-checks the solver against brute force (every set of at most _k_ walls) on 200
random boards with water, items, and portals, and checks every answer: walls only on grass, within the
budget, no escape, score re-computed independently, and no wall that could be removed.
`tests/helpers/solve.ts` runs the same model, HiGHS runner, and pipeline as the browser worker.
`tests/solver/model.test.ts` checks the model builder and the steps around the solve without running
HiGHS.

CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) runs `npm run check` (typecheck, lint,
format check, tests, build) on every push and pull request. The deploy workflow
([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)) runs the same checks before publishing
`main` to GitHub Pages.

## Documentation images

`npm run docs:images` ([`scripts/docs-images.mjs`](../scripts/docs-images.mjs)) regenerates every image
and number in `docs/`, the README screenshots, and the link-preview image and favicons in `public/`. It
runs the repo's TypeScript through Vite's `ssrLoadModule`, draws boards in headless Chrome with the app's
own renderer (via [`scripts/docs-render.html`](../scripts/docs-render.html)), and screenshots the
production build. It runs locally only; see [CONTRIBUTING.md](../CONTRIBUTING.md#docs-images).

## Layout

```text
index.html                   Vite entry; page title, description, link-preview and favicon tags
public/                      favicons and the link-preview image (copied into the build as-is)
src/main.tsx                 mounts <App/>
src/styles.css               the whole stylesheet (design tokens at the top)
src/app/                     app shell (screens, stepper) and readScreenshot.ts (file → recognizer)
src/ui/                      landing page and its example board, solve card, result card, legend
src/editor/                  editor operations (state.ts) and the Editor component
src/render/                  sprites, board canvas renderer, read-only board, sprite icons, useFitCell
src/core/                    board model, portals, scoring, evaluation, validation, text helpers
src/solver/                  MILP model, HiGHS runner, worker, client, pipeline
src/recognize/               screenshot reader: grid fitting, tile classification, board assembly
tests/                       Vitest suites mirroring src/, helpers, and fixtures (see tests/README.md)
tests/fixtures/maps/         the 12 real puzzles, their wall limits, optimal scores and expected boards
docs/                        this file, the solver and recognizer explainers, images, numbers.json
scripts/                     docs image generator (local only)
.github/workflows/           CI (npm run check) and the GitHub Pages deploy
```
