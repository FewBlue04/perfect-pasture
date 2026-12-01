// The 9 portal colors enclose.horse uses. A portal tile's `portal` field holds one of these ids; two tiles
// with the same id are a pair. Ids outside the palette (e.g. "orange-2" when the recognizer finds two orange
// pairs) are allowed and shown with their base color.
//
// Colors were measured from the game (tests/fixtures/portal2.png): the average of each portal's body
// pixels. The closest pair is lime (93°) and green (119°).

export interface PortalColor {
  id: string;
  label: string;
  /** Display color, as measured in the game. */
  hex: string;
  /** Hue of the portal body in degrees, as measured in the game. */
  hue: number;
}

/** The game's portal colors, in the order the editor numbers them (1–9). */
export const PORTAL_COLORS: readonly PortalColor[] = [
  { id: "red", label: "red", hex: "#c24d61", hue: 350 },
  { id: "orange", label: "orange", hex: "#d28350", hue: 24 },
  { id: "yellow", label: "yellow", hex: "#dbdb5b", hue: 60 },
  { id: "lime", label: "lime", hex: "#97dd5f", hue: 93 },
  { id: "green", label: "green", hex: "#70d96e", hue: 119 },
  { id: "light-blue", label: "light blue", hex: "#5daad7", hue: 202 },
  { id: "dark-blue", label: "dark blue", hex: "#646de2", hue: 236 },
  { id: "purple", label: "purple", hex: "#a166e3", hue: 268 },
  { id: "pink", label: "pink", hex: "#cb49bf", hue: 306 },
];

/** Shortest distance between two hues, in degrees (0–180). */
export const hueDistance = (a: number, b: number): number => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
};

/** The palette color whose hue is closest to `hue`. */
export const nearestPortalColor = (hue: number): PortalColor =>
  PORTAL_COLORS.reduce((best, c) => (hueDistance(c.hue, hue) < hueDistance(best.hue, hue) ? c : best));

const byId = new Map(PORTAL_COLORS.map((c) => [c.id, c]));

/** The palette entry for an id, or for its base color ("orange-2" → orange). */
export function portalColor(id: string): PortalColor | undefined {
  return byId.get(id) ?? byId.get(id.replace(/-\d+$/, ""));
}

/** Human-readable name for a portal id: "light blue", or "orange 2" for a second orange pair. */
export function portalLabel(id: string): string {
  const base = portalColor(id);
  if (!base) return id;
  const suffix = id.match(/-(\d+)$/)?.[1];
  return suffix && !byId.has(id) ? `${base.label} ${suffix}` : base.label;
}

/** Display color for a portal id; grey for ids outside the palette. */
export function portalHex(id: string): string {
  return portalColor(id)?.hex ?? "#b8b8b8";
}
