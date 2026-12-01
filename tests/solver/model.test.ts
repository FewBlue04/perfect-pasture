// The MILP builder and the steps around the solve, tested without running HiGHS.
import { describe, expect, it } from "vitest";
import { boardFromText } from "../../src/core/board";
import { buildPenModel, scoreUpperBound } from "../../src/solver/model";
import { pruneWalls, scoreFromObjective } from "../../src/solver/pipeline";

describe("buildPenModel", () => {
  it("rejects an invalid wall limit", () => {
    const board = boardFromText(["~~~", "~H~", "~~~"]);
    expect(() => buildPenModel(board, -1)).toThrow("invalid wall limit");
    expect(() => buildPenModel(board, 1.5)).toThrow("invalid wall limit");
  });

  it("needs no solver when the horse is on the edge", () => {
    expect(buildPenModel(boardFromText(["H..", "...", "..."]), 3)).toMatchObject({ kind: "impossible" });
  });

  it("needs no solver when the horse touches an edge tile that can't be walled", () => {
    // The cherry above the horse is on the edge and can't hold a wall, so the horse always escapes.
    expect(buildPenModel(boardFromText(["~c~", "~H~", "~.~", "~~~"]), 3)).toMatchObject({
      kind: "impossible",
      reason: expect.stringContaining("can't be walled off"),
    });
  });

  it("uses a wall penalty small enough never to cost a point", () => {
    const built = buildPenModel(boardFromText(["~.~.~", "~...~", "~.H.~", "~...~", "~~~~~"]), 4);
    if (built.kind !== "model") throw new Error("expected a model");
    expect(built.model.maxWalls * built.model.wallPenalty).toBeLessThan(0.5);
    expect(built.model.wallCols).toHaveLength(10); // the 2 gaps and the 8 grass tiles around the horse
  });
});

describe("score bounds", () => {
  const built = buildPenModel(boardFromText(["~.~.~", "~...~", "~.H.~", "~...~", "~~~~~"]), 2);
  if (built.kind !== "model") throw new Error("expected a model");
  const { model } = built;

  it("recovers the integer score from an objective that includes wall penalties", () => {
    expect(scoreFromObjective(9 - 2 * model.wallPenalty)).toBe(9);
  });

  it("turns the solver's objective bound into a score bound", () => {
    expect(scoreUpperBound(model, 9 - 2 * model.wallPenalty)).toBe(9);
    expect(scoreUpperBound(model, 9.4)).toBe(9);
  });
});

describe("pruneWalls", () => {
  const room = boardFromText(["~~.~~", "~...~", "~.H.~", "~...~", "~~~~~"]);

  it("drops walls that don't help and sorts the rest in reading order", () => {
    // (1, 1) only shrinks the pen; (2, 0) closes the gap.
    expect(
      pruneWalls(room, [
        { x: 1, y: 1 },
        { x: 2, y: 0 },
      ]),
    ).toEqual([{ x: 2, y: 0 }]);
  });

  it("leaves a leaking placement alone apart from sorting", () => {
    expect(
      pruneWalls(room, [
        { x: 3, y: 3 },
        { x: 1, y: 1 },
      ]),
    ).toEqual([
      { x: 1, y: 1 },
      { x: 3, y: 3 },
    ]);
  });
});
