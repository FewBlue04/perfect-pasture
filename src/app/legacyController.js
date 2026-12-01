// Legacy UI controller, ported from the original main.js. It wires the markup rendered by App.tsx.
// Phase 2 (editor) and Phase 4 (UI redesign) replace it with Preact components.
import { detectGridDimensions, parseImageToGrid } from "../legacy/recognizer";
import { renderPreview, renderResults } from "../legacy/render";
import { boardToText } from "../core/board";
import { formatBreakdown } from "../core/evaluate";
import { legacyToBoard } from "../legacy/toBoard";
import { SolveCancelled, startSolve } from "../solver/client";

export function mountLegacyController() {
// ============ STATE ============
let imageLoaded = false;
let gridData = null;
let solution = null;
let detectedGrid = null; // { cols, rows }
let cancelSolve = null;
let resizeRaf = null;
let loadToken = 0;

// ============ DOM ============
const uploadZone = document.getElementById("uploadZone");
const fileInput = document.getElementById("fileInput");
const preview = document.getElementById("preview");
const analyzeBtn = document.getElementById("analyzeBtn");
const status = document.getElementById("status");
const loading = document.getElementById("loading");
const loadingText = loading?.querySelector(".loading-text");
const resultsContent = document.getElementById("resultsContent");
const placeholder = document.getElementById("placeholder");
const gridCanvas = document.getElementById("gridCanvas");
const detectionCanvas = document.getElementById("detectionCanvas");

const autoDetectInfo = document.getElementById("autoDetectInfo");
const detectedDims = document.getElementById("detectedDims");
const parseSummary = document.getElementById("parseSummary");

const wallCountInput = document.getElementById("wallCount");
const timeBudgetSecInput = document.getElementById("timeBudgetSec");

const areaValue = document.getElementById("areaValue");
const wallsUsed = document.getElementById("wallsUsed");
const wallsLeft = document.getElementById("wallsLeft");
const efficiency = document.getElementById("efficiency");
const wallList = document.getElementById("wallList");

// ============ EVENTS ============
uploadZone.addEventListener("click", () => fileInput.click());
uploadZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadZone.classList.add("dragover");
});
uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("dragover"));
uploadZone.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadZone.classList.remove("dragover");
  if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener("change", (e) => {
  if (e.target.files.length) handleFile(e.target.files[0]);
});
analyzeBtn.addEventListener("click", () => (cancelSolve ? cancelSolve() : analyze()));

document.getElementById("debugToggle").addEventListener("click", () => {
  const info = document.getElementById("debugInfo");
  const toggle = document.getElementById("debugToggle");
  info.classList.toggle("visible");
  toggle.textContent = info.classList.contains("visible")
    ? "▾ Hide Debug Info"
    : "▸ Show Debug Info";
});

// ============ UI HELPERS ============
function showStatus(message, type) {
  status.textContent = message;
  status.className = `status ${type}`;
}

function setLoadingText(text) {
  if (loadingText) loadingText.textContent = text;
}

function clearCanvas(canvas) {
  const ctx = canvas?.getContext?.("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

// ============ FILE HANDLING ============
function handleFile(file) {
  const token = (loadToken += 1);

  if (!file.type.startsWith("image/")) {
    showStatus("Please upload an image file", "error");
    return;
  }

  // Reset UI immediately (so old minimap/solution doesn't linger)
  imageLoaded = false;
  analyzeBtn.disabled = true;
  setLoadingText("Loading image...");
  loading.classList.add("active");
  placeholder.style.display = "none";
  resultsContent.style.display = "flex";
  clearCanvas(gridCanvas);
  areaValue.textContent = "0";
  wallsUsed.textContent = "0";
  wallsLeft.textContent = "0";
  efficiency.textContent = "0";
  wallList.innerHTML = "—";

  // Reset per-image state
  detectedGrid = null;
  autoDetectInfo.style.display = "none";
  parseSummary.textContent = "";
  gridData = null;
  solution = null;
  if (typeof cancelSolve === "function") cancelSolve();
  cancelSolve = null;
  solveCounter++; // any in-flight solve is now stale and won't touch the UI
  analyzeBtn.textContent = ANALYZE_LABEL;

  // Update thumbnail immediately (avoid blocking on FileReader base64 conversion).
  // Revoke any previous object URL to avoid leaking blobs.
  const prevUrl = preview.dataset?.blobUrl;
  if (prevUrl) {
    URL.revokeObjectURL(prevUrl);
    delete preview.dataset.blobUrl;
  }

  preview.onload = null;
  preview.onerror = null;

  const blobUrl = URL.createObjectURL(file);
  preview.dataset.blobUrl = blobUrl;
  preview.src = blobUrl;
  preview.style.display = "block";
  uploadZone.classList.add("has-image");
  uploadZone.querySelector(".upload-icon").style.display = "none";
  uploadZone.querySelector(".upload-text").style.display = "none";

  preview.onload = () => {
    // Ignore stale loads if the user picks another file quickly.
    if (token !== loadToken) return;

    // The thumbnail is ready; free the blob URL resource.
    const url = preview.dataset?.blobUrl;
    if (url) {
      URL.revokeObjectURL(url);
      delete preview.dataset.blobUrl;
    }

    imageLoaded = true;
    analyzeBtn.disabled = true;

    // Yield so the browser can paint the new thumbnail + minimap loading overlay
    // before we run CPU-heavy parsing on the main thread.
    setTimeout(() => {
      if (token !== loadToken) return;

      try {
        const dims = detectGridDimensions(preview, detectionCanvas);
        detectedGrid = dims;
        detectedDims.textContent = `${dims.cols} × ${dims.rows}`;
        autoDetectInfo.style.display = "block";

        // Parse immediately to verify detection is sane and the horse is visible.
        const parsed = parseImageToGrid(preview, detectionCanvas, dims.cols, dims.rows);
        const validation = validateParsedGrid(parsed);
        if (!validation.ok) {
          parseSummary.textContent = "";
          loading.classList.remove("active");
          setLoadingText("Calculating optimal enclosure...");
          resultsContent.style.display = "none";
          placeholder.style.display = "flex";
          showStatus(`Image processing failed: ${validation.reason}`, "error");
          analyzeBtn.disabled = true;
          return;
        }

        gridData = parsed;
        parseSummary.textContent = validation.summary;
        analyzeBtn.disabled = false;
        showStatus("Image loaded and processed successfully.", "success");

        const wallCount = parseInt(wallCountInput.value, 10);
        // Render on the next frame so layout (panel sizing) is finalized; otherwise the canvas can be tiny/appear blank.
        requestAnimationFrame(() => {
          try {
            renderPreview({
              gridData,
              maxWalls: Number.isFinite(wallCount) ? wallCount : 0,
              gridCanvas,
              areaValueEl: areaValue,
              wallsUsedEl: wallsUsed,
              wallsLeftEl: wallsLeft,
              efficiencyEl: efficiency,
              wallListEl: wallList,
            });
          } catch (e) {
            // eslint-disable-next-line no-console
            console.error("renderPreview failed", e);
          } finally {
            loading.classList.remove("active");
            setLoadingText("Calculating optimal enclosure...");
          }
        });
      } catch (err) {
        loading.classList.remove("active");
        setLoadingText("Calculating optimal enclosure...");
        resultsContent.style.display = "none";
        placeholder.style.display = "flex";
        const msg = String(err?.message || err);
        showStatus(`Image processing failed: ${msg}`, "error");
        analyzeBtn.disabled = true;
      }
    }, 0);
  };

  preview.onerror = () => {
    if (token !== loadToken) return;
    loading.classList.remove("active");
    setLoadingText("Calculating optimal enclosure...");
    resultsContent.style.display = "none";
    placeholder.style.display = "flex";
    showStatus("Failed to load image.", "error");
    analyzeBtn.disabled = true;
  };
}

// ============ ANALYSIS ============
const ANALYZE_LABEL = "🔍 Analyze & Optimize";
let solveCounter = 0;

function setSolving(solving) {
  analyzeBtn.textContent = solving ? "✕ Cancel" : ANALYZE_LABEL;
  analyzeBtn.disabled = false;
}

function renderPreviewNow() {
  renderPreview({
    gridData,
    maxWalls: parseInt(wallCountInput.value, 10),
    gridCanvas,
    areaValueEl: areaValue,
    wallsUsedEl: wallsUsed,
    wallsLeftEl: wallsLeft,
    efficiencyEl: efficiency,
    wallListEl: wallList,
  });
}

function toRenderSolution(outcome) {
  const enclosed = new Set();
  for (const i of outcome.evaluation.reachable) enclosed.add(`${i % gridData.width},${Math.floor(i / gridData.width)}`);
  return {
    walls: outcome.walls,
    area: outcome.evaluation.breakdown.tiles,
    score: outcome.evaluation.breakdown.score,
    enclosed,
  };
}

async function analyze() {
  if (!imageLoaded || !gridData) return;

  const wallCount = parseInt(wallCountInput.value, 10);
  if (!Number.isInteger(wallCount) || wallCount < 0) {
    showStatus("Enter how many walls the puzzle allows.", "error");
    return;
  }
  const budgetSecRaw = parseFloat(timeBudgetSecInput?.value ?? "10");
  const timeLimitSec = Number.isFinite(budgetSecRaw) ? Math.max(1, Math.min(120, budgetSecRaw)) : 10;

  const board = legacyToBoard(gridData);
  const myGrid = gridData;
  const mySolve = ++solveCounter;
  const isCurrent = () => mySolve === solveCounter && gridData === myGrid;

  document.getElementById("debugInfo").textContent = `Board ${board.width}×${board.height}\n${boardToText(board).join("\n")}`;

  setLoadingText("Searching for the best pen…");
  loading.classList.add("active");
  placeholder.style.display = "none";
  resultsContent.style.display = "flex";
  showStatus(`Solving (up to ${timeLimitSec}s)…`, "success");

  const handle = startSolve(board, wallCount, {
    timeLimitSec,
    onProgress: ({ bestScore, upperBound, seconds }) => {
      if (!isCurrent()) return;
      const best = bestScore === undefined ? "no pen yet" : `best score ${bestScore} so far`;
      const bound = upperBound === undefined ? "" : `, at most ${upperBound} possible`;
      setLoadingText(`Searching… ${best}${bound} (${seconds.toFixed(1)}s)`);
    },
  });
  cancelSolve = handle.cancel;
  setSolving(true);

  try {
    const outcome = await handle.promise;
    if (!isCurrent()) return;
    loading.classList.remove("active");

    if (outcome.kind === "invalid") {
      renderPreviewNow();
      showStatus(`Can't solve this board yet: ${outcome.issues.map((i) => i.message).join(" ")}`, "error");
      return;
    }
    if (outcome.kind === "impossible" || outcome.kind === "no-solution") {
      renderPreviewNow();
      showStatus(outcome.reason, "warning");
      return;
    }

    solution = toRenderSolution(outcome);
    renderResults({
      gridData,
      solution,
      maxWalls: wallCount,
      gridCanvas,
      areaValueEl: areaValue,
      wallsUsedEl: wallsUsed,
      wallsLeftEl: wallsLeft,
      efficiencyEl: efficiency,
      wallListEl: wallList,
    });

    const { breakdown } = outcome.evaluation;
    const walls = `${outcome.walls.length} wall${outcome.walls.length === 1 ? "" : "s"}`;
    if (outcome.optimal) {
      showStatus(
        `Optimal ✓ Score ${breakdown.score} with ${walls}: ${formatBreakdown(breakdown)}. Proved in ${outcome.seconds.toFixed(1)}s.`,
        "success",
      );
    } else {
      const ceiling = outcome.scoreUpperBound === null ? "" : ` The best possible is at most ${outcome.scoreUpperBound}.`;
      showStatus(
        `Best found in ${timeLimitSec}s: score ${breakdown.score} with ${walls} (${formatBreakdown(breakdown)}).${ceiling} Raise the time budget to keep searching.`,
        "warning",
      );
    }
  } catch (err) {
    if (!isCurrent()) return;
    loading.classList.remove("active");
    renderPreviewNow();
    if (err instanceof SolveCancelled) {
      showStatus("Solve cancelled.", "warning");
    } else {
      showStatus(`Error: ${String(err?.message || err)}`, "error");
      // eslint-disable-next-line no-console
      console.error(err);
    }
  } finally {
    if (mySolve === solveCounter) {
      cancelSolve = null;
      setSolving(false);
    }
  }
}

// Keep the map fitting the viewport while resizing.
window.addEventListener("resize", () => {
  if (!gridData) return;
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    resizeRaf = null;
    try {
      if (solution) {
        renderResults({
          gridData,
          solution,
          maxWalls: parseInt(wallCountInput.value, 10),
          gridCanvas,
          areaValueEl: areaValue,
          wallsUsedEl: wallsUsed,
          wallsLeftEl: wallsLeft,
          efficiencyEl: efficiency,
          wallListEl: wallList,
        });
      } else {
        renderPreview({
          gridData,
          maxWalls: parseInt(wallCountInput.value, 10),
          gridCanvas,
          areaValueEl: areaValue,
          wallsUsedEl: wallsUsed,
          wallsLeftEl: wallsLeft,
          efficiencyEl: efficiency,
          wallListEl: wallList,
        });
      }
    } catch {
      // ignore resize redraw errors
    }
  });
});

function validateParsedGrid(parsed) {
  if (!parsed || !parsed.grid || !parsed.horsePos) {
    return { ok: false, reason: "horse not found", summary: "" };
  }

  const total = parsed.width * parsed.height;
  const water = parsed.debug?.waterCount ?? 0;
  const grass = parsed.debug?.grassCount ?? 0;

  const method = parsed.debug?.horseMethod ?? "unknown";

  // Sanity checks: extremely unlikely to be correct if these fail.
  if (total < 25) return { ok: false, reason: "grid too small", summary: "" };
  if (water >= total - 1) return { ok: false, reason: "almost all water (bad grid parse)", summary: "" };

  // Horse detection: brightest_square is the only method now (always reliable)

  const { x, y } = parsed.horsePos;
  const cherries = parsed.debug?.cherryCount ?? 0;
  const summary = `Parsed: horse (${x}, ${y}) • water ${water}/${total} • cherries ${cherries} • method ${method}`;
  return { ok: true, reason: "", summary };
}
}
