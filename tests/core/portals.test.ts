// The 9-color portal palette: hue matching, labels and display colors.
import { describe, expect, it } from "vitest";
import {
  PORTAL_COLORS,
  hueDistance,
  nearestPortalColor,
  portalColor,
  portalHex,
  portalLabel,
} from "../../src/core/portals";

describe("portal palette", () => {
  it("has the game's 9 colors", () => {
    expect(PORTAL_COLORS.map((c) => c.id)).toEqual([
      "red",
      "orange",
      "yellow",
      "lime",
      "green",
      "light-blue",
      "dark-blue",
      "purple",
      "pink",
    ]);
  });

  it("keeps every pair of colors at least 20° apart in hue (closest: lime vs green, 26°)", () => {
    for (const a of PORTAL_COLORS) {
      for (const b of PORTAL_COLORS)
        if (a !== b) expect(hueDistance(a.hue, b.hue)).toBeGreaterThanOrEqual(20);
    }
  });

  it("maps hues measured in real screenshots to the right color", () => {
    // From tests/fixtures/portal2.png and maps/weekly-19.png (lime there, not mint green).
    const measured: [number, string][] = [
      [60, "yellow"],
      [62, "yellow"],
      [93, "lime"],
      [119, "green"],
      [203, "light-blue"],
      [236, "dark-blue"],
      [268, "purple"],
      [306, "pink"],
      [348, "red"],
      [5, "red"],
      [24, "orange"],
    ];
    for (const [hue, id] of measured) expect(nearestPortalColor(hue).id, `hue ${hue}`).toBe(id);
  });

  it("labels extra pairs of a color with a number", () => {
    expect(portalLabel("light-blue")).toBe("light blue");
    expect(portalLabel("orange-2")).toBe("orange 2");
  });

  it("falls back to the base color for numbered ids, and to grey for unknown ids", () => {
    expect(portalColor("orange-2")?.id).toBe("orange");
    expect(portalHex("orange-2")).toBe(portalHex("orange"));
    expect(portalColor("x")).toBeUndefined();
    expect(portalLabel("x")).toBe("x");
    expect(portalHex("x")).toBe("#b8b8b8");
  });
});
