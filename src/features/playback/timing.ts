import type { ChordSlot } from "@/features/chords/types";
import type { TimeSignature } from "@/features/progression/types";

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
    this.name = "InvalidTimingError";
  }
}

function assertPositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new InvalidTimingError(`${name} must be a positive number`);
  }
}

/** Accent level for a metronome click. */
export type MetronomeAccent = "primary" | "secondary" | "weak";

/** True for 6/8, 9/8 and 12/8, which group into dotted-quarter pulses. */
export function isCompoundMeter(timeSignature: TimeSignature): boolean {
  return (
    timeSignature.beatUnit === 8 &&
    timeSignature.beatsPerBar > 3 &&
    timeSignature.beatsPerBar % 3 === 0
  );
}

/** One denominator note: a quarter in x/4, an eighth in x/8. */
export function beatUnitSeconds(
  bpm: number,
  timeSignature: TimeSignature = { beatsPerBar: 4, beatUnit: 4 },
): number {
  assertPositive(bpm, "bpm");
  // BPM counts a quarter note. In x/8 meters an eighth note is half of that.
  return timeSignature.beatUnit === 8 ? 60 / bpm / 2 : 60 / bpm;
}

/** Duration of the compound-meter main pulse (a dotted quarter). */
export function dottedQuarterSeconds(
  bpm: number,
  timeSignature: TimeSignature,
): number {
  return beatUnitSeconds(bpm, timeSignature) * 3;
}

/** Seconds in one full bar at the given tempo and meter. */
export function secondsPerBar(
  bpm: number,
  timeSignature: TimeSignature,
): number {
  assertPositive(timeSignature.beatsPerBar, "beatsPerBar");
  return beatUnitSeconds(bpm, timeSignature) * timeSignature.beatsPerBar;
}

/**
 * Seconds per beat at the given BPM.
 *
 * The denominator note is the beat: `60 / bpm` for x/4 and half that for x/8.
 *
 * @throws {InvalidTimingError} when `bpm` is not a positive number.
 */
export function secondsPerBeat(
  bpm: number,
  timeSignature: TimeSignature = { beatsPerBar: 4, beatUnit: 4 },
): number {
  return beatUnitSeconds(bpm, timeSignature);
}

/**
 * Grouping of the denominator beats inside a bar.
 *
 * Compound meters group in threes; irregular eighth meters use a musician's
 * default (7/8 = 2+2+3, 5/8 = 2+3). Simple meters click every unit equally.
 */
export function beatGrouping(timeSignature: TimeSignature): number[] {
  const beats = Math.max(1, Math.round(timeSignature.beatsPerBar));

  if (isCompoundMeter(timeSignature)) {
    return Array.from({ length: Math.ceil(beats / 3) }, () => 3).filter(
      (group) => group > 0,
    );
  }

  if (timeSignature.beatUnit === 8) {
    if (beats === 7) {
      return [2, 2, 3];
    }
    if (beats === 5) {
      return [2, 3];
    }
  }

  return [beats];
}

/**
 * Accent for the beat at `beatInBar` (0-based): primary on the downbeat,
 * secondary on later compound/irregular group starts, weak elsewhere.
 */
export function metronomeAccent(
  timeSignature: TimeSignature,
  beatInBar: number,
): MetronomeAccent {
  const beats = Math.max(1, Math.round(timeSignature.beatsPerBar));
  const position = ((Math.trunc(beatInBar) % beats) + beats) % beats;

  if (position === 0) {
    return "primary";
  }

  if (timeSignature.beatUnit !== 8) {
    return "weak";
  }

  const grouping = beatGrouping(timeSignature);
  let cursor = 0;
  for (const group of grouping) {
    if (position === cursor) {
      return "secondary";
    }
    cursor += group;
  }

  return "weak";
}

export interface GridTiming {
  /** Duration of one atomic grid step (the denominator note). */
  stepSeconds: number;
  stepsPerBar: number;
  barSeconds: number;
}

/**
 * Atomic grid timing shared by the scheduler, metronome and chord lengths.
 *
 * One step is always the time-signature denominator note:
 * - 4/4, 3/4: quarter = `60 / bpm`
 * - 6/8: eighth = `(60 / bpm) / 2` (six steps per bar, dotted quarter = 1.5 beats)
 * - 7/8: eighth = `(60 / bpm) / 2` (seven steps per bar, grouped 2+2+3)
 */
export function gridTiming(
  bpm: number,
  timeSignature: TimeSignature,
): GridTiming {
  assertPositive(bpm, "bpm");
  assertPositive(timeSignature.beatsPerBar, "beatsPerBar");

  const stepSeconds = beatUnitSeconds(bpm, timeSignature);
  const stepsPerBar = Math.max(1, Math.round(timeSignature.beatsPerBar));

  return {
    stepSeconds,
    stepsPerBar,
    barSeconds: stepSeconds * stepsPerBar,
  };
}

/** Timestamp of an integer step, derived by multiplication from the anchor. */
export function gridStepTime(
  anchorTime: number,
  stepIndex: number,
  stepSeconds: number,
): number {
  return anchorTime + stepIndex * stepSeconds;
}

/** First integer step at or after `time`, never negative. */
export function gridStepAtOrAfter(
  anchorTime: number,
  time: number,
  stepSeconds: number,
): number {
  if (!Number.isFinite(stepSeconds) || stepSeconds <= 0) {
    return 0;
  }
  return Math.max(0, Math.ceil((time - anchorTime) / stepSeconds - 1e-9));
}

export interface SlotStepInfo {
  slotIndex: number;
  /** Steps from the chord's onset to `stepInLoop`. */
  offset: number;
  /** Full length of this chord in grid steps. */
  steps: number;
}

/** A chord slot's length normalised to whole grid steps. */
export function slotGridSteps(slot: ChordSlot): number {
  return Math.max(1, Math.round(slot.beats));
}

function loopSteps(slots: readonly ChordSlot[]): number {
  return slots.reduce((sum, slot) => sum + slotGridSteps(slot), 0);
}

/** The chord sounding at `stepInLoop`, wrapping around the progression. */
export function slotAtGridStep(
  slots: readonly ChordSlot[],
  stepInLoop: number,
): SlotStepInfo | null {
  const total = loopSteps(slots);
  if (total <= 0) {
    return null;
  }

  const position = ((Math.trunc(stepInLoop) % total) + total) % total;
  let cursor = 0;

  for (let slotIndex = 0; slotIndex < slots.length; slotIndex += 1) {
    const steps = slotGridSteps(slots[slotIndex]);
    if (position < cursor + steps) {
      return { slotIndex, offset: position - cursor, steps };
    }
    cursor += steps;
  }

  return null;
}

export interface GridClick {
  stepIndex: number;
  time: number;
  accent: MetronomeAccent;
}

export interface GridChordBoundary {
  stepIndex: number;
  time: number;
  slotIndex: number;
  beats: number;
}

export interface GridPlan {
  stepSeconds: number;
  stepsPerBar: number;
  barSeconds: number;
  steps: number;
  clicks: GridClick[];
  chords: GridChordBoundary[];
}

/**
 * Deterministic, multiplication-based plan for a window of full bars. Used by
 * tests (and mirrors the engine) to prove no subdivision drifts across wraps.
 */
export function buildGridPlan({
  bpm,
  timeSignature,
  startTime = 0,
  bars,
  slots = [],
}: {
  bpm: number;
  timeSignature: TimeSignature;
  startTime?: number;
  bars: number;
  slots?: readonly ChordSlot[];
}): GridPlan {
  assertPositive(bars, "bars");

  const timing = gridTiming(bpm, timeSignature);
  const steps = Math.max(1, Math.round(bars)) * timing.stepsPerBar;
  const totalLoop = loopSteps(slots);

  const clicks: GridClick[] = [];
  const chords: GridChordBoundary[] = [];

  for (let stepIndex = 0; stepIndex < steps; stepIndex += 1) {
    const time = gridStepTime(startTime, stepIndex, timing.stepSeconds);
    clicks.push({
      stepIndex,
      time,
      accent: metronomeAccent(timeSignature, stepIndex),
    });

    if (totalLoop > 0) {
      const info = slotAtGridStep(slots, stepIndex % totalLoop);
      if (info && info.offset === 0) {
        chords.push({
          stepIndex,
          time,
          slotIndex: info.slotIndex,
          beats: info.steps,
        });
      }
    }
  }

  return {
    stepSeconds: timing.stepSeconds,
    stepsPerBar: timing.stepsPerBar,
    barSeconds: timing.barSeconds,
    steps,
    clicks,
    chords,
  };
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
  assertPositive(timeSignature.beatsPerBar, "beatsPerBar");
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
  assertPositive(timeSignature.beatsPerBar, "beatsPerBar");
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
  assertPositive(bars, "bars");
  assertPositive(durationSeconds, "durationSeconds");
  assertPositive(timeSignature.beatsPerBar, "beatsPerBar");

  // BPM counts a quarter note; an eighth-note bar lasts half as long.
  const unitFactor = timeSignature.beatUnit === 8 ? 0.5 : 1;
  return (bars * timeSignature.beatsPerBar * 60 * unitFactor) / durationSeconds;
}
