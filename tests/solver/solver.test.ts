// The solver end to end (model, HiGHS, pipeline): game rules on hand-made boards, then exact agreement with
// brute force on 200 random boards.
import { describe, expect, it } from "vitest";
import { boardFromText, boardToText, indexOf, type Board, type Tile } from "../../src/core/board";
import { evaluate } from "../../src/core/evaluate";
import type { SolveOutcome } from "../../src/solver/pipeline";
import { bruteForceBest } from "../helpers/bruteForce";
import { wallPlacementErrors } from "../helpers/referee";
import { solveBoard } from "../helpers/solve";

/** Every solved answer must be legal, enclosed, honestly scored, and free of useless walls. */
function expectValidSolution(board: Board, maxWalls: number, out: SolveOutcome) {
  if (out.kind !== "solved") throw new Error(`expected a solution, got ${out.kind}`);
  expect(wallPlacementErrors(board, out.walls, maxWalls)).toEqual([]);
  const e = evaluate(board, out.walls);
  expect(e.escapes).toBe(false);
  expect(e.breakdown).toEqual(out.evaluation.breakdown);
  for (const wall of out.walls) {
    const without = evaluate(
      board,
      out.walls.filter((w) => w !== wall),
    );
    // Removing any wall must let the horse out or lower the score.
    expect(without.escapes || without.breakdown.score < e.breakdown.score).toBe(true);
  }
  return out;
}

describe("solver: rules", () => {
  it("encloses the horse with the walls available", async () => {
    // Water room with two gaps on the top edge; both must be walled.
    const board = boardFromText(["~.~.~", "~...~", "~.H.~", "~...~", "~~~~~"]);
    const out = expectValidSolution(board, 2, await solveBoard(board, 2));
    expect(out.walls).toEqual([
      { x: 1, y: 0 },
      { x: 3, y: 0 },
    ]);
    expect(out.optimal).toBe(true);
    expect(out.evaluation.breakdown.score).toBe(9);
  });

  it("can't dodge a bee: a bee tile can't be walled, so a bee next to the pen must be fenced off", async () => {
    // The bee at (3,2) can't hold a wall, so the solver must either take the −4 or fence it off using
    // grass tiles. Brute force says which is better.
    const board = boardFromText(["~~~~~~", "~.H.~~", "~..B.~", "~....~", "~~~~~~"]);
    const out = expectValidSolution(board, 3, await solveBoard(board, 3));
    const brute = bruteForceBest(board, 3)!;
    expect(out.evaluation.breakdown.score).toBe(brute.score);
    // Every wall stands on grass, never on the bee.
    for (const w of out.walls) expect(board.tiles[indexOf(board, w)].kind).toBe("grass");
  });

  it("excludes bees when that scores higher, and includes apples", async () => {
    const board = boardFromText(["~~~~~~~", "~A.H.B~", "~~~~~~~"]);
    // Walling (4,1) cuts off the bee (−4), so the pen is A + . + H = 11 + 1 + 1 = 13.
    const out = expectValidSolution(board, 1, await solveBoard(board, 1));
    expect(out.walls).toEqual([{ x: 4, y: 1 }]);
    expect(out.evaluation.breakdown.score).toBe(13);
  });

  it("accounts for portals: a room whose portal leads outside needs its partner walled in", async () => {
    // Left room is sealed by water except through the portal pair p.
    const board = boardFromText(["~~~~~~~", "~.H.~..", "~.p.~p.", "~~~~~..", "......."]);
    const out = expectValidSolution(board, 4, await solveBoard(board, 4));
    expect(out.evaluation.breakdown.score).toBe(bruteForceBest(board, 4)!.score);
    // With no walls the horse escapes through the portal.
    expect((await solveBoard(board, 0)).kind).toBe("impossible");
  });

  it("handles many portal colors at once", async () => {
    const board = boardFromText([
      "~~~~~~~~~",
      "~a.b.c.d~",
      "~.......~",
      "~..H....~",
      "~d.c.b.a~",
      "~~~~~~~~~",
    ]);
    const out = expectValidSolution(board, 0, await solveBoard(board, 0));
    expect(out.evaluation.breakdown.tiles).toBe(28);
  });

  it("reports when there aren't enough walls", async () => {
    const board = boardFromText([".....", ".....", "..H..", ".....", "....."]);
    expect(await solveBoard(board, 3)).toMatchObject({ kind: "impossible" });
  });

  it("refuses an invalid board instead of guessing", async () => {
    const board = boardFromText(["~~~~", "~Hp~", "~..~", "~~~~"]);
    const out = await solveBoard(board, 2);
    expect(out.kind).toBe("invalid");
  });
});

describe("solver: matches brute force on random boards", () => {
  // Deterministic PRNG so failures are reproducible.
  function rng(seed: number) {
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
  }

  function randomBoard(seed: number): Board {
    const rand = rng(seed);
    const width = 5 + Math.floor(rand() * 2);
    const height = 5 + Math.floor(rand() * 2);
    const tiles: Tile[] = [];
    for (let i = 0; i < width * height; i++) {
      const x = i % width;
      const y = Math.floor(i / width);
      const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      const r = rand();
      // Like real maps: a mostly-water border with a few gaps, and a varied interior.
      if (edge) tiles.push({ kind: r < 0.85 ? "water" : r < 0.88 ? "cherry" : "grass" });
      else
        tiles.push({
          kind: r < 0.2 ? "water" : r < 0.28 ? "cherry" : r < 0.33 ? "apple" : r < 0.43 ? "bee" : "grass",
        });
    }
    // Optional portal pair somewhere.
    if (rand() < 0.5) {
      tiles[Math.floor(rand() * tiles.length)] = { kind: "portal", portal: "x" };
      tiles[Math.floor(rand() * tiles.length)] = { kind: "portal", portal: "x" };
    }
    // Horse on an interior tile.
    const hx = 1 + Math.floor(rand() * (width - 2));
    const hy = 1 + Math.floor(rand() * (height - 2));
    tiles[hy * width + hx] = { kind: "grass" };
    return { width, height, tiles, horse: { x: hx, y: hy } };
  }

  const cases = Array.from({ length: 200 }, (_, i) => i + 1);
  const maxWallsFor = (seed: number) => seed % 6; // 0..5
  // Each seed is solved once and shared, so the summary test below also works when run on its own.
  const solved = new Map<number, Promise<SolveOutcome>>();
  const solveSeed = (seed: number) => {
    if (!solved.has(seed)) solved.set(seed, solveBoard(randomBoard(seed), maxWallsFor(seed)));
    return solved.get(seed)!;
  };

  it.each(cases)("seed %i", async (seed) => {
    const board = randomBoard(seed);
    const maxWalls = maxWallsFor(seed);
    const out = await solveSeed(seed);
    if (out.kind === "invalid") return; // e.g. the two portals landed on the same tile
    const brute = bruteForceBest(board, maxWalls);
    const context = `\n${boardToText(board).join("\n")}\nk=${maxWalls}`;
    if (brute === null) {
      expect(out.kind, context).toBe("impossible");
    } else {
      expectValidSolution(board, maxWalls, out);
      if (out.kind === "solved") {
        expect(out.evaluation.breakdown.score, context).toBe(brute.score);
        expect(out.optimal).toBe(true);
      }
    }
  });

  it("the random boards actually exercise the solver (most are solvable)", async () => {
    const kinds = (await Promise.all(cases.map(solveSeed))).map((o) => o.kind);
    const solvedCount = kinds.filter((k) => k === "solved").length;
    expect(solvedCount, JSON.stringify(kinds)).toBeGreaterThanOrEqual(cases.length / 2);
  });
});
