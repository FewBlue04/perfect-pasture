// Web Worker: runs one HiGHS solve off the main thread and streams progress.
import highsLoader from "highs";
import wasmUrl from "highs/runtime?url";
import type { PenModel } from "./model";
import { runPenModel, type HighsOutcome, type HighsProgress } from "./runHighs";

/** Message from the page: the model to solve and the time limit. */
export type WorkerRequest = { model: PenModel; timeLimitSec: number };
/** Messages back to the page: progress updates, then exactly one `done` or `error`. */
export type WorkerMessage =
  | { type: "progress"; progress: HighsProgress }
  | { type: "done"; outcome: HighsOutcome }
  | { type: "error"; message: string };

const post = (msg: WorkerMessage) => self.postMessage(msg);

self.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  try {
    const highs = await highsLoader({ locateFile: () => wasmUrl });
    const outcome = runPenModel(highs, ev.data.model, ev.data.timeLimitSec, (progress) =>
      post({ type: "progress", progress }),
    );
    post({ type: "done", outcome });
  } catch (e) {
    post({ type: "error", message: e instanceof Error ? e.message : String(e) });
  }
};
