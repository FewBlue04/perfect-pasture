import { Fragment } from "preact";
import { ITEM_BONUS, type Item } from "../core/scoring";
import type { SolveOutcome } from "../solver/pipeline";

type Solved = Extract<SolveOutcome, { kind: "solved" }>;

const ITEM_NAMES: Record<Item, [string, string]> = {
  cherry: ["cherry", "cherries"],
  apple: ["golden apple", "golden apples"],
  bee: ["bee swarm", "bee swarms"],
};

const signed = (n: number) => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);

export function ResultCard({ outcome, maxWalls }: { outcome: Solved; maxWalls: number }) {
  const { breakdown } = outcome.evaluation;
  const items = (Object.keys(ITEM_BONUS) as Item[]).filter((k) => breakdown.items[k] > 0);
  return (
    <aside class="card side-card result-card">
      <p class="card-label">Score</p>
      <div class="score-line">
        <span class="score">{breakdown.score}</span>
        <span class={`badge ${outcome.optimal ? "optimal" : "partial"}`}>
          {outcome.optimal ? "✓ Optimal" : "Best found"}
        </span>
      </div>
      <p class="hint">
        {outcome.optimal
          ? `Proven the best possible with ${maxWalls} wall${maxWalls === 1 ? "" : "s"}.`
          : outcome.scoreUpperBound !== null
            ? `The time limit ran out. The best possible is at most ${outcome.scoreUpperBound}; raise the time limit to keep searching.`
            : "The time limit ran out; raise it to keep searching."}
      </p>

      <dl class="breakdown">
        <dt>
          {breakdown.tiles} pasture tile{breakdown.tiles === 1 ? "" : "s"}
        </dt>
        <dd>{signed(breakdown.tiles)}</dd>
        {items.map((k) => (
          <Fragment key={k}>
            <dt>
              {breakdown.items[k]} {ITEM_NAMES[k][breakdown.items[k] === 1 ? 0 : 1]}
            </dt>
            <dd>{signed(breakdown.items[k] * ITEM_BONUS[k])}</dd>
          </Fragment>
        ))}
        <dt class="total">Total</dt>
        <dd class="total">{breakdown.score}</dd>
      </dl>

      <h2 class="card-label walls-label">
        {outcome.walls.length} wall{outcome.walls.length === 1 ? "" : "s"} (column, row)
      </h2>
      {outcome.walls.length ? (
        <div class="wall-list">
          {outcome.walls.map((w) => (
            <span class="wall-chip" key={`${w.x},${w.y}`}>
              ({w.x}, {w.y})
            </span>
          ))}
        </div>
      ) : (
        <p class="hint">No walls needed: the horse is already fenced in.</p>
      )}
      <p class="hint">Solved in {outcome.seconds.toFixed(1)} s</p>
    </aside>
  );
}
