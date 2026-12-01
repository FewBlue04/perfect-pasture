// The solved screen's score card: total, breakdown by item, and the walls to place.
import { Fragment } from "preact";
import { countOf, signedPoints } from "../core/format";
import { ITEM_BONUS, type Item } from "../core/scoring";
import type { SolvedOutcome } from "../solver/pipeline";

const ITEM_NAMES: Record<Item, [string, string]> = {
  cherry: ["cherry", "cherries"],
  apple: ["golden apple", "golden apples"],
  bee: ["bee swarm", "bee swarms"],
};

/** Score card for a solved board. */
export function ResultCard({ outcome, maxWalls }: { outcome: SolvedOutcome; maxWalls: number }) {
  const { breakdown } = outcome.evaluation;
  const items = (Object.keys(ITEM_BONUS) as Item[]).filter((k) => breakdown.items[k] > 0);
  return (
    <aside class="card side-card result-card">
      <h2 class="card-label">Score</h2>
      <div class="score-line">
        <span class="score">{breakdown.score}</span>
        <span class={`badge ${outcome.optimal ? "optimal" : "partial"}`}>
          {outcome.optimal ? "✓ Optimal" : "Best found"}
        </span>
      </div>
      <p class="hint">
        {outcome.optimal
          ? `Proven the best possible with ${countOf(maxWalls, "wall")}.`
          : outcome.scoreUpperBound !== null
            ? `The time limit ran out. The best possible is at most ${outcome.scoreUpperBound}; raise the time limit to keep searching.`
            : "The time limit ran out; raise it to keep searching."}
      </p>

      <dl class="breakdown">
        <dt>{countOf(breakdown.tiles, "pasture tile")}</dt>
        <dd>{signedPoints(breakdown.tiles)}</dd>
        {items.map((k) => (
          <Fragment key={k}>
            <dt>{countOf(breakdown.items[k], ...ITEM_NAMES[k])}</dt>
            <dd>{signedPoints(breakdown.items[k] * ITEM_BONUS[k])}</dd>
          </Fragment>
        ))}
        <dt class="total">Total</dt>
        <dd class="total">{breakdown.score}</dd>
      </dl>

      <h2 class="card-label walls-label">{countOf(outcome.walls.length, "wall")} (column, row)</h2>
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
