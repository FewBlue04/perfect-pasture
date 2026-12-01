# Tests

```bash
npm test            # run everything once
npm run test:watch  # re-run on change
```

- `tests/fixtures/`: screenshot fixtures. `p2`–`p5` have distorted variants (scaled, JPEG, hue-shifted,
  cropped) that must parse identically to their base image. `portal*.png` cover portal pairing.
- `tests/helpers/fixtures.ts`: loads a PNG with `pngjs` and runs the recognizer the same way the app does.
- `tests/recognizer/`: recognizer regression tests.

The tests run in Node with pure-JS PNG decoding, so no browser or native canvas is needed.
