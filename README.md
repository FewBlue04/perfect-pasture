# Perfect Pasture

**Find the highest-scoring pen for today's [enclose.horse](https://enclose.horse) puzzle.**

Drop in a screenshot of the board, set your wall limit, and Perfect Pasture computes a provably optimal
wall placement, right in your browser. Nothing is uploaded anywhere.

> Perfect Pasture is built on Yigit Polat's
> [enclose-horse-solver](https://github.com/dyigitpolat/enclose-horse-solver) (MIT). See [Credits](#credits).

<!-- Screenshots and a demo GIF land with the redesign (roadmap phase 5). -->

## The puzzle

enclose.horse is a daily grid puzzle. A horse stands in a meadow. You get a limited number of walls to
place on grass tiles, and your goal is to fence in the largest, most valuable pasture you can.

- The horse moves up, down, left, and right (never diagonally). It can't cross water or walls.
- If the horse can reach the edge of the grid, it escapes and the pen doesn't count.
- Every enclosed tile scores 1 point. Items inside the pen add bonuses: cherries +3, golden apples +10,
  and bees −5.
- Portals come in color-coded pairs (9 colors), and the horse can teleport between the two portals of a
  color.

## How to use it

1. Take a screenshot of the puzzle board, and drop it onto the page, choose the file, or paste it with ⌘V.
   You can also start from a blank board and paint it yourself.
2. **Check the board.** The editor shows what was read. Fix any wrong tile by picking a tool (grass, water,
   horse, cherry, apple, bee, or a portal color) and clicking or dragging on the board. Slide **Compare
   with screenshot** to lay your screenshot over the board and spot differences. Problems such as an
   unpaired portal are listed and outlined in red.
3. Enter how many walls the puzzle allows and click **Find the best pen**. The pen and the walls to place
   appear on the board, with the score broken down item by item.

Keyboard: G grass, W water, H horse, C cherry, A apple, B bee, P portal (press again to change color),
⌘Z undo, ⇧⌘Z redo. Right-click erases a tile back to grass.

## How it works

**Reading the screenshot.** The recognizer finds the tile grid from the regular spacing of the grid lines,
then classifies each tile as grass, water, horse, cherry, or portal by color, and pairs portals by color.
It doesn't recognize golden apples or bees yet, and works best on screenshots cropped to the board; a new
recognizer is on the roadmap.

**Finding the best pen.** The puzzle is solved exactly as a mixed-integer linear program (MILP) with
[HiGHS](https://highs.dev), compiled to WebAssembly and running in a Web Worker so the page stays
responsive. For every tile there are two yes/no decisions, _is it in the pen?_ and _is it a wall?_, and the
constraints say:

- the horse's tile is in the pen, and no edge tile is;
- walls go only on empty grass, never on water, items, portals, or the horse;
- if a tile is in the pen, every move from it (including a portal jump) leads into the pen or into a wall;
- the pen is one connected region reachable from the horse, enforced with a network-flow constraint, so
  the solver can't count a sealed-off pocket the horse can't actually reach;
- at most _k_ walls are used.

The solver maximizes the pen's score (1 per tile, +3 per cherry, +10 per golden apple, −5 per bee), with a
tiny penalty per wall so it never places walls that don't matter. It stops once the best score is
**proven**; if the time limit runs out first, it says how far from optimal the answer could be. Every
answer is double-checked by playing the walls out with a plain flood fill from the horse.

The solver is tested against brute force: on hundreds of random small boards with water, items, and
portals, it must find exactly the best score that trying every possible wall placement finds.

## Development

Requires Node.js 22+.

```bash
npm install
npm run dev        # local dev server
npm test           # Vitest: core rules, solver vs brute force, recognizer fixtures
npm run build      # typecheck + production build into dist/
npm run lint       # ESLint
```

Built with Vite, TypeScript, and Preact. See [ARCHITECTURE.md](ARCHITECTURE.md) for a tour of the code.
Every push to `main` is tested and deployed to GitHub Pages.

## Roadmap

- **New recognizer:** works on full phone and desktop screenshots, tells all tile types and portal colors
  apart, and flags any tile it isn't sure about.
- **Redesigned interface:** walls drawn over your own screenshot, a score breakdown, shareable links,
  and a mobile-first layout.

Later:

- Recognize walls already placed in the game, so mid-game screenshots work.
- Full, uncropped phone and desktop screenshots with the game's interface around the board.
- Other edge cases in screenshots as they come up.

## Credits

Perfect Pasture is based on
**[enclose-horse-solver](https://github.com/dyigitpolat/enclose-horse-solver) by Yigit Polat
([@dyigitpolat](https://github.com/dyigitpolat))**, released under the MIT License. His project
established the core approach this one builds on: detecting the grid from a screenshot and solving the
puzzle exactly with a MILP in the browser. His commit history is preserved in this repository.

Changes so far in Perfect Pasture:

- Moved the app to Vite, TypeScript, and Preact, with the worker and WASM solver bundled by Vite so the
  site works from any URL path.
- Replaced the ad-hoc test scripts with a Vitest suite, and added a check that all seven portal colors
  in the multi-portal fixture pair correctly.
- Added continuous integration (typecheck, lint, format, tests, build) and automatic deployment to
  GitHub Pages.
- Removed the duplicate Python implementation so there is a single source of truth.
- Rebuilt the solver on HiGHS (MIT, replacing GPL-licensed GLPK). It now scores golden apples and bees,
  allows walls only on grass so a bee can't be dodged, supports any number of color-matched portal pairs,
  proves optimality on large boards (a 29×29 board in about a second) without the old cropped approximation, and reports an honest
  optimality bound when time runs out.
- Added a shared board model with plain-language validation (missing horse, unpaired portals, a horse on
  the edge) and a solver test suite cross-checked against brute force.
- Fixed a hidden 70% cut to the time budget and added a working Cancel button.
- Added a map editor: paint any tile, place the horse, pick portal colors with pair numbers, resize the
  board, undo and redo, compare against the screenshot with an overlay, see problems highlighted live, or
  build a board from scratch. Replaced the original UI wiring with Preact components.

Perfect Pasture is an unofficial fan project and is not affiliated with enclose.horse. All credit for
the game goes to its creator.

## License

[MIT](LICENSE). Copyright (c) 2026 Yigit Polat and copyright (c) 2026 Matthew Dietsch. Third-party
components are listed in [NOTICE.md](NOTICE.md).
