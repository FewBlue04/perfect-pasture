// Small sprite icons for the UI, drawn as SVG from the same rectangles as the board.
import { SPRITES, TINT, type Rect, type SpriteName } from "./sprites";

interface Props {
  name: SpriteName | null;
  size?: number;
  /** Tile color behind the sprite. */
  background: string;
  /** Portal color. */
  tint?: string;
  /** Extra inset ring, e.g. the pasture edge. */
  ring?: string;
  opacity?: number;
}

/** A sprite on a small rounded tile, for toolbars and legends. */
export function SpriteIcon({ name, size = 30, background, tint, ring, opacity = 1 }: Props) {
  return (
    <span
      class="sprite-icon"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        background,
        boxShadow: ring ? `inset 0 0 0 2px ${ring}` : undefined,
      }}
    >
      {name && (
        <svg viewBox="0 0 16 16" width={size} height={size} style={{ opacity }}>
          {(SPRITES[name] as readonly Rect[]).map(([x, y, w, h, color], k) => (
            <rect key={k} x={x} y={y} width={w} height={h} fill={color === TINT ? tint : color} />
          ))}
        </svg>
      )}
    </span>
  );
}
