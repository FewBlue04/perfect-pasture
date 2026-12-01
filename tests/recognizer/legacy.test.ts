// Regression tests for the legacy recognizer (ported from tests/js/*.js).
// These check consistency, not ground truth: every distorted variant must parse
// identically to its base image. Phase 3 adds hand-labeled expected grids.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { FIXTURES_DIR, parseFixture } from "../helpers/fixtures";

// Fixture policy from the original project: downscales in [0.5, 1.0], JPEG quality >= 20.
function isAllowedVariant(file: string): boolean {
  const scale = file.match(/_scale_([0-9]+(?:\.[0-9]+)?)/);
  if (scale && (Number(scale[1]) < 0.5 || Number(scale[1]) > 1.0)) return false;
  const q = file.match(/_jpg_q(\d+)/);
  if (q && Number(q[1]) < 20) return false;
  return true;
}

function summarize(file: string) {
  const { dims, out } = parseFixture(file);
  return {
    dims: `${dims.cols}x${dims.rows}`,
    horse: out.horsePos,
    water: out.debug.waterCount,
    grass: out.debug.grassCount,
    cherries: out.debug.cherryCount,
    cherryCells: out.debug.cherryCells.map((c: { x: number; y: number }) => `${c.x},${c.y}`).sort(),
    grid: out.grid,
  };
}

const BASE_EXPECTATIONS: Record<string, object> = {
  "p4.png": { dims: "30x30", horse: { x: 7, y: 23 }, water: 413, grass: 486, cherries: 0 },
  "p5.png": { dims: "12x14", horse: { x: 6, y: 7 }, water: 53, grass: 104, cherries: 10 },
};

for (const family of ["p2", "p3", "p4", "p5"]) {
  describe(`${family} family`, () => {
    const base = summarize(`${family}.png`);

    if (BASE_EXPECTATIONS[`${family}.png`]) {
      it(`${family}.png matches known values`, () => {
        expect(base).toMatchObject(BASE_EXPECTATIONS[`${family}.png`]);
      });
    }

    const variants = fs
      .readdirSync(FIXTURES_DIR)
      .filter((f) => f.startsWith(`${family}_`) && f.endsWith(".png") && isAllowedVariant(f))
      .sort();

    it.each(variants)("%s parses identically to the base image", (file) => {
      expect(summarize(file)).toEqual(base);
    });
  });
}

describe("portals", () => {
  it("portal2.png: 8 pairs, each 2 tiles apart, no tile reused", () => {
    const pairs = parseFixture("portal2.png").out.portalPairs;
    expect(pairs).toHaveLength(8);
    const used = new Set<string>();
    for (const { a, b } of pairs) {
      expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBe(2);
      for (const k of [`${a.x},${a.y}`, `${b.x},${b.y}`]) {
        expect(used.has(k)).toBe(false);
        used.add(k);
      }
    }
  });

  it("portal_cherries.png: cherries are not mistaken for portals", () => {
    const cells = parseFixture("portal_cherries.png").out.debug.cherryCells;
    expect(cells.map((c: { x: number; y: number }) => `${c.x},${c.y}`).sort()).toEqual(["5,10", "9,7"]);
  });

  it("portal_cherries.png: all 7 colors pair correctly", () => {
    const pairs = parseFixture("portal_cherries.png").out.portalPairs;
    const asKeys = pairs.map(({ a, b }: { a: { x: number; y: number }; b: { x: number; y: number } }) =>
      [`${a.x},${a.y}`, `${b.x},${b.y}`].sort().join(" <-> "),
    );
    // Verified by eye against the screenshot (orange, purple, light blue, dark blue, magenta, yellow, red).
    expect(asKeys.sort()).toEqual(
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
  });
});

describe("all 9 portal colors (tests/fixtures/portal-colors.json)", () => {
  // The legacy recognizer finds 8 of the 9 pairs but misses mint green (its saturation, 0.49, is below the
  // legacy cutoff of 0.55). The Phase 3 recognizer must pass this.
  it.todo("reads every pair with the right color, including lime vs green [needs the new recognizer]");
});
