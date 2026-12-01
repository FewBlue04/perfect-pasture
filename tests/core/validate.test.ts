// Board checks that decide whether a board can be solved.
import { describe, expect, it } from "vitest";
import { boardFromText, type Board } from "../../src/core/board";
import { blockingIssues, validateBoard } from "../../src/core/validate";

describe("validateBoard", () => {
  const codes = (rows: string[]) => validateBoard(boardFromText(rows)).map((i) => i.code);

  it("accepts a normal board", () => expect(codes(["~~~", "~H~", "~~~"])).toEqual([]));
  it("needs a horse", () => expect(codes(["...", "...", "..."])).toEqual(["no-horse"]));
  it("rejects a horse on the edge", () => expect(codes(["H..", "...", "..."])).toEqual(["horse-on-edge"]));
  it("rejects a portal without a partner", () =>
    expect(codes(["....", ".Hp.", "....", "...."])).toEqual(["portal-unpaired"]));
  it("rejects three portals of one color", () =>
    expect(codes(["p...", ".Hp.", "....", "...p"])).toEqual(["portal-unpaired"]));
  it("rejects a board smaller than 3×3", () => expect(codes(["~H", "~~"])).toContain("too-small"));

  it("rejects a horse standing in water or on an item", () => {
    const at = (kind: "water" | "cherry"): Board => {
      const b = boardFromText(["~~~", "~H~", "~~~"]);
      b.tiles[4] = { kind };
      return b;
    };
    expect(validateBoard(at("water")).map((i) => i.code)).toEqual(["horse-on-water"]);
    expect(validateBoard(at("cherry")).map((i) => i.code)).toEqual(["horse-on-item"]);
  });

  it("only errors block solving", () => {
    const issues = validateBoard(boardFromText(["...", "...", "..."]));
    expect(blockingIssues(issues)).toEqual(issues);
    expect(blockingIssues([{ ...issues[0], severity: "warning" }])).toEqual([]);
  });
});
