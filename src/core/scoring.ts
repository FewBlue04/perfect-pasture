// The game's scoring rules.
import type { Tile } from "./board";

/** Every enclosed tile scores 1. Items add a bonus on top (confirmed rule: tile + bonus). */
export const TILE_POINTS = 1;

/** Bonus points for each item, on top of the tile's own point. */
export const ITEM_BONUS = {
  cherry: 3,
  apple: 10,
  bee: -5,
} as const;

/** The tile kinds that carry a bonus. */
export type Item = keyof typeof ITEM_BONUS;

/** True for kinds that carry a bonus (cherry, apple, bee). */
export const isItem = (kind: string): kind is Item => kind in ITEM_BONUS;

/** Points a tile contributes when it is inside the pen. Water never is. */
export function tileValue(tile: Tile): number {
  if (tile.kind === "water") return 0;
  return TILE_POINTS + (isItem(tile.kind) ? ITEM_BONUS[tile.kind] : 0);
}
