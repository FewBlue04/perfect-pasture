# How the solver finds the provably best pen

This explains the part of Perfect Pasture that turns a board and a wall limit into the best possible
pen, with proof. It is written for two readers: someone who wants the idea in a minute, and a developer
who wants to understand or change the code. Every number here was produced by running the code; see
[Reproducing the numbers](#reproducing-the-numbers).

## In one minute

The puzzle gives you a meadow, a horse, and a few wooden walls. You place the walls on grass. The horse
then wanders wherever it can. If it can reach the edge of the map, it escapes. If it can't, every tile it
can reach is your pasture, and you score points for them.

Choosing walls by hand is guesswork. Perfect Pasture writes the puzzle down as a set of yes/no questions
("is this tile a wall?", "is this tile in the pasture?") plus rules that tie the answers together, and
hands them to a proven, open-source optimization engine called [HiGHS](https://highs.dev). HiGHS finds the
answer with the highest score **and proves that no other answer scores higher**. Perfect Pasture then
checks that answer again in a completely separate way before showing it.

![Day 317 before and after: 13 walls fence the horse into a 36-point wheat pasture](images/day-317-before-after.png)

_Day 317, a real puzzle. Left: the board. Right: the 13 walls Perfect Pasture places, and the pasture
they enclose (wheat). 36 points, the same optimum the game reports._

## The problem, precisely

**The board is a graph.** Each tile is a node. The horse can move from a tile to:

- each of its 4 neighbors (up, down, left, right) that isn't water, and
- if the tile is a portal, the other portal of the same color (a "portal jump").

Walls are not part of this graph; they remove nodes from it. This is `buildNeighbors` in
[`src/core/board.ts`](../../src/core/board.ts).

**Escaping.** A tile on the outer ring of the board is an _edge tile_. If the horse can reach any edge
tile, it escapes and the pen scores nothing.

**Scoring** ([`src/core/scoring.ts`](../../src/core/scoring.ts)). Every tile the horse can reach scores 1
point, including item and portal tiles and the horse's own tile. Items add a bonus on top:

| Tile         | Points in the pen |
| ------------ | ----------------- |
| Grass/portal | 1                 |
| Cherry       | 1 + 3 = 4         |
| Golden apple | 1 + 10 = 11       |
| Bees         | 1 − 5 = −4        |

**Walls.** You have a budget of _k_ walls. A wall can go only on empty grass, never on water, an item, a
portal, or under the horse (`canWall`). So you can't dodge a bee by walling it; you can only fence it out
with walls on grass around it.

**The question.** Choose at most _k_ grass tiles to wall so that the horse can't reach the edge, and the
tiles it _can_ reach score as much as possible.

## Why the obvious approach fails

The obvious approach is to try every placement and keep the best. The trouble is how many placements
there are. Day 317 has 136 grass tiles the horse can reach and allows 13 walls, which gives about
10<sup>17.7</sup> ways to place them. At a billion placements a second, checking them all would take
about 16 years. The largest real puzzle in the tests, Weekly 19, allows about 10<sup>26.5</sup>.

![Number of wall placements for each of the 12 real puzzles, from 10^7 to 10^26.5](images/search-space.svg)

Only the smallest puzzle, Day 330 (about 9.5 million placements), is small enough to brute-force easily. The
test suite still uses brute force, but on tiny boards, to check the real solver (see
[How we know it's right](#how-we-know-its-right)).

Greedy shortcuts, such as plugging the narrowest gaps first, are fast but give no guarantee: one wall
moved can change which region is enclosed at all. To _prove_ an answer is best, the solver has to rule out
every alternative without listing them one by one.

## The method, step by step

```mermaid
flowchart LR
    A["Board + wall limit"] --> B["Validate<br/>(validate.ts)"]
    B -- "problems" --> X["Show what to fix"]
    B --> C["Build the model<br/>(model.ts)"]
    C -- "horse can't be fenced in" --> Y["Report: impossible"]
    C --> D["HiGHS in a Web Worker<br/>(runHighs.ts)"]
    D --> E["Decode walls"]
    E --> F["Prune useless walls"]
    F --> G["Flood-fill check<br/>(evaluate.ts)"]
    G -- "leaks" --> Z["Internal error:<br/>never shown as an answer"]
    G --> H["Walls, pen, score,<br/>proven optimal or bound"]
```

The model is a **mixed-integer linear program (MILP)**: a list of variables, some of which must be whole
numbers (here, 0 or 1), linear constraints on them, and a linear score to maximize. MILP solvers are
built to search spaces like the one above without listing them. The model is built in
[`src/solver/model.ts`](../../src/solver/model.ts).

### 1. Prune tiles that can't matter

Before building anything, a flood fill from the horse finds every tile it could reach **with no walls at
all**. Adding walls only ever shrinks that set, so tiles outside it can never be in the pen, and a wall
outside it could never block anything. Only reachable tiles get variables. On Weekly 19 this drops 78 of
571 passable tiles; on most daily puzzles every tile is reachable, and the real savings come from the
next two rules.

- Edge tiles get no "in the pen" variable: they can never be inside.
- A tile next to an edge tile that can't hold a wall (say, a cherry on the edge) can never be inside
  either, because nothing could stop the horse stepping out. Its variable is fixed to 0. If that tile is
  the horse's own, the model reports "impossible" without calling the solver.

### 2. Variables

For every reachable tile _v_:

| Variable  | Values | Meaning                         | Exists for                                |
| --------- | ------ | ------------------------------- | ----------------------------------------- |
| `r_v`     | 0 or 1 | _v_ is in the pen               | reachable tiles not on the edge           |
| `w_v`     | 0 or 1 | a wall is built on _v_          | reachable empty grass, not under horse    |
| `f_{u→v}` | ≥ 0    | "flow" along the move _u_ → _v_ | every move between two possible pen tiles |

### 3. Constraints, and what each one prevents

| Constraint                                 | In words                                                     | Without it, the solver could…                       |
| ------------------------------------------ | ------------------------------------------------------------ | --------------------------------------------------- |
| `r_horse = 1`                              | The horse is in its own pen.                                 | …score an empty pen, or a pen somewhere else.       |
| `r_v + w_v ≤ 1`                            | A wall tile isn't pasture.                                   | …build a wall and also count the tile it stands on. |
| `r_u ≤ r_v + w_v` for every move _u_ → _v_ | From inside the pen, every move leads inside or into a wall. | …leave a gap the horse walks straight through.      |
| `Σ w_v ≤ k`                                | Wall budget.                                                 | …use more walls than the puzzle allows.             |
| Flow constraints (below)                   | The pen is one region connected to the horse.                | …count sealed-off pockets the horse can't reach.    |

The third row, **closure**, does most of the work, and portal jumps are moves like any other. If a portal
is in the pen, its partner must be in the pen or be a wall. A portal can never be a wall, so in practice
its partner joins the pen.

### 4. Why connectivity needs the flow constraint

Closure says "nothing inside can step outside". It does **not** say "everything inside can be reached
from the horse". A region sealed off by water and walls also satisfies closure, even if the horse is
nowhere near it. Without a connectivity rule, the solver happily counts such pockets.

Here is a small board that shows it. The horse is in a 2-tile room on the left. Two golden apples sit in
a room on the right. The only way between them runs through a portal whose partner opens onto a field
with three exits to the edge. The puzzle allows 2 walls.

![Left: without the flow constraint, the solver walls both sides of the portal and counts the apple room it can't reach, claiming 24. Right: the true best is 2.](images/sealed-pocket-tiny.png)

Without the flow constraint, the solver walls both sides of the portal and marks the apple room as
pasture: closure holds everywhere, and it claims **24** points. But the horse can't reach those apples
(crossed out). The true best with 2 walls is **2**: the horse's room alone, sealed with one wall. The
apples would need the field's three exits walled, which is one wall too many.

This isn't only a constructed corner case. On 11 of the 12 real puzzles, leaving out the flow constraint
happens to give the right score. On **Gridlock** it doesn't: the model claims **263**, one point more
than possible, by counting a single grass tile that one of its walls seals off from the horse. The real
optimum is **262**, which is what the game reports.

![Gridlock without the flow constraint claims 263 by counting one sealed-off tile; with it, 262](images/sealed-pocket-gridlock.png)

**How the flow constraint works.** Picture the horse as a spring that sends one unit of water to every
tile in the pen. Water may only run along moves between two pen tiles. Every pen tile must keep exactly
one unit. A tile can only receive water if there is a path of pen tiles from the horse to it, so every
pen tile is reachable. In the model:

- capacity: `f_{u→v} ≤ M · r_u` and `f_{u→v} ≤ M · r_v`, so water only flows between pen tiles. `M` is
  the number of possible pen tiles minus one: no move ever needs to carry more than that.
- balance at the horse: it sends out one unit for every other pen tile, `outflow − inflow = Σ r_v`.
- balance elsewhere: each pen tile keeps one unit, `inflow − outflow = r_v`. Tiles outside the pen
  (`r_v = 0`) pass everything through, and with zero capacity they have nothing to pass.

This is a standard "single-commodity flow" formulation of connectivity. The flow variables are ordinary
fractional numbers, so they add little difficulty for the solver.

### 5. The objective, and why the tiny wall penalty can't change the best score

The solver maximizes

```text
Σ value(v) · r_v  −  ε · Σ w_v        with  ε = 1 / (2(k + 1))
```

The first part is the pen's score. The second is a tiny cost per wall, so that among pens with the same
score the solver prefers fewer walls. It can never trade away a point of score:

- Scores are whole numbers, so two different scores differ by at least 1.
- Even using all _k_ walls costs at most `k · ε = k / (2(k + 1))`, which is always less than ½ (for
  13 walls, 0.4643).
- So a pen that scores 1 more always has a higher objective, whatever walls either pen uses.

The same argument lets the solver stop early. HiGHS is told to stop once its best answer is within 0.49
of its proven upper bound (`mip_abs_gap: 0.49` in [`runHighs.ts`](../../src/solver/runHighs.ts)). At that
point no answer can score a whole point more, so the best **score** is already proven. The answer might
not yet use the fewest walls, which is why step 7 prunes them.

### 6. What HiGHS does, in simple terms

HiGHS solves MILPs by **branch and bound**:

```mermaid
flowchart TD
    A["Relax: allow r and w to be any number from 0 to 1"] --> B
    B["Solve the relaxed problem<br/>(fast linear programming)"]
    B --> C{"Its score is no better than<br/>the best real pen found so far?"}
    C -- "yes" --> D["Discard this branch:<br/>nothing in it can win"]
    C -- "no" --> E{"Are all r and w<br/>whole numbers?"}
    E -- "yes" --> F["A real pen: new best so far"]
    E -- "no" --> G["Branch: pick a fractional variable,<br/>try it at 0 and at 1"]
    G --> B
```

- **Bounds.** If walls could be "half built", the problem becomes a plain linear program, which is fast
  to solve exactly. Its score is an upper bound: allowing more freedom can't make the best answer worse.
- **Branching.** When the relaxed answer says "this tile is 0.4 of a wall", HiGHS splits the problem into
  two: one where it's a wall and one where it isn't, and solves each relaxation.
- **Pruning.** Any branch whose upper bound is no better than a real pen already found is thrown away
  unsolved. This is what lets it skip almost all of those 10<sup>17</sup> placements.
- **Proof.** When the best real pen found equals the best bound left anywhere in the tree, no better
  pen exists. That is the "Optimal ✓" in the app.

HiGHS also simplifies the model first (presolve), adds extra valid inequalities that tighten the bounds
(cuts), and runs heuristics to find good pens early. None of that changes the guarantee.

**If time runs out** (10 seconds by default, adjustable from 1 to 120), the app shows the best pen found
and HiGHS's proven bound, converted back to points (`scoreUpperBound` in `model.ts`): "The best possible
is at most _N_". It never presents an unproven answer as optimal.

HiGHS runs in a [Web Worker](https://developer.mozilla.org/docs/Web/API/Web_Workers_API) (a background
thread in the browser), so the page stays responsive, progress streams back, and Cancel simply stops the
worker ([`client.ts`](../../src/solver/client.ts), [`highs.worker.ts`](../../src/solver/highs.worker.ts)).

### 7. Prune walls, then verify independently

[`pipeline.ts`](../../src/solver/pipeline.ts) finishes the job without trusting the model:

1. **Decode** the walls from the solution (`w_v > 0.5`).
2. **Prune.** Try removing each wall. If the horse is still enclosed and the score doesn't drop, the
   wall goes. Because of the early stop in step 5, this is what guarantees no useless walls.
3. **Verify.** Play the walls out on the board with a plain flood fill from the horse
   ([`evaluate.ts`](../../src/core/evaluate.ts)), which knows nothing about the model. The score shown is
   the flood fill's score, not the solver's. If the horse escapes, that's a bug, and the app raises an
   error instead of showing a pen that leaks.

## Worked example: Day 330

Day 330 is the smallest real puzzle in the tests: 11 × 11 tiles, 6 walls allowed, official optimum 28.

![Day 330 in three steps: the board; the 45 grass tiles that could take a wall; the solved pen scoring 28](images/day-330-steps.png)

1. **Read the board.** 121 tiles, 65 of them passable (not water). The horse can reach all 65, so
   nothing is pruned by reachability.
2. **Count the choices.** 45 of those tiles are empty grass and could take a wall. Brute force would
   check every set of up to 6 of them: 9,531,040 placements.
3. **Build the model.** 293 variables (64 "in the pen", 45 "wall", 184 flow) and 662 constraints:

   | Constraint group | Count |
   | ---------------- | ----- |
   | Wall isn't pen   | 44    |
   | Closure          | 185   |
   | Wall budget      | 1     |
   | Flow capacity    | 368   |
   | Flow balance     | 64    |

   There are 64 pen variables, not 65, because one passable tile, (3, 10) at the bottom, is on the edge.

4. **Solve.** HiGHS returns status "optimal" with 6 walls, at (column, row), counting from 0 at the top
   left: (3, 1), (7, 2), (8, 6), (9, 6), (2, 8), (3, 9).
5. **Prune.** None of the 6 can be removed without letting the horse out or losing points.
6. **Verify.** The flood fill confirms the horse is enclosed, with 37 tiles in the pen: 2 cherries and
   3 bee tiles. Score: 37 + 2 × 3 − 3 × 5 = **28**, the game's optimum.

The pen includes 3 bee tiles (−4 each). Fencing them out would cost walls that are worth more spent
elsewhere. That is exactly the kind of trade-off that is hard to see by hand.

## How we know it's right

Four independent kinds of evidence, all in [`tests/`](../../tests/README.md) and all run by `npm test`
and by CI on every push:

1. **Brute force on random boards** ([`tests/solver/solver.test.ts`](../../tests/solver/solver.test.ts)).
   200 random 5–6 × 5–6 boards with water, cherries, apples, bees and (on about half) a portal pair, with
   wall limits from 0 to 5. 9 boards come out invalid (for example, both portals landed on the same tile)
   and are skipped. On the other **191, the solver agrees with brute force every time**: 112 solved to
   exactly the brute-force score, proven optimal, and 79 correctly reported as impossible. The referee
   ([`tests/helpers/bruteForce.ts`](../../tests/helpers/bruteForce.ts)) tries every set of walls and shares
   only the board helpers and the flood fill with the solver, never the model.
2. **Every answer is audited.** Walls only on empty grass and within the limit; the horse doesn't
   escape; the score, recomputed independently, matches; and removing any single wall either frees the
   horse or lowers the score.
3. **Rule tests** on hand-made boards: enclosing with the walls available, bees that can't be walled,
   excluding a bee when that scores more, portals that lead outside, many portal colors at once, too few
   walls, and invalid boards.
4. **12 real puzzles.** Each is read from its screenshot, solved, and must be **proven optimal at the
   game's official score** (from Day 330's 28 up to Gridlock's 262). All 12 pass. Each solves in a few
   seconds or less.

The tests run the same model, HiGHS runner and pipeline as the browser
([`tests/helpers/solve.ts`](../../tests/helpers/solve.ts)); only the Web Worker wrapper differs.

## Limits and possible improvements

- **Worst case is exponential.** MILP is NP-hard in general, so there's no promise of speed on every
  board. Real puzzles so far solve in seconds; a much larger or more open board could hit the time limit,
  in which case the app says how far from optimal the answer could be.
- **The connectivity formulation is simple, not the tightest.** Big-M flow constraints give weak bounds
  in the relaxation. Adding connectivity cuts only when a solution violates them, or a multi-commodity
  formulation, could tighten the bounds. Whether that's faster here is untested.
- **One solve per board.** The model is rebuilt and solved from scratch on every click. Reusing the last
  answer as a starting point when only the wall limit changes is an easy future win.
- **Scoring is hard-coded** to the current game rules (`ITEM_BONUS` in `scoring.ts`). A new item type
  needs a tile kind, a score, a sprite, and a recognizer rule.
- **Placed walls aren't modeled.** Mid-game boards with walls already placed can't be entered yet.

## Code map

| File                                                             | What it does                                                     |
| ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| [`src/core/board.ts`](../../src/core/board.ts)                   | Board model, move graph (`buildNeighbors`), edge test, `canWall` |
| [`src/core/scoring.ts`](../../src/core/scoring.ts)               | Tile and item points                                             |
| [`src/core/evaluate.ts`](../../src/core/evaluate.ts)             | Independent flood fill: plays walls out and scores the pen       |
| [`src/core/validate.ts`](../../src/core/validate.ts)             | Board checks before solving (horse, portal pairs, …)             |
| [`src/solver/model.ts`](../../src/solver/model.ts)               | Builds the MILP: pruning, variables, constraints, objective, ε   |
| [`src/solver/runHighs.ts`](../../src/solver/runHighs.ts)         | Runs HiGHS: options, stopping gap, progress, outcome             |
| [`src/solver/pipeline.ts`](../../src/solver/pipeline.ts)         | Validate → model → decode → prune → verify                       |
| [`src/solver/highs.worker.ts`](../../src/solver/highs.worker.ts) | Web Worker that loads HiGHS (WebAssembly) and solves             |
| [`src/solver/client.ts`](../../src/solver/client.ts)             | Main-thread API: start, progress, cancel                         |
| [`tests/solver/`](../../tests/solver)                            | Model tests, rule tests, brute-force cross-check                 |

To change the model, start in `model.ts`: its header comment lists every variable and constraint. Run
`npm test` after any change; the brute-force cross-check catches most mistakes within seconds.

## Reproducing the numbers

Every number on this page is in [`docs/data/numbers.json`](../data/numbers.json), produced together with
the images by:

```bash
npm run docs:images
```

See [CONTRIBUTING.md](../../CONTRIBUTING.md#docs-images) for what that script needs.
