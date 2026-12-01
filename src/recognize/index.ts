// Reads an enclose.horse screenshot into a Board.
//   1. findGrid: tile size and position from the grid lines.
//   2. classifyCell: each tile's kind from its color mix and shape.
//   3. Portals take the nearest of the 9 measured portal colors.
//   4. Board rules: the horse is the tile with the most white; tiles with weak evidence are flagged.

import { pointOf, portalGroups, type Board, type Point, type Tile } from "../core/board";
import { hueDistance, nearestPortalColor } from "../core/portals";
import { classifyCell, measureCell, type CellReading } from "./classify";
import { findGrid, type GridFit } from "./grid";
import type { RgbaImage } from "./image";

/** Everything the recognizer read from a screenshot. */
export interface Recognition {
  board: Board;
  grid: GridFit;
  readings: CellReading[];
  /** Tiles the user should double-check. */
  uncertain: Point[];
}

/** Below this, a tile is flagged for review. */
const CONFIDENT = 0.25;
/** The horse sprite covers roughly 25–45% of its tile in white. */
const MIN_HORSE_WHITE = 0.1;
/** Lime and green, the closest portal colors, are 26° apart; half that is the most a hue may be off. */
const MAX_HUE_ERROR = 10;

/** Reads a board from screenshot pixels. Throws if no tile grid is found. */
export function recognize(img: RgbaImage): Recognition {
  const grid = findGrid(img);
  const { cols, rows, cell, x0, y0 } = grid;

  const readings: CellReading[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      readings.push(classifyCell(measureCell(img, x0 + x * cell, y0 + y * cell, cell)));
    }
  }

  const tiles: Tile[] = readings.map((r) =>
    r.kind === "portal" ? { kind: "portal", portal: nearestPortalColor(r.hue ?? 0).id } : { kind: r.kind },
  );

  // The horse: the tile with the most white, if there is clearly one.
  let horseAt = -1;
  readings.forEach((r, i) => {
    if (
      r.features.white >= MIN_HORSE_WHITE &&
      (horseAt < 0 || r.features.white > readings[horseAt].features.white)
    ) {
      horseAt = i;
    }
  });
  const uncertain = new Set<number>();
  if (horseAt >= 0) {
    tiles[horseAt] = { kind: "grass" };
    // A second very white tile means we can't be sure which is the horse.
    readings.forEach((r, i) => {
      if (i !== horseAt && r.features.white >= MIN_HORSE_WHITE) {
        uncertain.add(i);
        uncertain.add(horseAt);
      }
    });
  }

  readings.forEach((r, i) => {
    if (r.confidence < CONFIDENT && i !== horseAt) uncertain.add(i);
    // Measured portal hues land within ~3° of a palette color; far off means an unfamiliar color or misread.
    if (r.kind === "portal" && hueDistance(r.hue ?? 0, nearestPortalColor(r.hue ?? 0).hue) > MAX_HUE_ERROR) {
      uncertain.add(i);
    }
  });
  // Portals come in pairs: a color with one tile, or three, needs a look.
  for (const group of portalGroups({ width: cols, height: rows, tiles, horse: null })) {
    if (group[1].length !== 2) for (const i of group[1]) uncertain.add(i);
  }

  const board: Board = { width: cols, height: rows, tiles, horse: null, origin: { x: 0, y: 0 } };
  if (horseAt >= 0) board.horse = pointOf(board, horseAt);
  return {
    board,
    grid,
    readings,
    uncertain: [...uncertain].sort((a, b) => a - b).map((i) => pointOf(board, i)),
  };
}
