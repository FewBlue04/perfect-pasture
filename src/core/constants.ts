// Scoring: each enclosed tile is worth 1. Special items add a bonus on top.
export const SCORING = Object.freeze({
  CHERRY_BONUS: 3,
});

// Default solve time budget (users can override in the UI).
export const TIME_BUDGET_MS = 10_000;
// Safety cap for the UI/worker time budget to avoid accidental multi-minute solves.
export const TIME_BUDGET_MS_MAX = 120_000;
