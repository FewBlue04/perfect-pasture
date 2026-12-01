// Turns a screenshot file into a Board using the legacy recognizer (replaced in Phase 3).
import type { Board } from "../core/board";
import { detectGridDimensions, parseImageToGrid } from "../legacy/recognizer";
import { legacyToBoard, type LegacyGridData } from "../legacy/toBoard";

export interface Recognized {
  board: Board;
  image: HTMLImageElement;
  /** Where tile (0, 0) starts in the screenshot, and the tile size in screenshot pixels. */
  geometry: { x0: number; y0: number; cellW: number; cellH: number };
}

export async function recognizeScreenshot(file: Blob): Promise<Recognized> {
  const image = await loadImage(file);
  // Let the browser paint the loading state before the CPU-heavy parse.
  await new Promise((r) => setTimeout(r, 30));
  const canvas = document.createElement("canvas");
  const dims = detectGridDimensions(image, canvas);
  const parsed = parseImageToGrid(image, canvas, dims.cols, dims.rows) as LegacyGridData & {
    debug: { gridGeom: { x0: number; y0: number; cellW: number; cellH: number } };
  };
  const { x0, y0, cellW, cellH } = parsed.debug.gridGeom;
  return {
    board: { ...legacyToBoard(parsed), origin: { x: 0, y: 0 } },
    image,
    geometry: { x0, y0, cellW, cellH },
  };
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img); // keep the URL alive: the overlay draws this image later
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file couldn't be opened as an image."));
    };
    img.src = url;
  });
}
