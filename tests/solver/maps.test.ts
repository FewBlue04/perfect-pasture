// End to end on real puzzles: screenshot → recognizer → solver must reach the optimal score the game
// reports. This checks the recognizer, the scoring rules, and the solver against the game itself.
import { describe, expect, it } from "vitest";
import manifest from "../fixtures/maps/manifest.json";
import { legacyToBoard } from "../../src/legacy/toBoard";
import { parseFixture } from "../helpers/fixtures";
import { solveBoard } from "../helpers/solve";

// Maps the legacy recognizer reads correctly today. The rest wait for the Phase 3 recognizer: it doesn't
// know apples or bees, and it misreads the grid size or horse on several boards.
const READ_CORRECTLY = new Set(["day-334.png", "community-pick-gridlock.png"]);

describe("real puzzles reach the game's optimal score", () => {
  for (const map of manifest.maps) {
    const name = `${map.puzzle}${"title" in map ? ` (${map.title})` : ""}: ${map.walls} walls → ${map.optimalScore}`;
    if (!READ_CORRECTLY.has(map.file)) {
      it.todo(`${name} [needs the new recognizer]`);
      continue;
    }
    it(name, async () => {
      console.warn = () => {}; // the legacy recognizer logs fallbacks
      const board = legacyToBoard(parseFixture(`maps/${map.file}`).out);
      const out = await solveBoard(board, map.walls, 60);
      expect(out.kind).toBe("solved");
      if (out.kind !== "solved") return;
      expect(out.optimal).toBe(true);
      expect(out.evaluation.breakdown.score).toBe(map.optimalScore);
    });
  }
});
