import { useEffect, useRef, useState } from "preact/hooks";

interface Props {
  onImage: (file: File) => void;
  onBlank: (width: number, height: number) => void;
  busy: boolean;
  error: string | null;
}

export function InputPanel({ onImage, onBlank, busy, error }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [width, setWidth] = useState("13");
  const [height, setHeight] = useState("13");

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
    <div class="input-panel">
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
        <span class="drop-icon">{busy ? "⏳" : "📷"}</span>
        <span class="drop-title">{busy ? "Reading the board…" : "Drop a screenshot of the puzzle"}</span>
        <span class="drop-sub">or click to choose a file, or paste with ⌘V</span>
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
      {error && <p class="status error">{error}</p>}

      <div class="blank-board">
        <span>Or build a board by hand:</span>
        <input
          type="number"
          min="3"
          max="40"
          value={width}
          aria-label="Width"
          onInput={(e) => setWidth((e.target as HTMLInputElement).value)}
        />
        ×
        <input
          type="number"
          min="3"
          max="40"
          value={height}
          aria-label="Height"
          onInput={(e) => setHeight((e.target as HTMLInputElement).value)}
        />
        <button class="btn" onClick={() => onBlank(Number(width) || 13, Number(height) || 13)}>
          Start blank
        </button>
      </div>
    </div>
  );
}
