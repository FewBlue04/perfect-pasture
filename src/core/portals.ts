// The portal colors enclose.horse uses. A portal tile's `portal` field holds one of these ids; two tiles with
// the same id are a pair. Ids outside the palette (e.g. "orange-2" when the recognizer finds two orange pairs)
// are allowed and shown with their base color.

export interface PortalColor {
  id: string;
  label: string;
  /** Display color for the editor and renderer. */
  hex: string;
}

export const PORTAL_COLORS: readonly PortalColor[] = [
  { id: "light-blue", label: "light blue", hex: "#7cc8f0" },
  { id: "dark-blue", label: "dark blue", hex: "#3f55d8" },
  { id: "purple", label: "purple", hex: "#9a4fe0" },
  { id: "pink", label: "pink", hex: "#e45cc8" },
  { id: "red", label: "red", hex: "#e04a5c" },
  { id: "orange", label: "orange", hex: "#f0924a" },
  { id: "yellow", label: "yellow", hex: "#f2e15a" },
  { id: "green", label: "green", hex: "#8fe05a" },
];

const byId = new Map(PORTAL_COLORS.map((c) => [c.id, c]));

/** The palette entry for an id, or for its base color ("orange-2" → orange). */
export function portalColor(id: string): PortalColor | undefined {
  return byId.get(id) ?? byId.get(id.replace(/-\d+$/, ""));
}

export function portalLabel(id: string): string {
  const base = portalColor(id);
  if (!base) return id;
  const suffix = id.match(/-(\d+)$/)?.[1];
  return suffix && !byId.has(id) ? `${base.label} ${suffix}` : base.label;
}

export function portalHex(id: string): string {
  return portalColor(id)?.hex ?? "#b8b8b8";
}
