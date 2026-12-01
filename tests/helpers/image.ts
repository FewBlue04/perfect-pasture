// Loads fixture screenshots in Node (pngjs) and distorts them like real-world screenshots.
import fs from "node:fs";
import path from "node:path";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import type { RgbaImage } from "../../src/recognize/image";
import { FIXTURES_DIR } from "./fixtures";

/** Decodes a PNG from tests/fixtures/ (path relative to that folder). */
export function loadFixtureImage(file: string): RgbaImage {
  const png = PNG.sync.read(fs.readFileSync(path.join(FIXTURES_DIR, file)));
  return { width: png.width, height: png.height, data: png.data };
}

/** Bilinear resize, like a phone downscaling a screenshot. */
export function scaleImage(img: RgbaImage, factor: number): RgbaImage {
  const width = Math.round(img.width * factor);
  const height = Math.round(img.height * factor);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(img.height - 1.001, (y + 0.5) / factor - 0.5);
    const y0 = Math.max(0, Math.floor(sy));
    const fy = Math.max(0, sy - y0);
    for (let x = 0; x < width; x++) {
      const sx = Math.min(img.width - 1.001, (x + 0.5) / factor - 0.5);
      const x0 = Math.max(0, Math.floor(sx));
      const fx = Math.max(0, sx - x0);
      for (let c = 0; c < 4; c++) {
        const at = (xx: number, yy: number) => img.data[(yy * img.width + xx) * 4 + c];
        const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
        const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
        data[(y * width + x) * 4 + c] = Math.round(top * (1 - fy) + bottom * fy);
      }
    }
  }
  return { width, height, data };
}

/** Encode and decode as JPEG at the given quality (1–100), like a screenshot sent through a chat app. */
export function jpegRoundTrip(img: RgbaImage, quality: number): RgbaImage {
  const encoded = jpeg.encode({ width: img.width, height: img.height, data: Buffer.from(img.data) }, quality);
  const decoded = jpeg.decode(encoded.data, { useTArray: true });
  return { width: decoded.width, height: decoded.height, data: decoded.data };
}
