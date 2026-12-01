# Notices

## Original project

Perfect Pasture is based on [enclose-horse-solver](https://github.com/dyigitpolat/enclose-horse-solver)
by Yigit Polat ([@dyigitpolat](https://github.com/dyigitpolat)), released under the MIT License. His
original copyright notice is kept in [LICENSE](LICENSE), and his commit history is preserved in this
repository.

## The game

Perfect Pasture is an unofficial fan project for the [enclose.horse](https://enclose.horse) daily puzzle. It
is not affiliated with or endorsed by enclose.horse. All credit for the game goes to its creator. The
pixel-art sprites in this app are original, not taken from the game.

The test fixtures (`tests/fixtures/`) and two images in the screenshot-reader documentation
(`docs/recognizer/images/screenshot-to-board.png` and `tile-gallery.png`) contain screenshots of
enclose.horse puzzles. They are used only to test and explain the screenshot reader; the game's artwork
in them belongs to its creator.

## Third-party components

| Component                                                                      | Where                    | License                   |
| ------------------------------------------------------------------------------ | ------------------------ | ------------------------- |
| [HiGHS](https://highs.dev) via [highs-js](https://github.com/lovasoa/highs-js) | npm dependency (bundled) | MIT                       |
| [Preact](https://preactjs.com)                                                 | npm dependency (bundled) | MIT                       |
| Bricolage Grotesque, Inter, JetBrains Mono                                     | Loaded from Google Fonts | SIL Open Font License 1.1 |

Earlier versions bundled glpk.js (GPL). It was replaced by HiGHS so the whole project can be distributed
under the MIT License.
