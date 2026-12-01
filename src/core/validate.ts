// Board checks before solving, with messages for the person using the app.
import { horseIndex, isEdge, pointOf, portalGroups, type Board, type Point } from "./board";
import { countOf } from "./format";
import { portalLabel } from "./portals";

/** One problem found on a board, with the tiles to highlight. */
export interface BoardIssue {
  /** Errors block solving; warnings are shown but don't. */
  severity: "error" | "warning";
  code: "no-horse" | "horse-on-water" | "horse-on-item" | "horse-on-edge" | "portal-unpaired" | "too-small";
  message: string;
  cells: Point[];
}

/** Checks a board before solving. Messages are written for the person using the app. */
export function validateBoard(board: Board): BoardIssue[] {
  const issues: BoardIssue[] = [];

  if (board.width < 3 || board.height < 3) {
    issues.push({
      severity: "error",
      code: "too-small",
      message: "The board must be at least 3×3.",
      cells: [],
    });
  }

  const h = horseIndex(board);
  if (h < 0) {
    issues.push({
      severity: "error",
      code: "no-horse",
      message: "There's no horse on the board.",
      cells: [],
    });
  } else {
    const kind = board.tiles[h].kind;
    const at = [board.horse!];
    if (kind === "water") {
      issues.push({
        severity: "error",
        code: "horse-on-water",
        message: "The horse is standing in water.",
        cells: at,
      });
    } else if (kind !== "grass") {
      issues.push({
        severity: "error",
        code: "horse-on-item",
        message: `The horse is on a ${kind} tile; it should be on grass.`,
        cells: at,
      });
    }
    if (isEdge(board, h)) {
      issues.push({
        severity: "error",
        code: "horse-on-edge",
        message: "The horse starts on the edge of the board, so it can always escape.",
        cells: at,
      });
    }
  }

  for (const [color, group] of portalGroups(board)) {
    if (group.length === 2) continue;
    issues.push({
      severity: "error",
      code: "portal-unpaired",
      message: `The ${portalLabel(color)} portal has ${countOf(group.length, "tile")}; portals come in pairs.`,
      cells: group.map((i) => pointOf(board, i)),
    });
  }

  return issues;
}

/** The issues that prevent solving. */
export const blockingIssues = (issues: BoardIssue[]) => issues.filter((i) => i.severity === "error");
