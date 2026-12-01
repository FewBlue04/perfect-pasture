// The original project's test screenshots, now read by the new recognizer. Each distorted variant (JPEG
// quality 20, half size, hue/saturation/contrast changes) must read exactly like its base image.
//
// Excluded: p4_crop_random_*, p5_crop_random_*, p4_combined_2 and p5_combined_2 crop through the middle of
// tiles. Screenshots that aren't cropped to the board are deferred (see README roadmap, "Later").
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { boardToFixture, pointOf, portalGroups } from "../../src/core/board";
import { recognize } from "../../src/recognize";
import { FIXTURES_DIR } from "../helpers/fixtures";
import { loadFixtureImage } from "../helpers/image";

const EXCLUDED = /crop_random|combined_2/;

const read = (file: string) => recognize(loadFixtureImage(file));
const count = (file: string) => {
  const { board } = read(file);
  const kinds: Record<string, number> = {};
  for (const t of board.tiles) kinds[t.kind] = (kinds[t.kind] ?? 0) + 1;
  return { size: `${board.width}x${board.height}`, horse: board.horse, ...kinds };
};

describe("known values from the original project", () => {
  // The original counted the horse's tile separately; here it is grass under the horse.
  it("p4.png", () =>
    expect(count("p4.png")).toEqual({ size: "30x30", horse: { x: 7, y: 23 }, water: 413, grass: 487 }));
  it("p5.png", () =>
    expect(count("p5.png")).toEqual({
      size: "12x14",
      horse: { x: 6, y: 7 },
      water: 53,
      grass: 105,
      cherry: 10,
    }));
});

for (const family of ["p2", "p3", "p4", "p5"]) {
  describe(`${family} variants read like ${family}.png`, () => {
    const base = boardToFixture(read(`${family}.png`).board);
    const variants = fs
      .readdirSync(FIXTURES_DIR)
      .filter((f) => f.startsWith(`${family}_`) && f.endsWith(".png") && !EXCLUDED.test(f))
      .sort();
    it.each(variants)("%s", (file) => {
      const r = read(file);
      const got = boardToFixture(r.board);
      // Heavy JPEG at half size may misread a tile, but must then flag it for review.
      const wrong: string[] = [];
      got.rows.forEach((row, y) =>
        [...row].forEach((ch, x) => {
          if (ch !== base.rows[y]?.[x] && !r.uncertain.some((p) => p.x === x && p.y === y))
            wrong.push(`(${x}, ${y})`);
        }),
      );
      expect(got.rows.length).toBe(base.rows.length);
      expect(wrong, "misread tiles that weren't flagged").toEqual([]);
    });
  });
}

describe("portals", () => {
  // The original test expected 8 pairs: its recognizer couldn't see mint green. The board has all 9 colors.
  it("portal2.png: 9 pairs, each 2 tiles apart", () => {
    const { board } = read("portal2.png");
    const groups = [...portalGroups(board).values()];
    expect(groups).toHaveLength(9);
    for (const g of groups) {
      expect(g).toHaveLength(2);
      const [a, b] = g.map((i) => pointOf(board, i));
      expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBe(2);
    }
  });

  it("portal.png: 3 pairs around the horse, read tile for tile", () => {
    // Read off the screenshot by eye: light blue (a), dark blue (b) and purple (d) pairs, and a little pond.
    const r = read("portal.png");
    expect(boardToFixture(r.board)).toEqual({
      rows: [
        "............",
        ".a........b.",
        "............",
        "............",
        ".....d......",
        "............",
        "............",
        "............",
        ".....~......",
        "....~b~.....",
        "...~aHd~....",
        "....~~~.....",
      ],
      portals: { a: "light-blue", b: "dark-blue", d: "purple" },
    });
    expect(r.uncertain).toEqual([]);
  });

  it("portal_cherries.png: 7 pairs and 2 cherries, not confused with each other", () => {
    const { board } = read("portal_cherries.png");
    const pairs = [...portalGroups(board).values()].map((g) =>
      g
        .map((i) => pointOf(board, i))
        .map((p) => `${p.x},${p.y}`)
        .sort()
        .join(" <-> "),
    );
    expect(pairs.sort()).toEqual(
      [
        "0,9 <-> 8,0",
        "1,1 <-> 9,9",
        "1,5 <-> 5,1",
        "10,2 <-> 3,7",
        "2,10 <-> 9,3",
        "11,5 <-> 11,9",
        "7,8 <-> 8,11",
      ].sort(),
    );
    const cherries = board.tiles.flatMap((t, i) => (t.kind === "cherry" ? [pointOf(board, i)] : []));
    expect(cherries).toEqual([
      { x: 9, y: 7 },
      { x: 5, y: 10 },
    ]);
  });
});
