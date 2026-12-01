import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { detectGridDimensionsFromPixels, parsePixelsToGrid } from "../../src/legacy/recognizer";

export const FIXTURES_DIR = path.resolve(import.meta.dirname, "../fixtures");

export function loadPng(file: string) {
  const png = PNG.sync.read(fs.readFileSync(path.join(FIXTURES_DIR, file)));
  return { width: png.width, height: png.height, pixels: png.data };
}

/** Run the legacy recognizer on a fixture exactly as the app does. */
export function parseFixture(file: string) {
  const { width, height, pixels } = loadPng(file);
  const dims = detectGridDimensionsFromPixels(pixels, width, height, true, 8);
  const out = parsePixelsToGrid(pixels, width, height, dims.cols, dims.rows, 0.0);
  return { dims, out };
}
