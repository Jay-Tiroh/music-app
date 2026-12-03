export interface LoopFile {
  uri: string;
  name: string;
  bars: number;
  durationSeconds?: number;
  /** Leading encoder silence removed from the decoded buffer, in seconds. */
  trimStartSeconds?: number;
}

export type LoopLoadStatus =
  "idle" | "copying" | "decoding" | "ready" | "error";
