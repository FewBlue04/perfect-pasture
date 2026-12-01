# Contributing

Thanks for your interest in Perfect Pasture. Bug reports, misread screenshots, and pull requests are all
welcome.

## Reporting a problem

[Open an issue](https://github.com/FewBlue04/perfect-pasture/issues) on GitHub.
For a board that reads wrong or solves wrong, please attach:

- the screenshot, cropped to the board;
- the puzzle's wall limit, and the best score the game reports if you know it;
- what the app showed (a screenshot of the check or result screen helps).

Real screenshots with known optimal scores are the project's most valuable test data.

## Development setup

You need Node.js 22 or newer (see `.nvmrc`).

```bash
git clone https://github.com/FewBlue04/perfect-pasture.git
cd perfect-pasture
npm install
npm run dev        # local dev server with hot reload
```

| Command                | What it does                                                 |
| ---------------------- | ------------------------------------------------------------ |
| `npm run dev`          | Dev server                                                   |
| `npm test`             | All tests once (Vitest)                                      |
| `npm run test:watch`   | Tests, re-run on change                                      |
| `npm run typecheck`    | TypeScript, no output                                        |
| `npm run lint`         | ESLint                                                       |
| `npm run format`       | Prettier, rewriting files                                    |
| `npm run format:check` | Prettier, check only                                         |
| `npm run build`        | Typecheck and production build into `dist/`                  |
| `npm run preview`      | Serve the production build locally                           |
| `npm run check`        | Typecheck, lint, format check, tests and build: what CI runs |
| `npm run docs:images`  | Regenerate docs images and numbers (see below)               |

## Making a change

1. Create a branch from `main`.
2. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the layout. For the solver or the screenshot
   reader, read its explainer in [docs/solver/](docs/solver/README.md) or
   [docs/recognizer/](docs/recognizer/README.md) first.
3. Add or update tests in `tests/` (the folders mirror `src/`; see [tests/README.md](tests/README.md)).
4. Run `npm run check`. It must pass; CI runs the same command on every push and pull request.
5. Open a pull request that says what changed and how you checked it.

Style is enforced by Prettier and ESLint. Keep Markdown prose lines within 110 characters (Prettier doesn't
rewrap Markdown).

### Adding a real puzzle as a test

1. Put the screenshot, cropped to the board, in `tests/fixtures/maps/`.
2. Add it to `tests/fixtures/maps/manifest.json` with its wall limit and the game's optimal score.
3. Load it in the app, check every tile, and use **Copy board as text** to create
   `tests/fixtures/maps/expected/<name>.json` (same format as the others).
4. Add its tile count to `tests/recognize/grid.test.ts`, then run `npm test`.

## Docs images

`npm run docs:images` runs [`scripts/docs-images.mjs`](scripts/docs-images.mjs). It regenerates:

- every image in `docs/solver/images/`, `docs/recognizer/images/` and `docs/images/`;
- `docs/data/numbers.json`, which holds every number the docs quote (test counts come from `npm test`);
- `public/preview.png` (the link preview) and the favicons in `public/`.

It needs Google Chrome. The default path is the macOS one; elsewhere, point `CHROME_PATH` at your Chrome
or Chromium binary:

```bash
CHROME_PATH=/usr/bin/google-chrome npm run docs:images
```

It uses only the project's existing dependencies and Node's built-in WebSocket (no Puppeteer). The board
images, charts and `numbers.json` are byte-for-byte reproducible on the same machine. The app screenshots
(`docs/images/` and `public/preview.png`) are not quite: the app's web fonts are antialiased slightly
differently from run to run (about 0.1% of pixels, at the edges of bold text), and the solved screen shows
the solve time ("Solved in 1.2 s"). If you didn't change the app, don't commit those four files. The
script runs locally only and is not part of CI or `npm run check`.

Run it after changing anything that appears in the docs: the renderer, the sprites, the recognizer, the
solver, or the app layout. Then commit the changed images and `numbers.json` along with your change.

## License

By contributing, you agree that your contributions are licensed under the project's [MIT License](LICENSE).
