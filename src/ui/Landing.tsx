// The upload screen: drop, choose or paste a screenshot, or start a blank board.
import { useEffect, useRef, useState } from "preact/hooks";
import { StaticBoard } from "../render/StaticBoard";
import { HERO_BOARD, HERO_SCORE, HERO_SOLUTION } from "./heroBoard";

interface Props {
  onImage: (file: File) => void;
  onBlank: () => void;
  busy: boolean;
  error: string | null;
}

/** The landing page. `onImage` receives the chosen screenshot; `onBlank` starts an empty board. */
export function Landing({ onImage, onBlank, busy, error }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  // Paste a screenshot from the clipboard (⌘V / Ctrl+V).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (file) {
        e.preventDefault();
        onImage(file);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [onImage]);

  const pick = (files: FileList | null | undefined) => {
    const file = [...(files ?? [])].find((f) => f.type.startsWith("image/"));
    if (file) onImage(file);
  };

  return (
    <>
      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow">For the daily enclose.horse puzzle</p>
          <h1 class="display">Find the perfect pasture.</h1>
          <p class="lede">
            Upload a screenshot of the puzzle. We read the board, you fix anything we got wrong, and an exact
            solver finds the highest-scoring pen.
          </p>

          <button
            class={`drop-zone ${dragging ? "dragging" : ""}`}
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pick(e.dataTransfer?.files);
            }}
            disabled={busy}
          >
            <svg class="drop-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 16V4" />
              <path d="M7 9l5-5 5 5" />
              <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
            </svg>
            <span class="drop-title">{busy ? "Reading the board…" : "Drop a screenshot of the board"}</span>
            <span class="drop-sub">or click to choose a file · paste with ⌘V</span>
            <span class="btn btn-primary drop-button">Choose screenshot</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              pick((e.target as HTMLInputElement).files);
              (e.target as HTMLInputElement).value = "";
            }}
          />
          {error && (
            <p class="notice error" role="alert">
              {error}
            </p>
          )}
          <p class="hero-alt">
            No screenshot?{" "}
            <button class="link-button" onClick={onBlank}>
              Build a board by hand
            </button>
          </p>
        </div>

        <figure class="hero-board">
          <div class="hero-board-inner">
            <StaticBoard
              board={HERO_BOARD}
              solution={HERO_SOLUTION}
              maxCell={30}
              reserveBelow={0}
              label="A solved board: wooden walls fence the horse into a wheat pasture"
            />
            <span class="score-chip">
              <strong>{HERO_SCORE}</strong> Optimal ✓
            </span>
          </div>
          <figcaption>A solved pasture: wooden walls, a field of wheat.</figcaption>
        </figure>
      </section>

      <section class="steps">
        <Step n={1} title="Upload" text="A screenshot cropped to the board. PNG or JPG." />
        <Step n={2} title="Check the board" text="Your board appears as tiles. Click any tile to fix it." />
        <Step n={3} title="Solve" text="Enter the wall count. The best pen fills with wheat." />
      </section>
    </>
  );
}

/** One of the three "how it works" cards. */
function Step({ n, title, text }: { n: number; title: string; text: string }) {
  return (
    <div class="card step">
      <span class="step-number">{n}</span>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}
