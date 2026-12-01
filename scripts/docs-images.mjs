#!/usr/bin/env node
// Generates every image and number in the docs: `npm run docs:images`.
//
//   docs/data/numbers.json        every number the docs quote (test counts come from `npm test`)
//   docs/solver/images/           boards drawn by the app's renderer, and SVG charts
//   docs/recognizer/images/       the same, from real screenshots
//   docs/images/                  screenshots of the built app (README)
//   public/                       link-preview image and favicons (deployed with the site)
//
// How it works:
//   - The repo's TypeScript runs in Node through Vite's own `ssrLoadModule` (no tsx or ts-node).
//   - Boards are drawn in headless Chrome by src/render/boardCanvas.ts, via scripts/docs-render.html, which
//     the same Vite server serves. Chrome is driven over the DevTools protocol with Node's built-in WebSocket.
//   - App screenshots come from the production build, served with `vite preview`.
//   - Fixed viewport and device pixel ratio, so board images, charts and numbers.json are byte-for-byte
//     reproducible. App screenshots are not quite: web-font antialiasing varies by about 0.1% of pixels
//     between runs, and the solved screen prints the solve time ("Solved in 1.2 s").
//
// Requires Node 22+ and Google Chrome. Set CHROME_PATH if Chrome isn't at the default macOS location.
// Runs locally only; it is not part of CI or `npm run check`.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import * as prettier from "prettier";
import { build, createServer, preview } from "vite";

const ROOT = path.resolve(import.meta.dirname, "..");
const CHROME_PATH = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
/** Device pixel ratio for every render: crisp on high-density screens, and fixed for reproducibility. */
const DPR = 2;
/** Browser window for app screenshots, in CSS pixels. */
const APP_VIEWPORT = { width: 1440, height: 900 };

const OUT = {
  data: path.join(ROOT, "docs/data"),
  solver: path.join(ROOT, "docs/solver/images"),
  recognizer: path.join(ROOT, "docs/recognizer/images"),
  app: path.join(ROOT, "docs/images"),
  public: path.join(ROOT, "public"),
};

const log = (msg) => console.log(`docs:images  ${msg}`);
const rel = (p) => path.relative(ROOT, p);

// ---------------------------------------------------------------------------------------------------------
// Vite: run the repo's TypeScript in Node, and serve the render page to Chrome.

const vite = await createServer({
  root: ROOT,
  logLevel: "error",
  server: { host: "127.0.0.1", port: 5199, strictPort: false },
  appType: "mpa",
});
await vite.listen();
const devUrl = vite.resolvedUrls.local[0];
const load = (p) => vite.ssrLoadModule(p);

const boardMod = await load("/src/core/board.ts");
const evaluateMod = await load("/src/core/evaluate.ts");
const portalsMod = await load("/src/core/portals.ts");
const scoringMod = await load("/src/core/scoring.ts");
const modelMod = await load("/src/solver/model.ts");
const pipelineMod = await load("/src/solver/pipeline.ts");
const runMod = await load("/src/solver/runHighs.ts");
const recognizeMod = await load("/src/recognize/index.ts");
const gridMod = await load("/src/recognize/grid.ts");
const spritesMod = await load("/src/render/sprites.ts");
const solveHelper = await load("/tests/helpers/solve.ts");
const bruteHelper = await load("/tests/helpers/bruteForce.ts");
const randomHelper = await load("/tests/helpers/randomBoard.ts");
const imageHelper = await load("/tests/helpers/image.ts");
const highs = await (await import("highs")).default();

const { boardFromFixture, boardToFixture, buildNeighbors, canWall, horseIndex, isPassable } = boardMod;
const { evaluate } = evaluateMod;
const { buildPenModel, decodeWalls } = modelMod;
const { pruneWalls } = pipelineMod;
const { runPenModel } = runMod;
const { recognize } = recognizeMod;
const { solveBoard } = solveHelper;

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/maps/manifest.json"), "utf8"));
const expectedFixture = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, "tests/fixtures/maps/expected", file.replace(".png", ".json")), "utf8"),
  );
const loadPng = (file) => imageHelper.loadFixtureImage(file);
const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

// ---------------------------------------------------------------------------------------------------------
// Helpers on boards and models.

/** Tiles the horse can reach when no walls are placed (the only tiles the model considers). */
function reachableFromHorse(board) {
  const nb = buildNeighbors(board);
  const start = horseIndex(board);
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    for (const j of nb[queue.pop()]) {
      if (seen.has(j)) continue;
      seen.add(j);
      queue.push(j);
    }
  }
  return seen;
}

/** Number of ways to place at most k walls on n tiles: Σ_{j≤k} C(n, j), exactly. */
function placements(n, k) {
  let total = 0n;
  let c = 1n;
  for (let j = 0; j <= Math.min(k, n); j++) {
    if (j > 0) c = (c * BigInt(n - j + 1)) / BigInt(j);
    total += c;
  }
  return total;
}
const log10Big = (b) => {
  const s = b.toString();
  return s.length - 1 + Math.log10(Number(s.slice(0, 15)) / 10 ** (Math.min(15, s.length) - 1));
};

/** Counts a model's variables and constraints by kind. */
function modelStats(model) {
  const wallSet = new Set(model.wallCols.map((w) => w.col));
  const continuous = model.integrality.map((x) => x === 0);
  const penVars = model.integrality.filter((x, c) => x === 1 && !wallSet.has(c)).length;
  const rows = { exclusion: 0, closure: 0, budget: 0, flowCapacity: 0, flowBalance: 0 };
  const { starts, indices } = model.matrix;
  for (let r = 0; r < model.numRows; r++) {
    const cols = indices.slice(starts[r], starts[r + 1]);
    if (cols.some((c) => continuous[c])) {
      if (model.rowLower[r] === 0 && model.rowUpper[r] === 0) rows.flowBalance++;
      else rows.flowCapacity++;
    } else if (cols.length === model.wallCols.length && cols.every((c) => wallSet.has(c)) && cols.length > 2)
      rows.budget++;
    else if (model.rowUpper[r] === 1) rows.exclusion++;
    else rows.closure++;
  }
  return {
    variables: model.numCols,
    constraints: model.numRows,
    penVars,
    wallVars: wallSet.size,
    flowVars: continuous.filter(Boolean).length,
    rows,
  };
}

/** The same model without the flow (connectivity) part: what you get if you leave it out. */
function withoutFlow(m) {
  const keep = m.integrality.map((x) => x === 1);
  const newIndex = [];
  let n = 0;
  for (let c = 0; c < m.numCols; c++) newIndex.push(keep[c] ? n++ : -1);
  const rows = [];
  for (let r = 0; r < m.numRows; r++) {
    const terms = [];
    let flow = false;
    for (let k = m.matrix.starts[r]; k < m.matrix.starts[r + 1]; k++) {
      const c = m.matrix.indices[k];
      if (!keep[c]) flow = true;
      else terms.push([newIndex[c], m.matrix.values[k]]);
    }
    if (!flow) rows.push({ lower: m.rowLower[r], upper: m.rowUpper[r], terms });
  }
  const starts = [0];
  const indices = [];
  const values = [];
  for (const row of rows) {
    for (const [c, a] of row.terms) {
      indices.push(c);
      values.push(a);
    }
    starts.push(indices.length);
  }
  const pick = (a) => a.filter((_, c) => keep[c]);
  return {
    ...m,
    numCols: n,
    numRows: rows.length,
    colCost: pick(m.colCost),
    colLower: pick(m.colLower),
    colUpper: pick(m.colUpper),
    integrality: pick(m.integrality),
    rowLower: rows.map((r) => r.lower),
    rowUpper: rows.map((r) => r.upper),
    matrix: { format: "csr", numRows: rows.length, numCols: n, starts, indices, values },
    wallCols: m.wallCols.map((w) => ({ ...w, col: newIndex[w.col] })),
    penCols: m.penCols?.map((p) => ({ ...p, col: newIndex[p.col] })),
  };
}

/** Pen columns: every integer column that isn't a wall, in order, with its tile (mirrors buildPenModel). */
function penColumns(board, model) {
  // Same breadth-first order as buildPenModel, so the columns line up.
  const nb = buildNeighbors(board);
  const h = horseIndex(board);
  const reach = [h];
  const seen = new Set(reach);
  for (let q = 0; q < reach.length; q++) {
    for (const j of nb[reach[q]]) {
      if (seen.has(j)) continue;
      seen.add(j);
      reach.push(j);
    }
  }
  const cols = [];
  let col = 0;
  for (const v of reach) {
    if (!boardMod.isEdge(board, v)) cols.push({ col: col++, tile: v });
    if (canWall(board, v)) col++;
  }
  // Sanity checks against the model: no pen column is a wall column, and the horse's column is fixed to 1.
  const wallTiles = new Set(model.wallCols.map((w) => w.col));
  const horseCol = cols.find((p) => p.tile === h)?.col;
  if (cols.some((p) => wallTiles.has(p.col)) || model.colLower[horseCol] !== 1)
    throw new Error("pen column mapping is out of sync with buildPenModel");
  return cols;
}

/** Solves a model directly and reports the claimed objective score and the tiles marked "in the pen". */
function solveRaw(board, model) {
  const out = runPenModel(highs, model, 60);
  if (!out.colValue) throw new Error(`no solution: ${out.status}`);
  const claimed = Math.round(out.colValue.reduce((a, v, c) => a + v * model.colCost[c], 0));
  const pen = model.penCols.filter((p) => out.colValue[p.col] > 0.5).map((p) => p.tile);
  return { out, claimed, pen, walls: decodeWalls(board, model, out.colValue) };
}

const buildModel = (board, k) => {
  const built = buildPenModel(board, k);
  if (built.kind !== "model") throw new Error(built.reason);
  return { ...built.model, penCols: penColumns(board, built.model) };
};

const xy = (p) => [p.x, p.y];
const tileXY = (board, i) => [i % board.width, Math.floor(i / board.width)];

// ---------------------------------------------------------------------------------------------------------
// Numbers.

log("measuring the 12 real puzzles…");
const puzzles = [];
const recognitions = new Map();
for (const m of manifest.maps) {
  const img = loadPng(`maps/${m.file}`);
  const r = recognize(img);
  recognitions.set(m.file, { img, r });
  const board = r.board;
  const sameAsExpected =
    JSON.stringify(boardToFixture(board)) ===
    JSON.stringify({ rows: expectedFixture(m.file).rows, portals: expectedFixture(m.file).portals });
  const reach = reachableFromHorse(board);
  const passable = board.tiles.filter(isPassable).length;
  const wallable = [...reach].filter((i) => canWall(board, i)).length;
  const count = placements(wallable, m.walls);
  const model = buildModel(board, m.walls);
  const solved = await solveBoard(board, m.walls, 60);
  const shortcut = solveRaw(board, withoutFlow(model));
  const shortcutReal = evaluate(board, shortcut.walls);
  puzzles.push({
    file: m.file,
    puzzle: m.puzzle + ("title" in m ? ` (${m.title})` : ""),
    width: board.width,
    height: board.height,
    screenshot: { width: img.width, height: img.height },
    wallLimit: m.walls,
    officialOptimum: m.optimalScore,
    readsAsExpected: sameAsExpected,
    flaggedTiles: r.uncertain.length,
    tileSizePx: round(r.grid.cell, 1),
    passableTiles: passable,
    reachableTiles: reach.size,
    wallableTiles: wallable,
    wallPlacements: count.toString(),
    wallPlacementsLog10: round(log10Big(count), 1),
    bruteForceYearsAtOneBillionPerSecond: round(Number(count) / 1e9 / (365.25 * 24 * 3600), 1),
    model: modelStats(model),
    solverScore: solved.evaluation.breakdown.score,
    wallsUsed: solved.walls.length,
    provenOptimal: solved.optimal,
    matchesOfficial: solved.optimal && solved.evaluation.breakdown.score === m.optimalScore,
    withoutFlowClaims: shortcut.claimed,
    withoutFlowRealScore: shortcutReal.escapes ? null : shortcutReal.breakdown.score,
  });
}

log("cross-checking 200 random boards against brute force…");
const bf = { boards: randomHelper.RANDOM_BOARD_COUNT, invalid: 0, solved: 0, impossible: 0, agree: 0 };
let bfPortals = 0;
for (let seed = 1; seed <= randomHelper.RANDOM_BOARD_COUNT; seed++) {
  const board = randomHelper.randomBoard(seed);
  const k = randomHelper.maxWallsFor(seed);
  const out = await solveBoard(board, k);
  if (out.kind === "invalid") {
    bf.invalid++;
    continue;
  }
  if (board.tiles.some((t) => t.kind === "portal")) bfPortals++;
  const brute = bruteHelper.bruteForceBest(board, k);
  if (out.kind === "solved") bf.solved++;
  if (out.kind === "impossible") bf.impossible++;
  if (
    (brute === null && out.kind === "impossible") ||
    (brute !== null && out.kind === "solved" && out.optimal && out.evaluation.breakdown.score === brute.score)
  )
    bf.agree++;
}
bf.compared = bf.boards - bf.invalid;
bf.withPortals = bfPortals;

log("sealed-pocket examples…");
const TINY = {
  rows: ["~~~~~~~", "~.~~~A~", "~H.a.A~", "~~~~~~~", "~..a..~", "~.....~", "~.~.~.~"],
  portals: { a: "light-blue" },
};
const TINY_WALLS = 2;
const tinyBoard = boardFromFixture(TINY);
const tinyModel = buildModel(tinyBoard, TINY_WALLS);
const tinyShortcut = solveRaw(tinyBoard, withoutFlow(tinyModel));
const tinyShortcutEval = evaluate(tinyBoard, tinyShortcut.walls);
const tinyReal = await solveBoard(tinyBoard, TINY_WALLS);
const tinyUnreached = tinyShortcut.pen.filter((i) => !tinyShortcutEval.reachable.has(i));

const gridlockFile = "community-pick-gridlock.png";
const gridlockBoard = recognitions.get(gridlockFile).r.board;
const gridlockK = manifest.maps.find((m) => m.file === gridlockFile).walls;
const gridlockModel = buildModel(gridlockBoard, gridlockK);
const gridlockShortcut = solveRaw(gridlockBoard, withoutFlow(gridlockModel));
const gridlockShortcutEval = evaluate(gridlockBoard, gridlockShortcut.walls);
const gridlockUnreached = gridlockShortcut.pen.filter((i) => !gridlockShortcutEval.reachable.has(i));
const gridlockReal = await solveBoard(gridlockBoard, gridlockK, 60);

log("worked example (Day 330)…");
const WORKED_FILE = "day-330.png";
const worked = manifest.maps.find((m) => m.file === WORKED_FILE);
const workedBoard = recognitions.get(WORKED_FILE).r.board;
const workedReach = reachableFromHorse(workedBoard);
const workedModel = buildModel(workedBoard, worked.walls);
const workedRaw = runPenModel(highs, workedModel, 60);
const workedRawWalls = decodeWalls(workedBoard, workedModel, workedRaw.colValue);
const workedWalls = pruneWalls(workedBoard, workedRawWalls);
const workedEval = evaluate(workedBoard, workedWalls);
const workedUnreachable = workedBoard.tiles
  .map((t, i) => i)
  .filter((i) => isPassable(workedBoard.tiles[i]) && !workedReach.has(i));
const workedWallable = [...workedReach].filter((i) => canWall(workedBoard, i)).length;

log("recognizer measurements…");
// Grid candidates, exactly as findGrid scores them (it doesn't return them, so this mirrors its loop and
// then checks that the pick matches findGrid's own answer).
function gridCandidates(img) {
  const px = gridMod.lineProfile(img, "x");
  const py = gridMod.lineProfile(img, "y");
  const baseline = (p) => p.reduce((a, b) => a + b, 0) / p.length || 1;
  const bx = baseline(px);
  const by = baseline(py);
  const candidates = [];
  for (let cols = 5; cols <= boardMod.MAX_BOARD_SIZE; cols++) {
    const fx = gridMod.fitAxis(px, img.width, cols);
    const rows = Math.round(img.height / fx.period);
    if (rows < 5 || rows > boardMod.MAX_BOARD_SIZE) continue;
    const fy = gridMod.fitAxis(py, img.height, rows);
    if (Math.abs(fy.period - fx.period) / fx.period > 0.03) continue;
    candidates.push({
      cols,
      rows,
      period: fx.period,
      x0: fx.start,
      score: (fx.score / bx + fy.score / by) / 2,
    });
  }
  const scores = candidates.map((c) => c.score).sort((a, b) => a - b);
  const noise = scores[Math.floor(scores.length / 2)];
  const top = scores[scores.length - 1];
  const threshold = Math.max(2.5 * noise, 0.25 * top);
  const chosen = candidates.filter((c) => c.score >= threshold).sort((a, b) => b.cols - a.cols)[0];
  const official = gridMod.findGrid(img);
  if (chosen.cols !== official.cols || chosen.rows !== official.rows)
    throw new Error("gridCandidates is out of sync with findGrid");
  const best = candidates.reduce((a, c) => (c.score > a.score ? c : a));
  // Grids coarser than the true one can land on real lines and score high; that's why the finest standout
  // wins. Grids finer than the true one put lines inside tiles and should stay near the noise level.
  const finer = candidates.filter((c) => c.cols > chosen.cols);
  return {
    candidates,
    noise,
    threshold,
    chosen,
    best,
    profileX: px,
    maxFinerOverNoise: finer.length ? Math.max(...finer.map((c) => c.score / noise)) : null,
    coarserStandouts: candidates.filter((c) => c.cols < chosen.cols && c.score >= threshold).length,
    finerOverThreshold: finer.length ? Math.max(...finer.map((c) => c.score)) / threshold : null,
  };
}

const gridCases = [];
let gridChartCase = null;
for (const m of manifest.maps) {
  const img = recognitions.get(m.file).img;
  for (const scale of [1, 0.75, 0.5]) {
    const g = gridCandidates(scale === 1 ? img : imageHelper.scaleImage(img, scale));
    const entry = {
      file: m.file,
      scale,
      cols: g.chosen.cols,
      rows: g.chosen.rows,
      chosenOverNoise: round(g.chosen.score / g.noise, 1),
      topScorerCols: g.best.cols,
      maxFinerOverNoise: g.maxFinerOverNoise === null ? null : round(g.maxFinerOverNoise, 2),
      coarserStandouts: g.coarserStandouts,
      finerOverThreshold: g.finerOverThreshold === null ? null : round(g.finerOverThreshold, 2),
    };
    gridCases.push(entry);
    if (!gridChartCase && g.best.cols !== g.chosen.cols) gridChartCase = { ...entry, g };
  }
}
const LINE_FILE = "day-317.png";
const lineCase = gridCandidates(recognitions.get(LINE_FILE).img);
if (!gridChartCase) gridChartCase = { file: LINE_FILE, scale: 1, g: lineCase };

// Tile features per kind across all 12 puzzles.
const KINDS = ["grass", "water", "horse", "cherry", "apple", "bee", "portal", "cursor"];
const featureSamples = Object.fromEntries(KINDS.map((k) => [k, []]));
const examples = {};
let minConfidence = { value: Infinity };
const portalHues = [];
for (const m of manifest.maps) {
  const { r } = recognitions.get(m.file);
  const h = horseIndex(r.board);
  r.readings.forEach((reading, i) => {
    let kind = i === h ? "horse" : reading.kind;
    if (kind === "grass" && reading.features.cursorGrey > 0.35) kind = "cursor";
    featureSamples[kind].push(reading.features);
    if (!examples[kind] && m.file === LINE_FILE) examples[kind] = { file: m.file, i, grid: r.grid, reading };
    if (i !== h && reading.confidence < minConfidence.value)
      minConfidence = { value: reading.confidence, puzzle: m.puzzle, kind };
    if (reading.kind === "portal")
      portalHues.push({ source: m.file, hue: reading.hue, color: r.board.tiles[i].portal });
  });
}
const ref = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/portal-colors.json"), "utf8"));
const refRead = recognize(loadPng(ref.file));
refRead.readings.forEach((reading, i) => {
  if (reading.kind === "portal")
    portalHues.push({ source: ref.file, hue: reading.hue, color: refRead.board.tiles[i].portal });
});
for (const p of portalHues) p.offBy = portalsMod.hueDistance(p.hue, portalsMod.portalColor(p.color).hue);

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
const FEATURES = [
  "water",
  "white",
  "black",
  "darkRed",
  "yellow",
  "wing",
  "cursorGrey",
  "vivid",
  "vividAspect",
  "vividHeight",
];
const tileFeatures = Object.fromEntries(
  KINDS.map((k) => [
    k,
    {
      tiles: featureSamples[k].length,
      median: Object.fromEntries(
        FEATURES.map((f) => [f, round(median(featureSamples[k].map((s) => s[f])), 2)]),
      ),
    },
  ]),
);
const paletteGaps = portalsMod.PORTAL_COLORS.map((c, k, all) => {
  const next = all[(k + 1) % all.length];
  return { from: c.id, to: next.id, degrees: portalsMod.hueDistance(c.hue, next.hue) };
});

const wallPenalty = (k) => 1 / (2 * (k + 1));
const numbers = {
  $comment:
    "Generated by `npm run docs:images` (scripts/docs-images.mjs). Every number the docs quote comes from here, except test counts, which come from `npm test`.",
  scoring: {
    tilePoints: scoringMod.TILE_POINTS,
    itemBonus: scoringMod.ITEM_BONUS,
  },
  puzzles,
  summary: {
    puzzles: puzzles.length,
    allReadAsExpected: puzzles.every((p) => p.readsAsExpected && p.flaggedTiles === 0),
    allMatchOfficial: puzzles.every((p) => p.matchesOfficial),
    largestBoard: puzzles.reduce((a, p) => (p.width * p.height > a.width * a.height ? p : a)).puzzle,
    largestModel: puzzles.reduce((a, p) => (p.model.variables > a.model.variables ? p : a)).puzzle,
    withoutFlowWrongOn: puzzles.filter((p) => p.withoutFlowClaims !== p.officialOptimum).map((p) => p.puzzle),
  },
  bruteForce: bf,
  sealedPocket: {
    tiny: {
      board: TINY,
      wallLimit: TINY_WALLS,
      withoutFlow: {
        claimedScore: tinyShortcut.claimed,
        walls: tinyShortcut.walls.map(xy),
        realScore: tinyShortcutEval.escapes ? null : tinyShortcutEval.breakdown.score,
        unreachableTilesCounted: tinyUnreached.length,
      },
      withFlow: { score: tinyReal.evaluation.breakdown.score, walls: tinyReal.walls.map(xy) },
    },
    gridlock: {
      puzzle: "Community pick (Gridlock)",
      wallLimit: gridlockK,
      withoutFlowClaims: gridlockShortcut.claimed,
      realScoreOfThoseWalls: gridlockShortcutEval.breakdown.score,
      unreachableTilesCounted: gridlockUnreached.map((i) => tileXY(gridlockBoard, i)),
      unreachableKinds: gridlockUnreached.map((i) => gridlockBoard.tiles[i].kind),
      withFlowScore: gridlockReal.evaluation.breakdown.score,
    },
  },
  wallPenalty: {
    formula: "1 / (2 (k + 1))",
    examples: [6, 13, 19].map((k) => ({
      walls: k,
      perWall: round(wallPenalty(k), 4),
      atMost: round(k * wallPenalty(k), 4),
    })),
    stopGap: 0.49,
  },
  workedExample: {
    puzzle: worked.puzzle,
    board: expectedFixture(WORKED_FILE).rows,
    wallLimit: worked.walls,
    officialOptimum: worked.optimalScore,
    tiles: workedBoard.width * workedBoard.height,
    passableTiles: workedBoard.tiles.filter(isPassable).length,
    reachableTiles: workedReach.size,
    unreachableTiles: workedUnreachable.map((i) => tileXY(workedBoard, i)),
    wallableTiles: workedWallable,
    wallPlacements: placements(workedWallable, worked.walls).toString(),
    model: modelStats(workedModel),
    status: workedRaw.status,
    wallsFromSolver: workedRawWalls.map(xy),
    wallsAfterPruning: workedWalls.map(xy),
    escapes: workedEval.escapes,
    breakdown: workedEval.breakdown,
  },
  recognizer: {
    lineProfileExample: {
      file: LINE_FILE,
      screenshot: {
        width: recognitions.get(LINE_FILE).img.width,
        height: recognitions.get(LINE_FILE).img.height,
      },
      cols: lineCase.chosen.cols,
      rows: lineCase.chosen.rows,
      tileSizePx: round(lineCase.chosen.period, 1),
      candidatesScored: lineCase.candidates.length,
      noise: round(lineCase.noise, 3),
      chosenOverNoise: round(lineCase.chosen.score / lineCase.noise, 1),
    },
    gridChart: {
      file: gridChartCase.file,
      scale: gridChartCase.scale,
      chosenCols: gridChartCase.g.chosen.cols,
      topScorerCols: gridChartCase.g.best.cols,
      chosenOverNoise: round(gridChartCase.g.chosen.score / gridChartCase.g.noise, 1),
      topOverNoise: round(gridChartCase.g.best.score / gridChartCase.g.noise, 1),
      thresholdOverNoise: round(gridChartCase.g.threshold / gridChartCase.g.noise, 2),
    },
    gridCases: {
      cases: gridCases.length,
      coarserGridScoredHighest: gridCases.filter((c) => c.topScorerCols !== c.cols).length,
      withCoarserStandouts: gridCases.filter((c) => c.coarserStandouts > 0).length,
      maxFinerOverNoise: Math.max(...gridCases.map((c) => c.maxFinerOverNoise ?? 0)),
      closestFinerToThreshold: Math.max(...gridCases.map((c) => c.finerOverThreshold ?? 0)),
      thresholdRule: "max(2.5 × noise, 0.25 × top score)",
      minChosenOverNoise: Math.min(...gridCases.map((c) => c.chosenOverNoise)),
    },
    tileFeatures,
    lowestConfidenceInRealPuzzles: { ...minConfidence, value: round(minConfidence.value, 2) },
    flagBelow: 0.25,
    portals: {
      measured: portalHues.length,
      maxOffByDegrees: round(Math.max(...portalHues.map((p) => p.offBy)), 1),
      flagBeyondDegrees: 10,
      closestPaletteGap: paletteGaps.reduce((a, g) => (g.degrees < a.degrees ? g : a)),
      palette: portalsMod.PORTAL_COLORS.map(({ id, hue, hex }) => ({ id, hue, hex })),
    },
  },
};

// ---------------------------------------------------------------------------------------------------------
// Chrome over the DevTools protocol (Node 22's built-in WebSocket; no Puppeteer).

async function launchChrome() {
  if (!fs.existsSync(CHROME_PATH))
    throw new Error(`Chrome not found at ${CHROME_PATH}. Set CHROME_PATH to your Chrome binary.`);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "pp-docs-chrome-"));
  const proc = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      "--force-color-profile=srgb",
      "--font-render-hinting=none",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    proc.stderr.on("data", (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) resolve(m[1]);
    });
    proc.on("exit", (code) => reject(new Error(`Chrome exited (${code}): ${buf}`)));
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data ?? ""}`));
      else resolve(msg.result);
    } else if (msg.method) for (const l of listeners) l(msg);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  await page("Page.enable");
  await page("Runtime.enable");

  const evaluateJs = async (expression) => {
    const r = await page("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails)
      throw new Error(`page error: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  };
  const waitFor = async (expression, timeoutMs = 60_000) => {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      if (await evaluateJs(`Boolean(${expression})`)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`timed out waiting for ${expression}`);
  };
  const navigate = async (url) => {
    const loaded = new Promise((resolve) => {
      const l = (msg) => {
        if (msg.sessionId === sessionId && msg.method === "Page.loadEventFired") {
          listeners.delete(l);
          resolve();
        }
      };
      listeners.add(l);
    });
    await page("Page.navigate", { url });
    await loaded;
  };
  const viewport = (width, height) =>
    page("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: DPR, mobile: false });

  return {
    page,
    evaluate: evaluateJs,
    waitFor,
    navigate,
    viewport,
    async close() {
      try {
        await send("Browser.close");
      } catch {
        /* already gone */
      }
      ws.close();
      fs.rmSync(profile, { recursive: true, force: true });
    },
  };
}

const writePngDataUrl = (file, dataUrl) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(dataUrl.split(",")[1], "base64"));
  log(`wrote ${rel(file)}`);
};
const writeText = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  log(`wrote ${rel(file)}`);
};

// ---------------------------------------------------------------------------------------------------------
// SVG charts: solid light background, system fonts, no scripts.

const SVG_FONT = "system-ui, -apple-system, &quot;Segoe UI&quot;, Roboto, sans-serif";
const C = {
  surface: "#ffffff",
  ink: "#191919",
  muted: "#666666",
  grid: "#e6e6e6",
  axis: "#bdbdbd",
  series: "#257de0",
  emphasis: "#f47230",
  dim: "#c9c9c9",
};
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function svgDoc(width, height, title, desc, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="t d" font-family="${SVG_FONT}">
<title id="t">${esc(title)}</title>
<desc id="d">${esc(desc)}</desc>
<rect width="${width}" height="${height}" fill="${C.surface}"/>
${body}
</svg>
`;
}
const text = (x, y, s, { size = 13, fill = C.ink, anchor = "start", weight = 400 } = {}) =>
  `<text x="${round(x, 1)}" y="${round(y, 1)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${esc(s)}</text>`;
const fmt = (n) => String(round(n, 1));
/** 1, 2 or 5 × a power of ten: a round tick step near `raw`. */
const niceStep = (raw) => {
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((f) => f * p).find((s) => s >= raw);
};
/** "10" with a superscript exponent, as SVG text content. */
const pow10 = (e) => `10<tspan dy="-6" font-size="0.75em">${e}</tspan><tspan dy="6"></tspan>`;
const rawText = (x, y, content, { size = 13, fill = C.ink, anchor = "start" } = {}) =>
  `<text x="${round(x, 1)}" y="${round(y, 1)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${content}</text>`;

/** Line-strength profile across the columns of a real screenshot, with the fitted grid lines marked. */
function lineProfileSvg(c, file) {
  const W = 920;
  const H = 340;
  const m = { l: 64, r: 24, t: 56, b: 70 };
  const p = c.profileX;
  const step = niceStep(Math.max(...p) / 4);
  const maxV = Math.ceil((Math.max(...p) * 1.02) / step) * step;
  const X = (i) => m.l + (i / (p.length - 1)) * (W - m.l - m.r);
  const Y = (v) => H - m.b - (v / maxV) * (H - m.t - m.b);
  let d = "";
  for (let i = 0; i < p.length; i++) d += `${i ? "L" : "M"}${round(X(i), 1)},${round(Y(p[i]), 1)}`;
  const lines = [];
  for (let k = 0; k <= c.chosen.cols; k++) lines.push(c.chosen.x0 + k * c.chosen.period);
  const ticks = Array.from({ length: Math.round(maxV / step) + 1 }, (_, k) => k * step);
  const body = [
    text(m.l, 24, `How line-like each pixel column is: ${file}`, { size: 16, weight: 600 }),
    text(
      m.l,
      44,
      `Peaks are the game's thin grid lines. Orange marks: the ${c.chosen.cols} × ${c.chosen.rows} grid the reader fitted.`,
      {
        size: 13,
        fill: C.muted,
      },
    ),
    ...ticks.map(
      (v) =>
        `<line x1="${m.l}" x2="${W - m.r}" y1="${round(Y(v), 1)}" y2="${round(Y(v), 1)}" stroke="${C.grid}" stroke-width="1"/>` +
        text(m.l - 8, Y(v) + 4, fmt(v), { size: 11, fill: C.muted, anchor: "end" }),
    ),
    `<path d="${d}" fill="none" stroke="${C.series}" stroke-width="1.5" stroke-linejoin="round"/>`,
    ...lines.map(
      (x) =>
        `<line x1="${round(X(x), 1)}" x2="${round(X(x), 1)}" y1="${H - m.b + 6}" y2="${H - m.b + 18}" stroke="${C.emphasis}" stroke-width="2" stroke-linecap="round"/>`,
    ),
    `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="${C.axis}" stroke-width="1"/>`,
    ...[0, 0.25, 0.5, 0.75, 1].map((f) =>
      text(X(f * (p.length - 1)), H - m.b + 36, `${Math.round(f * (p.length - 1))} px`, {
        size: 11,
        fill: C.muted,
        anchor: "middle",
      }),
    ),
    text((m.l + W - m.r) / 2, H - 12, "Pixel column in the screenshot", {
      size: 12,
      fill: C.muted,
      anchor: "middle",
    }),
    `<text transform="translate(16 ${(m.t + H - m.b) / 2}) rotate(-90)" font-size="12" fill="${C.muted}" text-anchor="middle">Line strength</text>`,
  ];
  return svgDoc(
    W,
    H,
    `Grid-line profile of ${file}`,
    `For each pixel column, how much brighter it is than the pixels 2 px to either side, averaged down the image. Regular peaks are the grid lines; the reader fitted a ${c.chosen.cols} by ${c.chosen.rows} grid.`,
    body.join("\n"),
  );
}

/** Score of every candidate grid size, with the noise level, the threshold and the pick. */
function gridCandidatesSvg(entry) {
  const c = entry.g;
  const W = 920;
  const H = 360;
  const m = { l: 64, r: 24, t: 70, b: 64 };
  const cands = c.candidates;
  const maxV = Math.max(...cands.map((x) => x.score / c.noise)) * 1.08;
  // Position by column count (some counts are skipped when their rows don't fit), one slot per count.
  const first = 5;
  const n = boardMod.MAX_BOARD_SIZE - first + 1;
  const slot = (W - m.l - m.r) / n;
  const bw = Math.max(3, slot - 3);
  const X = (k) => m.l + (cands[k].cols - first) * slot + (slot - bw) / 2;
  const Y = (v) => H - m.b - (v / maxV) * (H - m.t - m.b);
  const thr = c.threshold / c.noise;
  const scaleLabel = entry.scale === 1 ? "full size" : `${Math.round(entry.scale * 100)}% size`;
  const bars = cands.map((cand, k) => {
    const v = cand.score / c.noise;
    const isChosen = cand === c.chosen;
    const fill = isChosen ? C.emphasis : v >= thr ? C.series : C.dim;
    const y = Y(v);
    const h = H - m.b - y;
    const r = Math.min(2, bw / 2, h / 2);
    return `<path d="M${round(X(k), 1)},${round(H - m.b, 1)}V${round(y + r, 1)}q0,-${r} ${r},-${r}h${round(bw - 2 * r, 1)}q${r},0 ${r},${r}V${round(H - m.b, 1)}Z" fill="${fill}"/>`;
  });
  const labelsAt = cands
    .map((cand, k) => ({ cand, k }))
    .filter(({ cand }) => cand.cols % 5 === 0 || cand === c.chosen || cand === c.best)
    .filter(({ cand }, j, all) => !all.some((o, i) => i < j && Math.abs(o.cand.cols - cand.cols) < 2));
  const tickVals = [];
  for (let v = 0; v <= maxV; v += maxV > 12 ? 4 : 2) tickVals.push(v);
  const kc = cands.indexOf(c.chosen);
  const kb = cands.indexOf(c.best);
  const body = [
    text(m.l, 24, `Every grid size the reader tried: ${entry.file}, ${scaleLabel}`, {
      size: 16,
      weight: 600,
    }),
    text(
      m.l,
      44,
      `Score relative to the median (noise). Blue: grids that clearly stand out. Orange: the pick, the finest of them (${c.chosen.cols} columns).`,
      { size: 13, fill: C.muted },
    ),
    ...tickVals.map(
      (v) =>
        `<line x1="${m.l}" x2="${W - m.r}" y1="${round(Y(v), 1)}" y2="${round(Y(v), 1)}" stroke="${C.grid}"/>` +
        text(m.l - 8, Y(v) + 4, `${v}×`, { size: 11, fill: C.muted, anchor: "end" }),
    ),
    ...bars,
    `<line x1="${m.l}" x2="${W - m.r}" y1="${round(Y(thr), 1)}" y2="${round(Y(thr), 1)}" stroke="${C.ink}" stroke-width="1"/>`,
    text(W - m.r, Y(thr) - 6, `threshold ${thr.toFixed(1)}× noise`, { size: 11, fill: C.ink, anchor: "end" }),
    `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="${C.axis}"/>`,
    ...labelsAt.map(({ cand, k }) =>
      text(X(k) + bw / 2, H - m.b + 16, cand.cols, { size: 11, fill: C.muted, anchor: "middle" }),
    ),
    text(X(kc) + bw / 2, Y(c.chosen.score / c.noise) - 8, "pick", {
      size: 12,
      anchor: "middle",
      weight: 600,
    }),
    kb !== kc
      ? text(X(kb) + bw / 2, Y(c.best.score / c.noise) - 8, "top score", {
          size: 12,
          anchor: "middle",
          weight: 600,
        })
      : "",
    text((m.l + W - m.r) / 2, H - 22, "Columns in the candidate grid", {
      size: 12,
      fill: C.muted,
      anchor: "middle",
    }),
  ];
  return svgDoc(
    W,
    H,
    `Grid candidates for ${entry.file} at ${scaleLabel}`,
    `Comb score of every candidate grid, as a multiple of the median score. The true ${c.chosen.cols}-column grid and its coarser multiples stand out; the reader picks the finest grid above the threshold.`,
    body.join("\n"),
  );
}

/** Every measured portal hue against the 9-color palette. */
function portalHuesSvg() {
  const W = 920;
  const H = 300;
  const m = { l: 40, r: 40, t: 70, b: 60 };
  const X = (h) => m.l + (h / 360) * (W - m.l - m.r);
  const palette = portalsMod.PORTAL_COLORS;
  // Stack dots for the same color into rows so they don't overlap.
  const rows = new Map();
  const dots = portalHues.map((p) => {
    const k = rows.get(p.color) ?? 0;
    rows.set(p.color, k + 1);
    return { ...p, row: k };
  });
  const midY = 150;
  const body = [
    text(m.l, 24, `Measured portal hues (${portalHues.length} portals) vs. the game's 9 portal colors`, {
      size: 16,
      weight: 600,
    }),
    text(
      m.l,
      44,
      `Bands: ±${numbers.recognizer.portals.flagBeyondDegrees}° around each palette hue; a portal outside its band is flagged. Every measured portal lands within ${numbers.recognizer.portals.maxOffByDegrees}°.`,
      { size: 13, fill: C.muted },
    ),
    ...palette.flatMap((c) => {
      const lo = c.hue - 10;
      const hi = c.hue + 10;
      const band = (a, b) =>
        `<rect x="${round(X(a), 1)}" y="${midY - 50}" width="${round(X(b) - X(a), 1)}" height="100" fill="${c.hex}" fill-opacity="0.16"/>`;
      const parts =
        lo < 0
          ? [band(0, hi), band(360 + lo, 360)]
          : hi > 360
            ? [band(lo, 360), band(0, hi - 360)]
            : [band(lo, hi)];
      return [
        ...parts,
        `<line x1="${round(X(c.hue), 1)}" x2="${round(X(c.hue), 1)}" y1="${midY - 50}" y2="${midY + 50}" stroke="${c.hex}" stroke-width="2"/>`,
        text(X(c.hue), midY + 68, c.label, { size: 11, fill: C.ink, anchor: "middle" }),
        text(X(c.hue), midY + 84, `${c.hue}°`, { size: 11, fill: C.muted, anchor: "middle" }),
      ];
    }),
    `<line x1="${m.l}" x2="${W - m.r}" y1="${midY + 50}" y2="${midY + 50}" stroke="${C.axis}"/>`,
    ...dots.map((p) => {
      const y = midY - 40 + (p.row % 10) * 9;
      return `<circle cx="${round(X(p.hue), 1)}" cy="${y}" r="4" fill="${portalsMod.portalHex(p.color)}" stroke="${C.surface}" stroke-width="1.5"/>`;
    }),
    text(m.l, H - 14, "Hue, 0–360°. Lime and green are the closest pair: 26° apart.", {
      size: 12,
      fill: C.muted,
    }),
  ];
  return svgDoc(
    W,
    H,
    "Measured portal hues",
    `Hue of each of the ${portalHues.length} portals in the test screenshots, plotted against the 9 palette hues with a 10-degree band around each.`,
    body.join("\n"),
  );
}

/** How many wall placements each real puzzle allows (log scale). */
function searchSpaceSvg() {
  const sorted = [...puzzles].sort((a, b) => a.wallPlacementsLog10 - b.wallPlacementsLog10);
  const W = 920;
  const rowH = 26;
  const m = { l: 210, r: 120, t: 70, b: 50 };
  const H = m.t + m.b + rowH * sorted.length;
  const maxV = Math.ceil(Math.max(...sorted.map((p) => p.wallPlacementsLog10)) / 5) * 5;
  const X = (v) => m.l + (v / maxV) * (W - m.l - m.r);
  const body = [
    text(24, 24, "Ways to place the walls in each real puzzle", { size: 16, weight: 600 }),
    text(
      24,
      44,
      "Every set of up to k walls on tiles the horse can reach. Log scale: each gridline is 100,000× the last.",
      {
        size: 13,
        fill: C.muted,
      },
    ),
    ...Array.from({ length: maxV / 5 + 1 }, (_, k) => k * 5).map(
      (v) =>
        `<line x1="${round(X(v), 1)}" x2="${round(X(v), 1)}" y1="${m.t - 6}" y2="${H - m.b}" stroke="${C.grid}"/>` +
        rawText(X(v), H - m.b + 20, v ? pow10(v) : "1", { size: 11, fill: C.muted, anchor: "middle" }),
    ),
    ...sorted.flatMap((p, k) => {
      const y = m.t + k * rowH;
      const w = X(p.wallPlacementsLog10) - m.l;
      return [
        text(m.l - 10, y + 15, `${p.puzzle}`, { size: 12, anchor: "end" }),
        `<path d="M${m.l},${y + 5}h${round(w - 3, 1)}q3,0 3,3v8q0,3 -3,3h-${round(w - 3, 1)}Z" fill="${C.series}"/>`,
        rawText(m.l + w + 8, y + 17, `≈ ${pow10(p.wallPlacementsLog10.toFixed(1))} (k = ${p.wallLimit})`, {
          size: 11,
          fill: C.muted,
        }),
      ];
    }),
    `<line x1="${m.l}" x2="${m.l}" y1="${m.t - 6}" y2="${H - m.b}" stroke="${C.axis}"/>`,
  ];
  return svgDoc(
    W,
    H,
    "Wall placements per puzzle",
    "Number of ways to place up to the allowed number of walls on reachable grass, for each of the 12 real puzzles, on a log scale.",
    body.join("\n"),
  );
}

// ---------------------------------------------------------------------------------------------------------
// Render everything.

const chrome = await launchChrome();
let previewServer;
try {
  log("rendering boards…");
  await chrome.viewport(1200, 800);
  await chrome.navigate(`${devUrl}scripts/docs-render.html`);
  await chrome.waitFor("window.rendererReady");
  const scene = (s) => chrome.evaluate(`window.renderScene(${JSON.stringify(s)})`);
  const fixtureOf = (board) => boardToFixture(board);

  // Solver: Day 317 before and after.
  const day317 = recognitions.get("day-317.png").r.board;
  const day317Solved = await solveBoard(day317, 13, 60);
  writePngDataUrl(
    path.join(OUT.solver, "day-317-before-after.png"),
    await scene({
      arrows: true,
      panels: [
        { type: "board", fixture: fixtureOf(day317), cell: 26, caption: "Day 317: 13 walls allowed" },
        {
          type: "board",
          fixture: fixtureOf(day317),
          cell: 26,
          walls: day317Solved.walls.map(xy),
          pen: [...day317Solved.evaluation.reachable],
          caption: `Best pen: ${day317Solved.evaluation.breakdown.score} points, proven optimal`,
        },
      ],
    }),
  );

  // Sealed pocket, tiny board.
  writePngDataUrl(
    path.join(OUT.solver, "sealed-pocket-tiny.png"),
    await scene({
      arrows: false,
      panels: [
        {
          type: "board",
          fixture: TINY,
          cell: 40,
          walls: tinyShortcut.walls.map(xy),
          pen: tinyShortcut.pen,
          cross: tinyUnreached,
          caption: `Without the flow constraint: claims ${tinyShortcut.claimed} points. Crossed tiles can't be reached.`,
        },
        {
          type: "board",
          fixture: TINY,
          cell: 40,
          walls: tinyReal.walls.map(xy),
          pen: [...tinyReal.evaluation.reachable],
          caption: `With it: the true best, ${tinyReal.evaluation.breakdown.score} points.`,
        },
      ],
    }),
  );

  // Sealed pocket, Gridlock.
  writePngDataUrl(
    path.join(OUT.solver, "sealed-pocket-gridlock.png"),
    await scene({
      panels: [
        {
          type: "board",
          fixture: fixtureOf(gridlockBoard),
          cell: 16,
          walls: gridlockShortcut.walls.map(xy),
          pen: gridlockShortcut.pen,
          cross: gridlockUnreached,
          caption: `Gridlock without the flow constraint: claims ${gridlockShortcut.claimed}; the crossed tile is sealed off from the horse.`,
        },
        {
          type: "board",
          fixture: fixtureOf(gridlockBoard),
          cell: 16,
          walls: gridlockReal.walls.map(xy),
          pen: [...gridlockReal.evaluation.reachable],
          caption: `With it: ${gridlockReal.evaluation.breakdown.score}, the game's official optimum.`,
        },
      ],
    }),
  );

  // Worked example: Day 330.
  const workedFixture = fixtureOf(workedBoard);
  writePngDataUrl(
    path.join(OUT.solver, "day-330-steps.png"),
    await scene({
      arrows: true,
      panels: [
        { type: "board", fixture: workedFixture, cell: 30, caption: "1. The board (6 walls allowed)" },
        {
          type: "board",
          fixture: workedFixture,
          cell: 30,
          shade: workedUnreachable,
          uncertain: [...workedReach]
            .filter((i) => canWall(workedBoard, i))
            .map((i) => tileXY(workedBoard, i)),
          caption: `2. The ${workedWallable} grass tiles that could take a wall (outlined): one yes/no choice each`,
        },
        {
          type: "board",
          fixture: workedFixture,
          cell: 30,
          walls: workedWalls.map(xy),
          pen: [...workedEval.reachable],
          caption: `3. HiGHS's answer, checked by flood fill: ${workedEval.breakdown.score} points`,
        },
      ],
    }),
  );

  // Recognizer: screenshot next to the board it becomes.
  const day317Img = recognitions.get("day-317.png").img;
  writePngDataUrl(
    path.join(OUT.recognizer, "screenshot-to-board.png"),
    await scene({
      arrows: true,
      panels: [
        {
          type: "image",
          url: `${devUrl}tests/fixtures/maps/day-317.png`,
          width: 13 * 26 + 16,
          radius: 8,
          caption: `Screenshot (${day317Img.width} × ${day317Img.height} px)`,
        },
        { type: "board", fixture: fixtureOf(day317), cell: 26, caption: "Board read from it: 13 × 13 tiles" },
      ],
    }),
  );

  // Recognizer: a real tile of each kind, with its measured features.
  const galleryKinds = ["grass", "water", "horse", "cherry", "apple", "bee", "portal", "cursor"];
  const pct = (v) => `${Math.round(v * 100)}%`;
  const describe = (kind, f) =>
    ({
      grass: `vivid ${pct(f.vivid)}`,
      water: `navy ${pct(f.water)}`,
      horse: `white ${pct(f.white)}`,
      cherry: `dark red ${pct(f.darkRed)}`,
      apple: `gold ${pct(f.yellow)}, round (${f.vividAspect.toFixed(2)})`,
      bee: `wing ${pct(f.wing)}, black ${pct(f.black)}`,
      portal: `vivid ${pct(f.vivid)}, tall (${f.vividAspect.toFixed(2)})`,
      cursor: `teal-grey ${pct(f.cursorGrey)}`,
    })[kind];
  const label = { cursor: "wall preview", apple: "golden apple" };
  writePngDataUrl(
    path.join(OUT.recognizer, "tile-gallery.png"),
    await scene({
      gap: 30,
      captionSize: 13,
      captionWidth: 124,
      panels: galleryKinds
        .filter((k) => examples[k])
        .map((k) => {
          const { grid, i, reading } = examples[k];
          const x = i % grid.cols;
          const y = Math.floor(i / grid.cols);
          return {
            type: "image",
            url: `${devUrl}tests/fixtures/maps/${LINE_FILE}`,
            crop: { x: grid.x0 + x * grid.cell, y: grid.y0 + y * grid.cell, w: grid.cell, h: grid.cell },
            width: 104,
            radius: 6,
            border: "#d0d0d0",
            caption: `${label[k] ?? k}\n${describe(k, reading.features)}`,
          };
        }),
    }),
  );

  // Favicons from the app's own horse sprite.
  // iOS rounds the touch icon itself and shows transparent corners as black, so that one is square.
  for (const [name, size, radius] of [
    ["favicon-32.png", 32, 0.18],
    ["apple-touch-icon.png", 180, 0],
  ]) {
    await chrome.viewport(size, size);
    const url = await chrome.evaluate(
      `window.renderScene(${JSON.stringify({
        padding: 0,
        background: null,
        panels: [{ type: "sprite", sprite: "horse", size, radius }],
      })})`,
    );
    // renderScene renders at the page DPR; downscale to the exact icon size with pngjs.
    writePngDataUrl(path.join(OUT.public, name), url);
    const png = PNG.sync.read(fs.readFileSync(path.join(OUT.public, name)));
    if (png.width !== size) {
      const small = imageHelper.scaleImage(
        { width: png.width, height: png.height, data: png.data },
        size / png.width,
      );
      const out = new PNG({ width: small.width, height: small.height });
      out.data = Buffer.from(small.data);
      fs.writeFileSync(path.join(OUT.public, name), PNG.sync.write(out));
    }
  }
  const horseRects = spritesMod.SPRITES.horse
    .map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`)
    .join("");
  writeText(
    path.join(OUT.public, "favicon.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect width="16" height="16" rx="3" fill="${spritesMod.BOARD_COLORS.grassLight}"/>${horseRects}</svg>\n`,
  );

  // App screenshots, from the production build.
  log("building the site…");
  await build({ root: ROOT, logLevel: "warn" });
  previewServer = await preview({
    root: ROOT,
    logLevel: "error",
    preview: { host: "127.0.0.1", port: 4199 },
  });
  const appUrl = previewServer.resolvedUrls.local[0];
  const shot = async (file) => {
    const { data } = await chrome.page("Page.captureScreenshot", { format: "png" });
    writePngDataUrl(file, `data:image/png;base64,${data}`);
  };
  const settle = async () => {
    await chrome.evaluate("document.fonts.ready.then(() => true)");
    await chrome.evaluate(
      "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))",
    );
  };

  log("screenshotting the app…");
  await chrome.viewport(APP_VIEWPORT.width, APP_VIEWPORT.height);
  await chrome.navigate(appUrl);
  await chrome.waitFor("document.querySelector('.drop-zone')");
  await settle();
  await shot(path.join(OUT.app, "app-upload.png"));

  const { root } = await chrome.page("DOM.getDocument");
  const { nodeId } = await chrome.page("DOM.querySelector", {
    nodeId: root.nodeId,
    selector: "input[type=file]",
  });
  await chrome.page("DOM.setFileInputFiles", {
    nodeId,
    files: [path.join(ROOT, "tests/fixtures/maps/day-317.png")],
  });
  await chrome.waitFor("document.querySelector('.walls-input')");
  await chrome.evaluate(`(() => {
    const input = document.querySelector('.walls-input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '13');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
    return true;
  })()`);
  await settle();
  await shot(path.join(OUT.app, "app-check.png"));

  await chrome.evaluate("(document.querySelector('.solve-card .btn-primary').click(), true)");
  await chrome.waitFor("document.querySelector('.result-card')");
  await settle();
  await shot(path.join(OUT.app, "app-solved.png"));

  // Link preview: the solved screen, 1200 × 630.
  await chrome.viewport(1200, 630);
  await settle();
  const { data: og } = await chrome.page("Page.captureScreenshot", { format: "png" });
  const ogPng = PNG.sync.read(Buffer.from(og, "base64"));
  const ogSmall = imageHelper.scaleImage(
    { width: ogPng.width, height: ogPng.height, data: ogPng.data },
    1 / DPR,
  );
  const ogOut = new PNG({ width: ogSmall.width, height: ogSmall.height });
  ogOut.data = Buffer.from(ogSmall.data);
  fs.writeFileSync(path.join(OUT.public, "preview.png"), PNG.sync.write(ogOut));
  log(`wrote ${rel(path.join(OUT.public, "preview.png"))} (${ogOut.width} × ${ogOut.height})`);
} finally {
  await chrome.close();
  await previewServer?.close();
}

// SVG charts and numbers.
writeText(path.join(OUT.recognizer, "line-profile.svg"), lineProfileSvg(lineCase, LINE_FILE));
writeText(path.join(OUT.recognizer, "grid-candidates.svg"), gridCandidatesSvg(gridChartCase));
writeText(path.join(OUT.recognizer, "portal-hues.svg"), portalHuesSvg());
writeText(path.join(OUT.solver, "search-space.svg"), searchSpaceSvg());

const json = await prettier.format(JSON.stringify(numbers), {
  ...(await prettier.resolveConfig(path.join(OUT.data, "numbers.json"))),
  parser: "json",
});
writeText(path.join(OUT.data, "numbers.json"), json);

await vite.close();
log("done");
process.exit(0);
