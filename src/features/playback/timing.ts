import type { ChordSlot } from '@/features/chords/types';
import type { TimeSignature } from '@/features/progression/types';

/**
 * Thrown by the timing helpers when a value would make the result undefined,
 * such as a non-positive BPM, duration, or beats-per-bar.
 *
 * The helpers throw this typed error instead of returning `null` so callers
 * cannot accidentally consume an invalid rate. If a value may not exist yet
 * (for example an uploaded loop's `durationSeconds`), check for it first.
 */
export class InvalidTimingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTimingError';
  }
}

function assertPositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new InvalidTimingError(`${name} must be a positive number`);
  }
}

/**
 * Seconds per beat at the given BPM.
 *
 * BPM always counts the beat-unit note, so one beat is `60 / bpm` seconds
 * regardless of the time signature.
 *
 * @throws {InvalidTimingError} when `bpm` is not a positive number.
 */
export function secondsPerBeat(bpm: number): number {
  assertPositive(bpm, 'bpm');
  return 60 / bpm;
}

/** Sum of the beat lengths of every chord slot in the loop. */
export function totalBeats(slots: readonly ChordSlot[]): number {
  return slots.reduce((total, slot) => total + slot.beats, 0);
}

/**
 * Total loop length in bars.
 *
 * May be fractional when the progression does not fill a whole number of bars.
 *
 * @throws {InvalidTimingError} when `beatsPerBar` is not a positive number.
 */
export function totalBars(
  slots: readonly ChordSlot[],
  timeSignature: TimeSignature,
): number {
  assertPositive(timeSignature.beatsPerBar, 'beatsPerBar');
  return totalBeats(slots) / timeSignature.beatsPerBar;
}

/** True when the progression length is a whole number of bars. */
export function isWholeBars(
  slots: readonly ChordSlot[],
  timeSignature: TimeSignature,
): boolean {
  const bars = totalBars(slots, timeSignature);
  return Math.abs(bars - Math.round(bars)) < 1e-9;
}

/**
 * True when a beat index falls on the first beat of a bar.
 *
 * @throws {InvalidTimingError} when `beatsPerBar` is not a positive number.
 */
export function isDownbeat(
  beatIndexInLoop: number,
  timeSignature: TimeSignature,
): boolean {
  assertPositive(timeSignature.beatsPerBar, 'beatsPerBar');
  return Math.trunc(beatIndexInLoop) % timeSignature.beatsPerBar === 0;
}

/**
 * Derive the BPM of an uploaded loop from its bar count and duration.
 *
 * @throws {InvalidTimingError} when `bars`, `durationSeconds`, or
 * `beatsPerBar` is not a positive number.
 */
export function loopBpm({
  bars,
  timeSignature,
  durationSeconds,
}: {
  bars: number;
  timeSignature: TimeSignature;
  durationSeconds: number;
}): number {
  assertPositive(bars, 'bars');
  assertPositive(durationSeconds, 'durationSeconds');
  assertPositive(timeSignature.beatsPerBar, 'beatsPerBar');

  return (bars * timeSignature.beatsPerBar * 60) / durationSeconds;
}
