import type { Mode } from "@/features/progression/types";

import type { Quality } from "./types";

export type Accidental = "sharp" | "flat";
export type NotationStyle = "names" | "numbers" | "solfa";

// Movable-do solfa defaults. The accidentals are intentionally non-standard
// (mo/zi/to instead of ri/si/li) and are fully user-editable in settings.
export const DEFAULT_SOLFA_LABELS: readonly string[] = [
  "do",
  "di",
  "re",
  "mo",
  "mi",
  "fa",
  "fi",
  "so",
  "zi",
  "la",
  "to",
  "ti",
];

export const NASHVILLE_SHARP: readonly string[] = [
  "1",
  "#1",
  "2",
  "#2",
  "3",
  "4",
  "#4",
  "5",
  "#5",
  "6",
  "#6",
  "7",
];

export const NASHVILLE_FLAT: readonly string[] = [
  "1",
  "b2",
  "2",
  "b3",
  "3",
  "4",
  "b5",
  "5",
  "b6",
  "6",
  "b7",
  "7",
];

export const NOTE_NAMES_SHARP: readonly string[] = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

export const NOTE_NAMES_FLAT: readonly string[] = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];

// Diatonic slots are the seven scale degrees of the key. Anything missing from
// these maps is chromatic and falls back to a major quality in the picker.
export const DIATONIC_QUALITIES: Record<
  Mode,
  Readonly<Partial<Record<number, Quality>>>
> = {
  major: {
    0: "maj",
    2: "min",
    4: "min",
    5: "maj",
    7: "maj",
    9: "min",
    11: "dim",
  },
  minor: {
    0: "min",
    2: "dim",
    3: "maj",
    5: "min",
    7: "min",
    8: "maj",
    10: "maj",
  },
};

export function isDiatonic(mode: Mode, semitone: number): boolean {
  return DIATONIC_QUALITIES[mode][semitone] !== undefined;
}

export function defaultQualityFor(mode: Mode, semitone: number): Quality {
  return DIATONIC_QUALITIES[mode][semitone] ?? "maj";
}

function normalizeSemitone(semitone: number): number {
  return ((Math.trunc(semitone) % 12) + 12) % 12;
}

function noteNamesFor(accidental: Accidental): readonly string[] {
  return accidental === "sharp" ? NOTE_NAMES_SHARP : NOTE_NAMES_FLAT;
}

function nashvilleFor(accidental: Accidental): readonly string[] {
  return accidental === "sharp" ? NASHVILLE_SHARP : NASHVILLE_FLAT;
}

export function formatSemitone(
  semitone: number,
  notation: NotationStyle,
  accidental: Accidental,
  solfaLabels: readonly string[],
  tonic = 0,
): string {
  switch (notation) {
    case "names":
      // Note names are absolute, so the tonic transposes them.
      return (
        noteNamesFor(accidental)[normalizeSemitone(tonic + semitone)] ?? ""
      );
    case "numbers":
      // Nashville numbers are scale degrees relative to the key: 1 is the tonic.
      return nashvilleFor(accidental)[normalizeSemitone(semitone)] ?? "";
    case "solfa": {
      // Movable-do: the selected key is `do`, so degrees are relative to it.
      const degree = normalizeSemitone(semitone);
      return solfaLabels[degree] ?? DEFAULT_SOLFA_LABELS[degree] ?? "";
    }
    default:
      return "";
  }
}
