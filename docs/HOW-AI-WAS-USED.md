# How AI was used

I built Perfect Pasture with Claude (Anthropic's AI model; mostly Claude Opus 5.5, with some Claude Sonnet
5.5), working through Claude Code in VS Code. This
page explains how that worked: what I decided, what Claude did, and how I made sure the result is
correct. Every commit from the fork onward (`b7e8d59` and later) carries a `Co-Authored-By: Claude`
trailer, so the history shows exactly where AI was involved.

— Matthew Dietsch ([@FewBlue04](https://github.com/FewBlue04))

## The short version

I led the project end to end. I defined the vision and priorities and set the scope and order of every
phase. I chose the name, the stack and the hosting, and made every product and design decision: desktop
first, keeping the original's upload → check → solve flow, the wheat-filled pasture, and what to defer. I
sourced the real-world test data that became the project's ground truth (12 daily puzzles with their wall
limits and official optimal scores), caught a game detail the AI had missed (a ninth portal color),
reviewed and approved each phase and the design mockup before it was built, and decided what shipped.
Claude did the auditing, planning drafts, coding, testing and documentation under my direction.

## How I ran it

I treated Claude like a fast engineer who needs a clear brief and whose work gets checked, not like an
oracle.

1. **Audit before any code.** I started from Yigit Polat's
   [enclose-horse-solver](https://github.com/dyigitpolat/enclose-horse-solver). Before changing anything,
   I had Claude read the whole codebase in a read-only planning mode and write an audit and a phased plan.
   Nothing changed until I approved it.
2. **Phases with explicit go-aheads.** The work was split into phases (foundations, solver, map editor,
   screenshot reader, redesign, repo audit, launch). Each started only when I said so, and each ended with
   automated checks, a test in a real browser, a commit, and a summary for me to review.
3. **Ground truth from the real game.** AI can write code that looks right and isn't. So the main test
   isn't "does the code agree with itself" but "does it agree with the game". I collected 12 real puzzles
   with their wall limits and the optimal scores the game itself reports. Those became the end-to-end
   test that every change has to pass.
4. **Verify, don't trust.** The solver is cross-checked against brute force, every answer is re-checked
   by an independent flood fill, and CI runs the full check suite on every push. Details below.

## Decisions I made

**At plan approval:**

- **Name:** Perfect Pasture.
- **Stack:** Vite, TypeScript and Preact, with GitHub Pages hosting.
- **Solver engine:** HiGHS. The original used GLPK, which is GPL-licensed and incompatible with releasing
  the project under MIT.
- **Delete the Python.** The duplicate Python implementation had drifted from the JavaScript, so it went
  in favor of one source of truth.
- **Scoring:** each tile scores 1, plus each item's bonus (cherry +3, golden apple +10, bees −5).

**During the build:**

- **The order of phases.** Correctness of the solver came before the editor, and the editor before the new
  screenshot reader.
- **Design direction:** a warm pasture look, desktop first, the original creator's three-step flow kept,
  the solved pen filled with wheat, and walls shown immediately. Claude built a design mockup, and I
  approved it before any of it was implemented.
- **Scope.** I cut or deferred features to keep the project tight: walls drawn on your own screenshot, an
  in-app explainer, sharing, spoiler-free results, and a phone layout.
- **Credit.** Clear credit to the original project everywhere: LICENSE keeps his copyright line, his
  commits are preserved at the bottom of the history, and the app's footer names him.
- **Repo audit.** Before launch I had Claude audit the whole repository against industry practice, then
  approved a prioritized fix list. That included one deliberate exception to "never rewrite history":
  re-authoring my own commits so they link to my GitHub profile, done in a way that kept every one of Yigit
  Polat's commit IDs unchanged. I also asked for fixes to two bugs the audit surfaced.

## Things I caught

- **A ninth portal color.** The AI's palette had eight portal colors. I noticed the game has nine (lime
  and mint green are different colors). The palette was re-measured from a real screenshot, and a test now
  checks all nine, including lime against green, which are only 26° of hue apart.
- **The wall-preview cursor.** A grey translucent block in some screenshots looked like a placed wall. I
  identified it as the game's wall-placement preview under the mouse pointer, which sits over grass. The
  reader now treats it as grass, and three of the real test puzzles include it.
- **Real-world test data.** The 12 puzzles, wall limits and official scores came from me playing the game.
  They exposed how weak the original reader was: read straight from the screenshot, only 2 of the 12
  reached the game's optimal score. With the new reader, all 12 do.

## What Claude did

Under that direction, Claude:

- audited the inherited code and drafted the plans I approved;
- wrote and refactored the code: the MILP model on HiGHS, the screenshot reader, the editor, and the
  redesigned interface;
- wrote the tests, including the brute-force referee and the real-puzzle suite;
- drove a real headless browser to test each phase end to end;
- drafted the documentation, including this page, the README and the explainers, for my review.

## How the result is verified

AI-written code is only as credible as its checks. These are all in [`tests/`](../tests/README.md) and
run on every push:

- **Brute force.** On 200 random small boards with water, items and portals, the solver must find exactly
  the score that trying every possible wall placement finds. 9 boards are invalid and skipped; on the
  other 191 it agrees every time.
- **Independent re-check.** Every answer is played out with a plain flood fill that shares no code with
  the optimization model. A pen that leaks is treated as a bug, never shown as a result.
- **The real game.** All 12 real puzzles are read from their screenshots and solved, proven optimal, to
  exactly the score the game reports.
- **Robustness.** Each real screenshot must also read identically at 75% and 50% size and after JPEG
  compression.
- **CI.** Typecheck, lint, format check, all 390 tests, and a production build run on every push. The
  site only deploys when they pass.

The [solver](solver/README.md) and [recognizer](recognizer/README.md) explainers go through each of these
with real numbers.

## Why this way

AI made the build fast. The judgment stayed with me: what to build, in what order, what "correct" means,
and whether the result meets it. The parts that make the project trustworthy, such as real ground truth
from the game, an independent referee, and checks on every push, are the parts I insisted on from the
start.
