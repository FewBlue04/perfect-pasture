// Legend for the solved board, with actions to edit the board or start over.
import { itemPoints } from "../core/format";
import { SpriteIcon } from "../render/SpriteIcon";
import { BOARD_COLORS } from "../render/sprites";

/** Explains the solved board's tiles. */
export function Legend({ onEdit, onNew }: { onEdit: () => void; onNew: () => void }) {
  const grass = BOARD_COLORS.grassLight;
  return (
    <aside class="card toolbox legend">
      <h2 class="card-label">On the board</h2>
      <ul class="legend-list">
        <li>
          <SpriteIcon name="wall" background={grass} />
          Wall to place
        </li>
        <li>
          <SpriteIcon
            name="wheat"
            background={BOARD_COLORS.wheat}
            ring={BOARD_COLORS.wheatEdge}
            opacity={0.85}
          />
          Your pasture
        </li>
        <li>
          <SpriteIcon name="cherry" background={grass} />
          Cherry <span class="muted">{itemPoints("cherry")}</span>
        </li>
        <li>
          <SpriteIcon name="apple" background={grass} />
          Golden apple <span class="muted">{itemPoints("apple")}</span>
        </li>
        <li>
          <SpriteIcon name="bee" background={grass} />
          Bees <span class="muted">{itemPoints("bee")}</span>
        </li>
      </ul>
      <div class="legend-actions">
        <button class="btn btn-secondary" onClick={onEdit}>
          Edit the board
        </button>
        <button class="link-button" onClick={onNew}>
          New screenshot
        </button>
      </div>
    </aside>
  );
}
