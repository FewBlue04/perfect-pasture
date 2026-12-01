# Tests

```bash
npm test            # run everything once
npm run test:watch  # re-run on change
npm run check       # typecheck, lint, format check, tests and build (what CI runs)
```

The tests run in Node with pure-JS PNG and JPEG decoding, so no browser or native canvas is needed. The
folders mirror `src/`.

- `core/`: the board model and text format (`board.test.ts`), scoring and the flood-fill evaluation
  (`evaluate.test.ts`), board validation (`validate.test.ts`), the portal palette (`portals.test.ts`) and text
  helpers (`format.test.ts`).
- `editor/`: editor operations: painting, portal colors, resizing, undo/redo, and which tiles stay flagged for
  review.
- `solver/`: `model.test.ts` checks the MILP builder, score bounds and wall pruning without a solver.
  `solver.test.ts` solves hand-made boards that exercise each game rule, then cross-checks the solver against
  brute force on 200 random boards.
- `recognize/`: the screenshot reader. `grid.test.ts` checks tile counts on every real screenshot at full, 75%
  and 50% size. `maps.test.ts` reads each real puzzle, compares it with its expected board, solves it to the
  game's optimal score, and repeats the read on shrunk and JPEG-compressed copies; it also checks all 9 portal
  colors. `original-fixtures.test.ts` runs the original project's screenshots.
- `ui/`: the landing page's example board is the real Day 317 puzzle with a legal, optimal pen.

## Helpers

- `helpers/solve.ts`: solves in-process with the same model, HiGHS runner and pipeline as the browser worker.
- `helpers/bruteForce.ts`: the independent referee; tries every set of at most _k_ walls.
- `helpers/referee.ts`: checks that a wall placement is legal (within the limit, only on empty grass).
- `helpers/image.ts`: loads fixtures with `pngjs`, and shrinks or JPEG-compresses them for robustness tests.
- `helpers/fixtures.ts`: the fixtures folder path.

## Fixtures (`fixtures/`)

- `maps/`: 12 real puzzles supplied by Matthew Dietsch. `manifest.json` gives each one's wall limit and the
  optimal score the game reports. `maps/expected/` holds each expected board as text rows plus a portal legend
  (the format of "Copy board as text" in the editor). These were produced by the recognizer and validated by
  solving each board to the game's optimal score; the tests re-prove that on every run.
- `portal-colors.json`: expected positions of all 9 portal pairs in `portal2.png`, a reference board (not a
  real puzzle).
- From the original project:
  - `p2.png`–`p5.png` and their distorted variants, which must read like the base image: JPEG quality 20 and
    half size for all four; hue shift, low saturation, high contrast and combined distortions for `p4` and
    `p5`. The `crop_random` and `combined_2` variants crop through tiles and are skipped until uncropped
    screenshots are supported.
  - `portal.png` (3 portal pairs), `portal2.png` (all 9 colors) and `portal_cherries.png` (7 pairs and 2
    cherries).
  - `preview.webp`: the original project's README screenshot (optimum 95 with 13 walls). Node can't decode
    WebP, so it is used only for manual checks in the browser.
