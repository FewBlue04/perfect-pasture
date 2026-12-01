// The board shown on the landing page: Day 317 and its optimal solution (score 36 with 13 walls), as read
// and solved by the app (see tests/fixtures/maps/expected/day-317.json).
import { boardFromFixture, type Point } from "../core/board";
import { evaluate } from "../core/evaluate";

export const HERO_BOARD = boardFromFixture({
  rows: [
    "...~.....~...",
    "~............",
    ".....~..A...~",
    "...c....~..B.",
    "..~a..~......",
    "~.....b...~..",
    ".B...~....c..",
    "......H..~a.~",
    "..~..........",
    "~.b.~......~.",
    "....A..~.B...",
    ".~...........",
    "......~.....~",
  ],
  portals: { a: "dark-blue", b: "light-blue" },
});

const walls: Point[] = [
  [5, 5],
  [7, 5],
  [4, 6],
  [8, 6],
  [3, 7],
  [9, 8],
  [1, 9],
  [8, 9],
  [2, 10],
  [3, 11],
  [7, 11],
  [4, 12],
  [5, 12],
].map(([x, y]) => ({ x, y }));

const result = evaluate(HERO_BOARD, walls);
/** The optimal walls and the pen they enclose (score 36, the game's optimum). */
export const HERO_SOLUTION = { walls, pen: result.reachable };
export const HERO_SCORE = result.breakdown.score;
