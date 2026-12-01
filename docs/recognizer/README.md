# How a screenshot becomes a board

This explains the screenshot reader: the part of Perfect Pasture that looks at a picture of an
enclose.horse puzzle and works out which tile is water, which is grass, where the horse is, and which
portals belong together. It is written for a reader who wants the idea in a minute and for a developer who
wants to change the code. Every number here was produced by running the code; see
[Reproducing the numbers](#reproducing-the-numbers).

## In one minute

You upload a screenshot. Perfect Pasture finds the grid of tiles in it, looks at the colors inside each
tile, and decides what the tile is: water is navy, the horse is white, golden apples are gold and round,
portals are tall colored ovals, and so on. The result is a board you can check and edit before solving.

There's no machine learning. The game is pixel art with a small, fixed set of colors, so a few measured
colors and shapes are enough, and every decision can be explained. When the reader isn't sure about a
tile, it says so: the tile gets an amber outline in the editor for you to check.

![A real Day 317 screenshot next to the 13 × 13 board read from it](images/screenshot-to-board.png)

_Left: a real screenshot of Day 317. Right: the board the reader produced, drawn by the app._

## The problem, precisely

**Input:** an image, cropped to the puzzle board, of any size. The 12 real screenshots in the tests have
tiles from 59 to 128 pixels wide, and the reader must also cope with shrunk and JPEG-compressed copies.

**Output:** a board ([`src/core/board.ts`](../../src/core/board.ts)):

- its width and height in tiles (5 to 45 on each side);
- each tile's kind: grass, water, cherry, golden apple, bees, or portal with one of 9 colors;
- the horse's position;
- a list of tiles the reader isn't sure about.

**Things that make it harder:**

- The game draws a translucent grey "wall preview" under the mouse pointer. It hides the tile below
  (always grass) and must not be read as something else.
- Portal colors can be close: lime and green are only 26° apart in hue.
- A yellow portal and a golden apple are both bright yellow; a red portal and a cherry are both red.
- Shrinking or compressing a screenshot blurs the thin grid lines and shifts colors slightly.

## Why the obvious approaches fail

- **Assume a tile size.** Tile size depends on the screen and the board: 59 px on Gridlock, 128 px on
  Day 333, and half that after shrinking. The grid has to be measured from each image.
- **Take the grid that matches the lines best.** A grid twice as coarse also lands on real lines (every
  other one). In **13 of 36 cases** (12 puzzles × 3 sizes), a coarser grid scored at least as high as the
  true one. Picking the top scorer would read a 20 × 18 board as 10 × 9.
- **"The brightest tile is the horse."** That's what the original reader did. Apples and portals are
  bright too. The reader now looks for _white_ specifically, and flags the board if two tiles look white.
- **One color per tile kind.** A yellow portal and an apple share a color; what differs is the shape.
  So the reader measures shape as well.

## The method, step by step

```mermaid
flowchart LR
    A["Screenshot file"] --> B["Decode in the browser<br/>(readScreenshot.ts)"]
    B --> C["1. Find the grid<br/>(grid.ts)"]
    C -- "no grid stands out" --> X["Ask for a screenshot<br/>cropped to the board"]
    C --> D["2. Measure and classify<br/>each tile (classify.ts)"]
    D --> E["3. Portal colors, horse,<br/>flags (index.ts)"]
    E --> F["Board + tiles to double-check"]
    F --> G["Editor: amber outlines<br/>on flagged tiles"]
```

The screenshot is decoded with the browser's own image loader and read from a canvas
([`src/app/readScreenshot.ts`](../../src/app/readScreenshot.ts)). It never leaves your computer. The
reader itself ([`src/recognize/`](../../src/recognize)) is plain TypeScript working on an array of RGBA
pixels, so the tests run it in Node on the same fixture files.

### 1. Find the grid

**Grid-line profiles.** The game draws a thin, slightly lighter line between tiles across the whole board.
For every column of pixels, the reader measures how much brighter it is than the pixels 2 px to either side,
and averages that down the image (`lineProfile` in [`grid.ts`](../../src/recognize/grid.ts)). The same is
done for rows. Each pixel's contribution is capped, so a few high-contrast sprite edges can't outweigh a
faint line. Grid lines show up as regular peaks:

![Line-strength profile across the columns of the Day 317 screenshot: 14 regular peaks, matched by the fitted grid](images/line-profile.svg)

**Fitting a comb.** For each possible tile count from 5 to 45, the reader slides an evenly spaced "comb"
of lines over the profile, trying tile sizes within ±3% of an even split and every offset across the
leftover margin (`fitAxis`). A comb's score is the strength of its **weaker lines** (the 20th percentile),
not the average. The true grid has a line at every tooth; a comb that happens to hit a few strong sprite
edges misses elsewhere and scores low. Tiles are square, so rows must use the same tile size within 3%.

**Choosing the grid.** Every candidate gets a score. Most match nothing and form the noise level (the
median). The reader keeps the grids that clearly stand out, scoring at least
`max(2.5 × noise, 0.25 × top score)`, and takes the **finest** of them:

![Every candidate grid for the Day 336 screenshot: 10 columns and 20 columns both stand out; the reader picks 20](images/grid-candidates.svg)

Why the finest? The coarse grids that stand out land on real lines too: in Day 336 above, the 10-column
grid uses every other line of the true 20-column grid and scores just as high. Blur from shrinking can even
push a coarse grid ahead. A grid _finer_ than the true one is different: half its lines fall in the middle
of tiles, where there are no lines, and its weak-line score collapses. Across all 36 cases, the best
finer-than-true grid reached only 2.94× noise, and at most 58% of the threshold; the true grid always
scored at least 8.3× noise. "Finest grid that stands out" is therefore safe in both directions.

### 2. Measure and classify each tile

**Measuring** (`measureCell` in [`classify.ts`](../../src/recognize/classify.ts)). The reader samples
about 48 × 48 pixels from the inner 80% of each tile, skipping the border where grid lines and neighbors
bleed in. Each pixel is converted to hue, saturation and brightness and counted into color families:

| Family    | Rule (hue, saturation, brightness)       | Found in                  |
| --------- | ---------------------------------------- | ------------------------- |
| water     | blue (180–250°), saturated, darkish      | water                     |
| white     | R, G and B all ≥ 225                     | the horse                 |
| black     | brightness ≤ 16%                         | bee stripes               |
| dark red  | red (335–15°), saturated, mid brightness | cherries                  |
| yellow    | 35–70°, saturated, bright                | golden apples             |
| wing      | pale cyan (170–195°), bright             | bee wings                 |
| teal-grey | 150–200°, low saturation, mid brightness | the wall-preview cursor   |
| vivid     | saturated and bright, not white          | portals, apples, cherries |

For the vivid pixels it also measures **shape**: the width and height of the area they cover (trimming the
outer 5% to ignore sparkles), and their average hue.

Here is one real tile of each kind from the Day 317 screenshot, with its deciding measurements:

![One real tile of each kind with its measured features: grass, water, horse, cherry, golden apple, bee, portal, wall preview](images/tile-gallery.png)

**Classifying** (`classifyCell`). A short list of rules, checked in order. The order matters: each rule
only has to separate its kind from the kinds below it.

```mermaid
flowchart TD
    A["Tile features"] --> B{"teal-grey > 35%?"}
    B -- "yes" --> G1["grass (under the wall preview)"]
    B -- "no" --> C{"water > 40%?"}
    C -- "yes" --> W["water"]
    C -- "no" --> D{"wing > 2% and black > 2%?"}
    D -- "yes" --> BE["bees"]
    D -- "no" --> E{"vivid > 12%, tall oval:<br/>width/height 0.35–0.8,<br/>height > 50% of tile?"}
    E -- "yes" --> P["portal"]
    E -- "no" --> F{"yellow > 15% and round:<br/>width/height ≥ 0.8?"}
    F -- "yes" --> AP["golden apple"]
    F -- "no" --> H{"dark red > 8%?"}
    H -- "yes" --> CH["cherry"]
    H -- "no" --> G2["grass"]
```

The shape test is what separates look-alikes. Medians measured over all 12 real puzzles:

| Kind         | Tiles | Deciding measurements (median)                                |
| ------------ | ----- | ------------------------------------------------------------- |
| Water        | 1,254 | 94% water-blue                                                |
| Horse        | 12    | 42% white                                                     |
| Cherry       | 24    | 30% dark red; vivid area 2.64× wider than tall (two cherries) |
| Golden apple | 24    | 51% gold; vivid area 1.21 wide : 1 tall (round)               |
| Bees         | 36    | 7% wing, 7% black                                             |
| Portal       | 38    | 48% vivid; 0.61 wide : 1 tall; 69% of the tile's height       |
| Wall preview | 3     | 99% teal-grey                                                 |
| Grass        | 2,341 | 0% of every family above                                      |

A yellow portal fails the apple rule because it's tall, not round; a red portal is caught by the portal
rule before the cherry rule ever runs.

**Confidence.** Each rule also reports how clearly the tile passed it: 0 right at the threshold, rising to
1 at twice the threshold (for portals, also how far the shape is inside its limits; for grass, 1 minus 5×
its vivid fraction). In the 12 real screenshots, every tile except the horse's (which is handled
separately) scores the maximum, 1.0. Anything below 0.25 is flagged for review.

### 3. Portal colors, the horse, and confidence flags

**Portal hue matching** ([`index.ts`](../../src/recognize/index.ts)). Each portal takes the nearest of the
game's 9 portal colors, measured from a real screenshot and stored in
[`src/core/portals.ts`](../../src/core/portals.ts). Hue is an angle, so "nearest" wraps around: red at 350°
is 10° from 0°. Across 56 portals in the test screenshots, every measured hue lands within **2.3°** of its
color. The closest pair of colors, lime and green, is 26° apart, so the reader flags a portal more than
10° from every color as unfamiliar or misread.

![Measured hue of all 56 portals in the test screenshots, each close to one of the 9 palette hues](images/portal-hues.svg)

**The horse.** The tile with the most white, if it is at least 10% white. Its tile becomes grass with the
horse on it. If another tile is also that white, both are flagged, because the reader can't be sure which
is the horse.

**Flags.** A tile is added to the "double-check" list if:

- its confidence is below 0.25;
- it's a portal whose hue is more than 10° from every palette color; or
- it's a portal whose color appears on 1 tile, or on 3 or more (portals come in pairs).

The editor outlines flagged tiles in dashed amber and counts them in the "Ready to solve" checklist. A
flag disappears once you change that tile. The editor also has **Compare with screenshot**, which lays the
original image over the board so any misread tile stands out.

## Worked example: Day 317

1. **Input:** a 1672 × 1676 px screenshot.
2. **Grid:** 35 candidate grids are scored. Only one stands out: 13 × 13, at 30.8× the noise level, with
   127.7 px tiles. Its comb lines sit on the profile's peaks (the orange marks in the profile chart above).
3. **Tiles:** 169 tiles are measured and classified, including two cherries, two apples, three bee tiles,
   and the wall preview the screenshot happens to show (read as grass).
4. **Portals:** four portal tiles, two dark blue and two light blue: two complete pairs.
5. **Horse and flags:** one clearly white tile; no tile below full confidence; nothing flagged.
6. **Result:** exactly the expected board in
   [`tests/fixtures/maps/expected/day-317.json`](../../tests/fixtures/maps/expected/day-317.json), which
   then solves to 36, the game's official optimum.

## How we know it's right

All in [`tests/recognize/`](../../tests/recognize), run by `npm test` and by CI on every push:

1. **12 real puzzles, end to end** ([`maps.test.ts`](../../tests/recognize/maps.test.ts)). Each
   screenshot must read as exactly the expected board, with no flagged tiles, and then solve to the
   game's official optimal score, proven. All 12 pass. (The original reader managed 2 of the 12.)
2. **Robustness: 48 more reads.** Every puzzle is read again at 75% size, at 50% size, after JPEG
   compression at quality 70, and at 50% size plus JPEG. All 48 must give the identical board.
3. **Grid size** ([`grid.test.ts`](../../tests/recognize/grid.test.ts)). The tile count, checked by eye
   for each screenshot, must be found at full, 75% and 50% size.
4. **All 9 portal colors.** A reference board with one pair of every color, including lime and green, must
   read every pair with the right color and nothing flagged.
5. **The original project's screenshots**
   ([`original-fixtures.test.ts`](../../tests/recognize/original-fixtures.test.ts)). Distorted versions
   (JPEG quality 20, half size, hue shifted ±20°, low saturation, high contrast, combinations) must read
   exactly like the undistorted image. Variants that crop through the middle of tiles are skipped until
   uncropped screenshots are supported.

The expected boards were produced by this reader, so on their own they would only prove consistency. What
makes them ground truth is the score: each one solves to the optimum the game itself reports, which a
misread tile would usually change.

## Limits and possible improvements

- **Screenshots must be cropped to the board.** The grid fit assumes the board fills the image, give or
  take a small margin. A full-screen screenshot with the game's interface around it isn't supported yet.
  Finding the board's bounding box first (it's a large, regular region of grass and water) is the natural
  next step.
- **Walls already placed aren't recognized**, so mid-game screenshots don't work.
- **The thresholds are hand-tuned** on 12 real puzzles plus the original project's screenshots. A new item
  type, a new portal color, or a change to the game's art would need a new rule. With many more labeled
  screenshots, the thresholds could be fitted automatically.
- **Two pairs of the same color** would be flagged (four tiles of one color), not paired automatically.
- **When in doubt, it asks.** Anything the reader can't read cleanly is outlined for you, and the editor
  can fix any tile in one click.

## Code map

| File                                                           | What it does                                                           |
| -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [`src/app/readScreenshot.ts`](../../src/app/readScreenshot.ts) | Decodes the file in the browser and calls the reader                   |
| [`src/recognize/index.ts`](../../src/recognize/index.ts)       | `recognize`: grid → tiles → portal colors, horse, flags                |
| [`src/recognize/grid.ts`](../../src/recognize/grid.ts)         | Line profiles, comb fitting, choosing the grid                         |
| [`src/recognize/classify.ts`](../../src/recognize/classify.ts) | Color families and shape per tile; classification rules; confidence    |
| [`src/recognize/image.ts`](../../src/recognize/image.ts)       | RGBA image type and luminance                                          |
| [`src/core/portals.ts`](../../src/core/portals.ts)             | The 9 measured portal colors and hue distance                          |
| [`src/editor/state.ts`](../../src/editor/state.ts)             | Which flagged tiles are still unchanged (`stillUncertain`)             |
| [`tests/recognize/`](../../tests/recognize)                    | Real puzzles, robustness, grid sizes, portal colors, original fixtures |

To change a rule, edit the thresholds at the top of `classifyCell`. Each has a comment saying what it
measures. Then run `npm test`: the real-puzzle tests catch regressions immediately.

## Reproducing the numbers

Every number on this page is in [`docs/data/numbers.json`](../data/numbers.json), produced together with
the images by:

```bash
npm run docs:images
```

See [CONTRIBUTING.md](../../CONTRIBUTING.md#docs-images) for what that script needs.
