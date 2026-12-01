// Hook that sizes board tiles to fit the available width and the window height.
import { useLayoutEffect, useState } from "preact/hooks";

/** Tile size that fits the board in its container's width and in the window below the container's top. */
export function useFitCell(
  wrapRef: { current: HTMLElement | null },
  width: number,
  height: number,
  maxCell: number,
  reserveBelow: number,
) {
  const [cell, setCell] = useState(Math.min(maxCell, 32));
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const frame = 16; // board-frame padding, both sides
    const fit = () => {
      const top = wrap.getBoundingClientRect().top + window.scrollY;
      const maxW = wrap.clientWidth - frame;
      const maxH = Math.max(280, window.innerHeight - top - reserveBelow - frame);
      const c = Math.floor(Math.min(maxW / width, maxH / height));
      setCell(Math.max(12, Math.min(maxCell, c)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [width, height, maxCell, reserveBelow]);
  return cell;
}
