// Small text helpers shared by the UI and user-facing messages.
import { ITEM_BONUS, type Item } from "./scoring";

/** A count with its noun: "1 wall", "3 walls". Pass the plural for irregular words ("cherries"). */
export const countOf = (n: number, singular: string, plural = `${singular}s`): string =>
  `${n} ${n === 1 ? singular : plural}`;

/** A signed point value with a true minus sign: "+3", "−5". */
export const signedPoints = (n: number): string => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);

/** An item's bonus as shown next to its name, e.g. "+10" for a golden apple. */
export const itemPoints = (item: Item): string => signedPoints(ITEM_BONUS[item]);
