// The recognizer on real puzzles. Expected boards were produced by this recognizer and validated by solving
// each one to the optimal score the game reports; the score check below re-proves that on every run.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { boardToFixture, indexOf, type BoardFixture } from "../../src/core/board";
import { recognize } from "../../src/recognize";
import type { RgbaImage } from "../../src/recognize/image";
import manifest from "../fixtures/maps/manifest.json";
import { FIXTURES_DIR } from "../helpers/fixtures";
import { jpegRoundTrip, loadFixtureImage, scaleImage } from "../helpers/image";
import { solveBoard } from "../helpers/solve";

const expectedBoard = (file: string): BoardFixture =>
  JSON.parse(
    fs.readFileSync(path.join(FIXTURES_DIR, "maps/expected", file.replace(".png", ".json")), "utf8"),
  );

const label = (m: (typeof manifest.maps)[number]) =>
  `${m.puzzle}${"title" in m ? ` (${m.title})` : ""}: ${m.walls} walls → ${m.optimalScore}`;

describe("real puzzles: screenshot → board → the game's optimal score", () => {
  it.each(manifest.maps.map((m) => [label(m), m] as const))("%s", async (_, m) => {
    const r = recognize(loadFixtureImage(`maps/${m.file}`));
    const { rows, portals } = expectedBoard(m.file);
    expect(boardToFixture(r.board)).toEqual({ rows, portals });
    expect(r.uncertain).toEqual([]);

    const out = await solveBoard(r.board, m.walls, 60);
    if (out.kind !== "solved") throw new Error(`expected a solution, got ${out.kind}`);
    expect(out.optimal).toBe(true);
    expect(out.evaluation.breakdown.score).toBe(m.optimalScore);
  });
});

describe("all 9 portal colors (tests/fixtures/portal-colors.json)", () => {
  it("reads every pair with the right color, including lime vs green", () => {
    const ref = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, "portal-colors.json"), "utf8"));
    const r = recognize(loadFixtureImage(ref.file));
    expect({ width: r.board.width, height: r.board.height, horse: r.board.horse }).toEqual({
      width: ref.width,
      height: ref.height,
      horse: ref.horse,
    });
    for (const [color, cells] of Object.entries(ref.pairs) as [string, [number, number][]][]) {
      for (const [x, y] of cells)
        expect(r.board.tiles[indexOf(r.board, { x, y })], `${color} at (${x}, ${y})`).toEqual({
          kind: "portal",
          portal: color,
        });
    }
    expect(r.board.tiles.filter((t) => t.kind === "portal")).toHaveLength(18);
    expect(r.uncertain).toEqual([]);
  });
});

describe("robust to smaller and compressed screenshots", () => {
  const variants: [string, (img: RgbaImage) => RgbaImage][] = [
    ["75% size", (img) => scaleImage(img, 0.75)],
    ["50% size", (img) => scaleImage(img, 0.5)],
    ["JPEG quality 70", (img) => jpegRoundTrip(img, 70)],
    ["50% size + JPEG quality 70", (img) => jpegRoundTrip(scaleImage(img, 0.5), 70)],
  ];
  const cases = manifest.maps.flatMap((m) =>
    variants.map(([name, f]) => [`${m.puzzle}, ${name}`, m.file, f] as const),
  );
  it.each(cases)("%s reads the same board", (_, file, distort) => {
    const r = recognize(distort(loadFixtureImage(`maps/${file}`)));
    const { rows, portals } = expectedBoard(file);
    const got = boardToFixture(r.board);
    expect(got.rows).toEqual(rows);
    expect(got.portals).toEqual(portals);
  });
});
