import { useEffect } from "preact/hooks";
import { mountLegacyController } from "./legacyController";

// Phase 0 shell: the original markup, driven by the legacy controller.
// The editor (Phase 2) and redesign (Phase 4) replace this with real components.
export function App() {
  useEffect(() => {
    mountLegacyController();
  }, []);

  return (
    <>
      <div class="container">
        <header>
          <h1>
            <span class="icon">🐴</span> Perfect Pasture
          </h1>
          <p class="subtitle">Optimal pens for enclose.horse</p>
        </header>

        <div class="app-grid">
          <div class="panel panel-config">
            <div class="panel-header">
              <h2 class="panel-title">Configuration</h2>
            </div>
            <div class="panel-body">
              <div class="upload-zone" id="uploadZone">
                <div class="upload-icon">📷</div>
                <div class="upload-text">Drop screenshot here or click to upload</div>
                <img id="preview" alt="Preview" />
              </div>
              <input type="file" id="fileInput" accept="image/*" />

              <div id="autoDetectInfo" class="auto-detect-info" style={{ display: "none" }}>
                Auto-detected: <strong id="detectedDims">—</strong>
                <div id="parseSummary" style={{ marginTop: "0.35rem" }}></div>
              </div>

              <div class="form-group">
                <label htmlFor="wallCount">Available Walls</label>
                <input type="number" id="wallCount" value="20" min="1" max="500" />
              </div>

              <div class="form-group">
                <label htmlFor="timeBudgetSec">Time Budget (seconds)</label>
                <input type="number" id="timeBudgetSec" value="10" min="1" max="120" step="1" />
                <div class="help-text">
                  The solver stops as soon as it proves the best pen. If time runs out first, you get the best
                  pen found so far and how far from optimal it could be.
                </div>
              </div>

              <button class="btn btn-primary" id="analyzeBtn" disabled>
                🔍 Analyze &amp; Optimize
              </button>

              <div id="status" class="status"></div>

              <div class="debug-toggle" id="debugToggle">
                ▸ Show Debug Info
              </div>
              <div class="debug-info" id="debugInfo"></div>
            </div>
          </div>

          <div class="panel panel-solution">
            <div class="panel-header">
              <h2 class="panel-title">Solution</h2>
            </div>
            <div class="panel-body">
              <div id="resultsContent" style={{ display: "none" }}>
                <div class="stats-grid">
                  <Stat id="areaValue" label="Enclosed Area" />
                  <Stat id="wallsUsed" label="Walls Used" />
                  <Stat id="wallsLeft" label="Walls Left" />
                  <Stat id="efficiency" label="Score" />
                </div>

                <div class="canvas-container">
                  <canvas id="gridCanvas"></canvas>
                  <div class="loading-overlay" id="loading">
                    <div class="spinner"></div>
                    <div class="loading-text">Calculating optimal enclosure...</div>
                  </div>
                </div>

                <div class="legend">
                  <LegendItem label="Grass" style={{ background: "var(--grass)" }} />
                  <LegendItem label="Water" style={{ background: "var(--water)" }} />
                  <LegendItem label="Horse" style={{ background: "var(--horse)" }} />
                  <LegendItem label="Cherry" style={{ background: "var(--cherry)", borderRadius: "50%" }} />
                  <LegendItem
                    label="Portal"
                    style={{
                      background:
                        "radial-gradient(ellipse, rgba(218,112,214,0.9) 20%, rgba(148,0,211,0.8) 60%, rgba(138,43,226,0.4) 100%)",
                      borderRadius: "50%",
                    }}
                  />
                  <LegendItem label="Wall" style={{ background: "var(--wall)" }} />
                  <LegendItem
                    label="Enclosed"
                    style={{ background: "var(--enclosed)", border: "1px solid var(--enclosed-border)" }}
                  />
                </div>

                <div class="wall-coords">
                  <div class="wall-coords-title">Wall Placement Coordinates (x, y)</div>
                  <div id="wallList">—</div>
                </div>
              </div>

              <div class="placeholder" id="placeholder">
                <div class="placeholder-icon">🗺️</div>
                <div class="placeholder-text">
                  Upload a game screenshot and click "Analyze" to see the optimal wall placement
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <canvas id="detectionCanvas"></canvas>
    </>
  );
}

function Stat({ id, label }: { id: string; label: string }) {
  return (
    <div class="stat-box">
      <div class="stat-value" id={id}>
        0
      </div>
      <div class="stat-label">{label}</div>
    </div>
  );
}

function LegendItem({ label, style }: { label: string; style: Record<string, string> }) {
  return (
    <div class="legend-item">
      <div class="legend-color" style={style}></div>
      <span>{label}</span>
    </div>
  );
}
