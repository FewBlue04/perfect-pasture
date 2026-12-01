// Grid fitting: the right tile count on every real screenshot, at full size and shrunk.
import { describe, expect, it } from "vitest";
import { findGrid } from "../../src/recognize/grid";
import { loadFixtureImage, scaleImage } from "../helpers/image";

// Tile counts read off the screenshots by eye.
const EXPECTED: [file: string, cols: number, rows: number][] = [
  ["maps/day-336.png", 20, 18],
  ["maps/day-335.png", 15, 15],
  ["maps/day-334.png", 13, 16],
  ["maps/day-333.png", 13, 13],
  ["maps/day-332.png", 14, 14],
  ["maps/day-330.png", 11, 11],
  ["maps/day-317.png", 13, 13],
  ["maps/day-281.png", 17, 17],
  ["maps/day-275.png", 13, 13],
  ["maps/day-259.png", 16, 16],
  ["maps/weekly-19.png", 27, 27],
  ["maps/community-pick-gridlock.png", 29, 29],
  ["portal2.png", 12, 12],
];

describe("findGrid", () => {
  it.each(EXPECTED)("%s is %i × %i", (file, cols, rows) => {
    const g = findGrid(loadFixtureImage(file));
    expect({ cols: g.cols, rows: g.rows }).toEqual({ cols, rows });
  });
});

describe("findGrid on smaller screenshots", () => {
  it.each(EXPECTED.flatMap(([file, cols, rows]) => [0.75, 0.5].map((f) => [file, f, cols, rows] as const)))(
    "%s at %f× is still %i × %i",
    (file, factor, cols, rows) => {
      const g = findGrid(scaleImage(loadFixtureImage(file), factor));
      expect({ cols: g.cols, rows: g.rows }).toEqual({ cols, rows });
    },
  );
});
