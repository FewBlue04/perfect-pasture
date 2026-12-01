// The landing page's example board must be the real Day 317 puzzle with a legal, optimal pen.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { boardToFixture } from "../../src/core/board";
import { evaluate } from "../../src/core/evaluate";
import { HERO_BOARD, HERO_SCORE, HERO_SOLUTION } from "../../src/ui/heroBoard";
import manifest from "../fixtures/maps/manifest.json";
import { FIXTURES_DIR } from "../helpers/fixtures";
import { wallPlacementErrors } from "../helpers/referee";

describe("landing-page hero board", () => {
  const day317 = manifest.maps.find((m) => m.file === "day-317.png")!;

  it("is Day 317 as the recognizer reads it", () => {
    const expected = JSON.parse(
      fs.readFileSync(path.join(FIXTURES_DIR, "maps/expected/day-317.json"), "utf8"),
    );
    expect(boardToFixture(HERO_BOARD)).toEqual({ rows: expected.rows, portals: expected.portals });
  });

  it("shows a legal pen with the game's optimal score", () => {
    expect(wallPlacementErrors(HERO_BOARD, HERO_SOLUTION.walls, day317.walls)).toEqual([]);
    const e = evaluate(HERO_BOARD, HERO_SOLUTION.walls);
    expect(e.escapes).toBe(false);
    expect(HERO_SCORE).toBe(day317.optimalScore);
  });
});
