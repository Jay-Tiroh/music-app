import { QUALITY_INTERVALS } from "@/features/chords/theory";
import type { ChordSlot } from "@/features/chords/types";

/** Upper voices live between C3 (48) and E4 (64). */
const VOICING_LOW = 48;
const VOICING_HIGH = 64;
/** Wider fallback for four-note chords whose root sits near the top of the range. */
const VOICING_MAX_HIGH = 76;
/** Dedicated bass roots sit one octave below the upper voices: C2..B2. */
const BASS_LOW = 36;

function rootMidi(slot: ChordSlot, tonic: number): number {
  const rootPitchClass = (((tonic + slot.semitone) % 12) + 12) % 12;
  return VOICING_LOW + rootPitchClass;
}

/**
 * Every inversion of the chord placed inside the preferred register. Rotating
 * the interval stack lets the voicing move as little as possible between chords.
 */
function voicingCandidates(slot: ChordSlot, tonic: number): number[][] {
  const intervals = QUALITY_INTERVALS[slot.quality];
  const root = rootMidi(slot, tonic);
  const candidates: number[][] = [];
  const seen = new Set<string>();

  for (let octave = -1; octave <= 1; octave += 1) {
    const base = root + octave * 12;

    for (let inversion = 0; inversion < intervals.length; inversion += 1) {
      const notes = intervals.map((_, index) => {
        const rotatedIndex = index + inversion;
        const interval =
          intervals[rotatedIndex % intervals.length] +
          Math.floor(rotatedIndex / intervals.length) * 12;
        return base + interval;
      });

      const key = notes.join(",");
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      candidates.push(notes);
    }
  }

  const preferred = candidates.filter(
    (notes) =>
      notes[0] >= VOICING_LOW && notes[notes.length - 1] <= VOICING_HIGH,
  );
  if (preferred.length > 0) {
    return preferred;
  }

  const relaxed = candidates.filter(
    (notes) =>
      notes[0] >= VOICING_LOW && notes[notes.length - 1] <= VOICING_MAX_HIGH,
  );
  return relaxed.length > 0 ? relaxed : candidates;
}

/**
 * Cost of moving from `previous` to `candidate`: pair each candidate note with
 * its nearest unused previous note, then keep the voicing from leaping.
 */
function voiceCost(
  candidate: readonly number[],
  previous: readonly number[],
): number {
  if (previous.length === 0) {
    // First chord: keep it compact and centred in the register.
    return (
      (candidate[candidate.length - 1] - candidate[0]) * 0.5 +
      Math.abs(candidate[0] - 52) * 0.25
    );
  }

  const used = new Set<number>();
  let cost = 0;

  for (const note of candidate) {
    let nearest = Number.POSITIVE_INFINITY;
    let nearestIndex = -1;

    previous.forEach((previousNote, index) => {
      if (used.has(index)) {
        return;
      }
      const distance = Math.abs(note - previousNote);
      if (distance < nearest) {
        nearest = distance;
        nearestIndex = index;
      }
    });

    if (nearestIndex >= 0) {
      used.add(nearestIndex);
      cost += nearest;
    } else {
      cost += Math.min(
        ...previous.map((previousNote) => Math.abs(note - previousNote)),
      );
    }
  }

  // Extra notes (e.g. a triad moving to a seventh) should not pull the voice
  // across the keyboard, so lightly penalize a moving bass voice.
  cost += Math.abs(candidate[0] - previous[0]) * 0.35;
  return cost;
}

/**
 * Voice-lead a chord into the C3-E4 register, minimizing movement from the
 * previous chord's notes. Pass no `previous` for the first chord of a phrase.
 */
export function voiceLeadChord(
  slot: ChordSlot,
  tonic: number,
  previous?: readonly number[] | null,
): number[] {
  const candidates = voicingCandidates(slot, tonic);
  if (candidates.length === 0) {
    return chordToMidiNotes(slot, tonic);
  }

  let best = candidates[0];
  let bestCost = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    const cost = voiceCost(candidate, previous ?? []);
    if (cost < bestCost) {
      bestCost = cost;
      best = candidate;
    }
  }

  return [...best];
}

/** Dedicated bass root one octave below the upper voices (C2..B2). */
export function bassMidiNote(slot: ChordSlot, tonic: number): number {
  const rootPitchClass = (((tonic + slot.semitone) % 12) + 12) % 12;
  return BASS_LOW + rootPitchClass;
}

/**
 * Static root-position voicing. Kept for callers that need a deterministic
 * shape; playback should use {@link voiceLeadChord} instead.
 */
export function chordToMidiNotes(slot: ChordSlot, tonic: number): number[] {
  const root = rootMidi(slot, tonic);
  return QUALITY_INTERVALS[slot.quality].map((interval) => root + interval);
}
