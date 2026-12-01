// Browser side of scripts/docs-images.mjs. Loaded by docs-render.html, which Vite serves; headless Chrome
// calls `window.renderScene(scene)` and gets a PNG data URL back. Boards are drawn by the app's own
// renderer (src/render/boardCanvas.ts), so the docs show exactly what the app shows.

import { boardFromFixture } from "../src/core/board.ts";
import { drawBoard } from "../src/render/boardCanvas.ts";
import { BOARD_COLORS, drawSprite } from "../src/render/sprites.ts";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INK = "#1f2a1e";
const MUTED = "#5b6553";
const WOOD = "#6e4a28";
const FRAME = 8;

const images = new Map();
function loadImage(url) {
  if (!images.has(url))
    images.set(
      url,
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`could not load ${url}`));
        img.src = url;
      }),
    );
  return images.get(url);
}

const pt = ([x, y]) => ({ x, y });

/** A board panel: the app's board canvas in its wooden frame, plus optional shading and marks. */
function boardPanel(spec) {
  const board = boardFromFixture(spec.fixture);
  const cell = spec.cell;
  const canvas = document.createElement("canvas");
  drawBoard(canvas, {
    board,
    cell,
    solution:
      spec.walls || spec.pen ? { walls: (spec.walls ?? []).map(pt), pen: new Set(spec.pen ?? []) } : null,
    highlight: (spec.highlight ?? []).map(pt),
    uncertain: (spec.uncertain ?? []).map(pt),
  });
  const w = board.width * cell;
  const h = board.height * cell;
  return {
    width: w + 2 * FRAME,
    height: h + 2 * FRAME,
    draw(ctx, x, y) {
      ctx.fillStyle = WOOD;
      roundRect(ctx, x, y, w + 2 * FRAME, h + 2 * FRAME, 12);
      ctx.fill();
      ctx.drawImage(canvas, x + FRAME, y + FRAME, w, h);
      const ox = x + FRAME;
      const oy = y + FRAME;
      // Dim tiles that are out of play (e.g. unreachable from the horse).
      ctx.fillStyle = "rgba(31,42,30,0.55)";
      for (const i of spec.shade ?? []) {
        ctx.fillRect(ox + (i % board.width) * cell, oy + Math.floor(i / board.width) * cell, cell, cell);
      }
      // Cross out tiles (e.g. tiles a wrong model counts but the horse can't reach).
      ctx.strokeStyle = BOARD_COLORS.problem;
      ctx.lineWidth = Math.max(2, cell / 10);
      ctx.lineCap = "round";
      for (const i of spec.cross ?? []) {
        const px = ox + (i % board.width) * cell;
        const py = oy + Math.floor(i / board.width) * cell;
        const m = cell * 0.22;
        ctx.beginPath();
        ctx.moveTo(px + m, py + m);
        ctx.lineTo(px + cell - m, py + cell - m);
        ctx.moveTo(px + cell - m, py + m);
        ctx.lineTo(px + m, py + cell - m);
        ctx.stroke();
      }
    },
  };
}

/** A crop of an image (e.g. a real screenshot), scaled to `width`. */
async function imagePanel(spec) {
  const img = await loadImage(spec.url);
  const crop = spec.crop ?? { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  const width = spec.width;
  const height = Math.round((crop.h / crop.w) * width);
  return {
    width,
    height,
    draw(ctx, x, y) {
      ctx.save();
      ctx.imageSmoothingEnabled = !spec.pixelated;
      ctx.imageSmoothingQuality = "high";
      if (spec.radius) {
        roundRect(ctx, x, y, width, height, spec.radius);
        ctx.clip();
      }
      ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, x, y, width, height);
      ctx.restore();
      if (spec.border) {
        ctx.strokeStyle = spec.border;
        ctx.lineWidth = 1;
        roundRect(ctx, x + 0.5, y + 0.5, width - 1, height - 1, spec.radius ?? 0);
        ctx.stroke();
      }
    },
  };
}

/** A single sprite on a grass tile (used for the favicon). */
function spritePanel(spec) {
  return {
    width: spec.size,
    height: spec.size,
    draw(ctx, x, y) {
      ctx.fillStyle = BOARD_COLORS.grassLight;
      roundRect(ctx, x, y, spec.size, spec.size, spec.size * (spec.radius ?? 0.18));
      ctx.fill();
      ctx.imageSmoothingEnabled = false;
      drawSprite(ctx, spec.sprite, x, y, spec.size);
    },
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Lays panels out in a row (with optional arrows between them and captions under them) and returns a PNG
 * data URL at the page's device pixel ratio. `scene.size` forces an exact output size in CSS px.
 */
window.renderScene = async (scene) => {
  const panels = await Promise.all(
    scene.panels.map((p) =>
      p.type === "board" ? boardPanel(p) : p.type === "sprite" ? spritePanel(p) : imagePanel(p),
    ),
  );
  const pad = scene.padding ?? 24;
  const gap = scene.gap ?? (scene.arrows ? 64 : 28);
  const captionSize = scene.captionSize ?? 15;
  const lineH = Math.round(captionSize * 1.4);
  const titleSize = scene.titleSize ?? 20;

  const measure = document.createElement("canvas").getContext("2d");
  measure.font = `${captionSize}px ${FONT}`;
  // Captions may use the gap on either side, but never run into the next caption.
  const captionWidth = (k) => scene.captionWidth ?? Math.max(panels[k].width, 160);
  const captionLines = scene.panels.map((p, k) =>
    p.caption ? wrapText(measure, p.caption, captionWidth(k)) : [],
  );
  const captionH = Math.max(0, ...captionLines.map((l) => (l.length ? 10 + l.length * lineH : 0)));
  const rowH = Math.max(...panels.map((p) => p.height));
  const titleH = scene.title ? titleSize + 16 : 0;
  const contentW = panels.reduce((a, p) => a + p.width, 0) + gap * (panels.length - 1);
  const width = scene.size?.width ?? contentW + 2 * pad;
  const height = scene.size?.height ?? titleH + rowH + captionH + 2 * pad;

  const dpr = window.devicePixelRatio || 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  if (scene.background !== null) {
    ctx.fillStyle = scene.background ?? "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }

  if (scene.title) {
    ctx.fillStyle = INK;
    ctx.font = `600 ${titleSize}px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(scene.title, pad, pad);
  }

  let x = scene.size ? (width - contentW) / 2 : pad;
  const y = pad + titleH;
  panels.forEach((p, k) => {
    const py = scene.size ? (height - rowH) / 2 + (rowH - p.height) / 2 : y + (rowH - p.height) / 2;
    p.draw(ctx, x, py);
    if (captionLines[k].length) {
      ctx.fillStyle = k === 0 || !scene.mutedCaptions ? INK : MUTED;
      ctx.font = `${captionSize}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      captionLines[k].forEach((line, j) => ctx.fillText(line, x + p.width / 2, y + rowH + 10 + j * lineH));
    }
    if (scene.arrows && k < panels.length - 1) {
      const ax = x + p.width + gap / 2;
      const ay = y + rowH / 2;
      ctx.strokeStyle = MUTED;
      ctx.fillStyle = MUTED;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax - 18, ay);
      ctx.lineTo(ax + 10, ay);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax + 18, ay);
      ctx.lineTo(ax + 6, ay - 9);
      ctx.lineTo(ax + 6, ay + 9);
      ctx.closePath();
      ctx.fill();
    }
    x += p.width + gap;
  });

  return canvas.toDataURL("image/png");
};

window.rendererReady = true;
