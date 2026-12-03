import type { TimeSignature } from "./types";

export const DEFAULT_TIME_SIGNATURE: TimeSignature = {
  beatsPerBar: 4,
  beatUnit: 4,
};

export const TIME_SIGNATURE_PRESETS: readonly TimeSignature[] = [
  { beatsPerBar: 2, beatUnit: 4 },
  { beatsPerBar: 3, beatUnit: 4 },
  { beatsPerBar: 4, beatUnit: 4 },
  { beatsPerBar: 5, beatUnit: 4 },
  { beatsPerBar: 6, beatUnit: 8 },
  { beatsPerBar: 7, beatUnit: 8 },
  { beatsPerBar: 9, beatUnit: 8 },
  { beatsPerBar: 12, beatUnit: 8 },
];

export function formatTimeSignature(timeSignature: TimeSignature): string {
  return `${timeSignature.beatsPerBar}/${timeSignature.beatUnit}`;
}
