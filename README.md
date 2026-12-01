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
2. **Check the board.** The board appears as tiles. Fix any wrong tile by picking a tool (grass, water,
   horse, cherry, golden apple, bees, or one of the 9 numbered portal colors) and clicking or dragging on
   the board. Tick **Compare with screenshot** to lay your screenshot over the board and spot
   differences. Problems such as an unpaired portal are listed and outlined in red.
3. Enter how many walls the puzzle allows and click **Find the best pen**. The walls to place appear on
   the board, the enclosed pasture fills with wheat, and the score is broken down item by item.

Keyboard: G grass, W water, H horse, C cherry, A apple, B bee, P portal (press again to change color),
⌘Z undo, ⇧⌘Z redo. Right-click erases a tile back to grass.

## How it works

**Reading the screenshot.** The game is pixel art with a small, fixed palette, so the reader works from
measured colors rather than machine learning:

1. **Grid.** The game draws a thin, slightly lighter line between tiles. The reader measures how line-like
   every pixel column and row is, then fits an evenly spaced grid of square tiles, picking the finest grid
   that clearly stands out from random fits (a grid twice as coarse also lands on real lines).
2. **Tiles.** Each tile is classified by its mix of colors and the shape of its brightest part: navy water,
   a white horse, dark-red cherries (wide), a round gold apple, bees (cyan wings and black stripes), and
   portals (tall vivid ovals). The game's translucent wall preview under the mouse pointer reads as grass.
3. **Portal colors.** Each portal takes the nearest of the game's 9 portal colors, measured from real
   screenshots; the closest pair, lime and green, is 26° of hue apart.
4. **Checks.** Exactly one horse; portals in pairs; any tile with weak evidence is outlined in amber in the
   editor for you to double-check.

It's tested on 12 real puzzles: each one is read and then solved to exactly the optimal score the game
reports, and still reads identically at half size and after JPEG compression.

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

Built with Vite, TypeScript, and Preact. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for a tour of the code.
Every push to `main` is tested and deployed to GitHub Pages.

## Roadmap

- **Dark theme** to match the new light one.

Later:

- A phone-friendly layout and touch controls.
- Sharing: a link to a board, and an image of the solved board.
- Spoiler-free sharing of a result (score only, no walls), and an option to hide the walls until you tap.
- Recognize walls already placed in the game, so mid-game screenshots work.
- Full, uncropped phone and desktop screenshots with the game's interface around the board (today the
  reader expects a screenshot cropped to the board).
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
- Rewrote the screenshot reader: grid-line fitting that no longer doubles the grid, golden apples and bees,
  all 9 portal colors (including telling lime from green), the game's wall-preview cursor, and confidence
  flags. All 12 real puzzles in the test suite now solve to the game's optimal score straight from the
  screenshot (the original reader managed 2).
- Redesigned the interface, desktop first: a warm pasture look with original pixel-art sprites, a
  three-step flow (upload, check the board, solve), a tool palette with all 9 numbered portal colors, a
  readiness checklist before solving, and a results screen where the walls stand on the board and the
  enclosed pasture fills with wheat, with the score broken down item by item.

Perfect Pasture is an unofficial fan project and is not affiliated with enclose.horse. All credit for
the game goes to its creator.

## License

[MIT](LICENSE). Copyright (c) 2026 Yigit Polat and copyright (c) 2026 Matthew Dietsch. Third-party
components are listed in [NOTICE.md](NOTICE.md).
