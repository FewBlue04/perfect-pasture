// Text helpers used in the UI and messages.
import { describe, expect, it } from "vitest";
import { countOf, itemPoints, signedPoints } from "../../src/core/format";

describe("format", () => {
  it("pluralizes counts, including irregular words", () => {
    expect(countOf(1, "wall")).toBe("1 wall");
    expect(countOf(0, "wall")).toBe("0 walls");
    expect(countOf(2, "cherry", "cherries")).toBe("2 cherries");
  });

  it("signs points with a true minus sign", () => {
    expect(signedPoints(3)).toBe("+3");
    expect(signedPoints(-5)).toBe("−5");
    expect([itemPoints("cherry"), itemPoints("apple"), itemPoints("bee")]).toEqual(["+3", "+10", "−5"]);
  });
});
