# Tests

```bash
npm test            # run everything once
npm run test:watch  # re-run on change
```

- `tests/fixtures/`: screenshot fixtures. `p2`–`p5` have distorted variants (scaled, JPEG, hue-shifted,
  cropped) that must parse identically to their base image. `portal*.png` cover portal pairing.
- `tests/helpers/fixtures.ts`: loads a PNG with `pngjs` and runs the recognizer the same way the app does.
- `tests/fixtures/maps/`: real boards with their wall limits (`manifest.json`). Hand-labeled grids are added
  in the recognizer phase.
- `tests/core/`: board model, scoring, evaluation, and validation.
- `tests/editor/`: editor operations (painting, resizing, undo/redo) and the fixture text format.
- `tests/solver/`: solver rules, and a cross-check against brute force on 200 random boards.
- `tests/helpers/solve.ts` runs the same model, HiGHS runner, and pipeline as the browser worker;
  `bruteForce.ts` is the independent referee.
- `tests/recognizer/`: recognizer regression tests.

The tests run in Node with pure-JS PNG decoding, so no browser or native canvas is needed.
