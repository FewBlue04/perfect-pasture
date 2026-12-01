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
- Portals come in color-coded pairs, and the horse can teleport between the two portals of a color.

## How to use it

1. Take a screenshot of the puzzle board.
2. Drop it onto the page (or click to choose a file).
3. Enter how many walls the puzzle allows.
4. Click **Analyze & Optimize**. The pen, the walls to place, and the score appear on the board.

## How it works

**Reading the screenshot.** The recognizer finds the tile grid from the regular spacing of the grid lines,
then classifies each tile as grass, water, horse, cherry, or portal by color, and pairs portals by color.

**Finding the best pen.** The puzzle is solved exactly as a mixed-integer linear program (MILP), running in
a Web Worker so the page stays responsive. For every tile there are two yes/no decisions, _is it in the
pen?_ and _is it a wall?_, and the constraints say:

- the horse's tile is in the pen, and no edge tile is;
- if a tile is in the pen, each neighbor (including its portal partner) is either in the pen or a wall;
- the pen is one connected region reachable from the horse, enforced with a network-flow constraint, so
  the solver can't count a sealed-off pocket the horse can't actually reach;
- at most _k_ walls are used.

The solver maximizes the pen's score subject to those rules, then the result is double-checked with a
plain flood fill from the horse.

## Development

Requires Node.js 22+.

```bash
npm install
npm run dev        # local dev server
npm test           # Vitest: recognizer fixtures
npm run build      # typecheck + production build into dist/
npm run lint       # ESLint
```

Built with Vite, TypeScript, and Preact. See [ARCHITECTURE.md](ARCHITECTURE.md) for a tour of the code.
Every push to `main` is tested and deployed to GitHub Pages.

## Roadmap

- **Full scoring:** golden apples and bees, and any number of color-matched portal pairs.
- **Faster, MIT-licensed solver:** replace GLPK with HiGHS.
- **Map editor:** fix any tile by hand before solving, or build a board from scratch.
- **New recognizer:** works on full phone and desktop screenshots, tells all tile types and portal colors
  apart, and flags any tile it isn't sure about.
- **Redesigned interface:** walls drawn over your own screenshot, a score breakdown, shareable links,
  and a mobile-first layout.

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

Perfect Pasture is an unofficial fan project and is not affiliated with enclose.horse. All credit for
the game goes to its creator.

## License

[MIT](LICENSE). Copyright (c) 2026 Yigit Polat and copyright (c) 2026 Matthew Dietsch. Third-party
components are listed in [NOTICE.md](NOTICE.md).
