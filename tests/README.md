# Tests

```bash
npm test            # run everything once
npm run test:watch  # re-run on change
```

- `tests/fixtures/`: screenshot fixtures. `p2`–`p5` have distorted variants (scaled, JPEG, hue-shifted,
  cropped) that must parse identically to their base image. `portal*.png` cover portal pairing.
- `tests/helpers/image.ts`: loads fixtures with `pngjs`, and shrinks or JPEG-compresses them for robustness tests.
- `tests/fixtures/maps/`: real boards with their wall limits (`manifest.json`). Hand-labeled grids are added
  in the recognizer phase.
- `tests/core/`: board model, scoring, evaluation, and validation.
- `tests/editor/`: editor operations (painting, resizing, undo/redo) and the fixture text format.
- `tests/solver/`: solver rules, and a cross-check against brute force on 200 random boards.
- `tests/helpers/solve.ts` runs the same model, HiGHS runner, and pipeline as the browser worker;
  `bruteForce.ts` is the independent referee.
- `tests/recognize/`: the screenshot reader. `grid.test.ts` checks tile counts on every screenshot at full,
  75%, and 50% size. `maps.test.ts` reads each real puzzle, compares it with its expected board
  (`fixtures/maps/expected/`), solves it to the game's optimal score, and repeats the read on shrunk and
  JPEG-compressed copies. `original-fixtures.test.ts` runs the original project's screenshots.
- `tests/fixtures/portal-colors.json`: expected positions of all 9 portal pairs in `portal2.png`.

The tests run in Node with pure-JS PNG decoding, so no browser or native canvas is needed.
