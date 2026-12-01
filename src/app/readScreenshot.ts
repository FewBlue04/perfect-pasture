// Turns a screenshot file into a Board with the recognizer.
import type { Board, Point } from "../core/board";
import { recognize } from "../recognize";

/** A board read from a screenshot, plus what the editor needs for the comparison overlay. */
export interface Recognized {
  board: Board;
  image: HTMLImageElement;
  /** Where tile (0, 0) starts in the screenshot, and the (square) tile size in screenshot pixels. */
  geometry: { x0: number; y0: number; cell: number };
  /** Tiles the recognizer wasn't sure about. */
  uncertain: Point[];
}

/** Decodes an image file in the browser and reads the board from it. Rejects with a user-facing message. */
export async function recognizeScreenshot(file: Blob): Promise<Recognized> {
  const image = await loadImage(file);
  // Let the browser paint the loading state before the CPU-heavy work.
  await new Promise((r) => setTimeout(r, 30));
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let result: ReturnType<typeof recognize>;
  try {
    result = recognize(pixels);
  } catch (e) {
    // Keep the underlying error for debugging; the user sees the friendly message.
    throw new Error("Couldn't find the puzzle grid in that image. Try a screenshot cropped to the board.", {
      cause: e,
    });
  }
  const { x0, y0, cell } = result.grid;
  return {
    board: result.board,
    image,
    geometry: { x0, y0, cell },
    uncertain: result.uncertain,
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
