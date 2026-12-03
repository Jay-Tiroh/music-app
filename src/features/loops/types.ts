export interface LoopFile {
  uri: string;
  name: string;
  bars: number;
  durationSeconds?: number;
  /** Leading encoder silence removed from the decoded buffer, in seconds. */
  trimStartSeconds?: number;
  /** Loop playback gain, 0..1. Defaults to 1 for older saved loops. */
  volume?: number;
}

export type LoopLoadStatus =
  "idle" | "copying" | "decoding" | "ready" | "error";
