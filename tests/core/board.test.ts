// The board model: neighbors and portal links, where walls may go, and the text/fixture format.
import { describe, expect, it } from "vitest";
import {
  boardFromFixture,
  boardFromText,
  boardToFixture,
  boardToText,
  buildNeighbors,
  canWall,
  indexOf,
  type Board,
  type Tile,
} from "../../src/core/board";

describe("board", () => {
  it("round-trips the text format", () => {
    const rows = ["~~~~~", "~.H.~", "~cAB~", "~p.p~", "~~~~~"];
    expect(boardToText(boardFromText(rows))).toEqual(rows);
  });

  it("links the two portals of a color, and only those", () => {
    const b = boardFromText([".....", ".p.q.", "..H..", ".q.p.", "....."]);
    const n = buildNeighbors(b);
    expect(n[indexOf(b, { x: 1, y: 1 })]).toContain(indexOf(b, { x: 3, y: 3 }));
    expect(n[indexOf(b, { x: 1, y: 1 })]).not.toContain(indexOf(b, { x: 1, y: 3 }));
    expect(n[indexOf(b, { x: 3, y: 1 })]).toContain(indexOf(b, { x: 1, y: 3 }));
  });

  it("allows walls only on empty grass, never under the horse", () => {
    const b = boardFromText(["~.cABp", "H....p"]);
    const wallable = b.tiles.map((_, i) => canWall(b, i));
    expect(wallable).toEqual([false, true, false, false, false, false, false, true, true, true, true, false]);
  });

  it("rejects unknown characters and ragged rows", () => {
    expect(() => boardFromText(["..", ".?"])).toThrow("unknown tile");
    expect(() => boardFromText(["...", ".."])).toThrow("row 1");
  });
});

describe("fixture format", () => {
  it("round-trips named portal colors through letters", () => {
    const b = boardFromFixture({
      rows: ["a...b", ".....", "..H..", ".....", "b...a"],
      portals: { a: "dark-blue", b: "light-blue" },
    });
    const fixture = boardToFixture(b);
    expect(fixture.rows).toEqual(["a...b", ".....", "..H..", ".....", "b...a"]);
    expect(fixture.portals).toEqual({ a: "dark-blue", b: "light-blue" });
    expect(boardFromFixture(fixture)).toEqual(b);
  });

  it("keeps single-letter portal ids and gives other ids the next free letter (never c)", () => {
    const p = (id: string): Tile => ({ kind: "portal", portal: id });
    const grass: Tile = { kind: "grass" };
    const b: Board = {
      width: 3,
      height: 3,
      // prettier-ignore
      tiles: [
        p("orange-2"), p("b"),   p("red"),
        grass,         grass,    p("orange-2"),
        p("b"),        p("red"), grass,
      ],
      horse: { x: 1, y: 1 },
    };
    expect(boardToFixture(b)).toEqual({
      rows: ["abd", ".Ha", "bd."],
      portals: { a: "orange-2", b: "b", d: "red" },
    });
  });
});
