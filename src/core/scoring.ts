import type { Tile } from "./board";

/** Every enclosed tile scores 1. Items add a bonus on top (confirmed rule: tile + bonus). */
export const TILE_POINTS = 1;

export const ITEM_BONUS = {
  cherry: 3,
  apple: 10,
  bee: -5,
} as const;

export type Item = keyof typeof ITEM_BONUS;

export const isItem = (kind: Tile["kind"]): kind is Item => kind in ITEM_BONUS;

/** Points a tile contributes when it is inside the pen. Water never is. */
export function tileValue(tile: Tile): number {
  if (tile.kind === "water") return 0;
  return TILE_POINTS + (isItem(tile.kind) ? ITEM_BONUS[tile.kind] : 0);
}
