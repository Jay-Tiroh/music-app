import type { AudioBuffer } from "react-native-audio-api";
import { decodeAudioData } from "react-native-audio-api";

import type { TimeSignature } from "@/features/progression/types";

import { secondsPerBar } from "./timing";

/**
 * Decoded buffer cache for imported loop audio, keyed by file URI.
 *
 * Imported loops are copied into the document directory, so the URI is stable
 * for the lifetime of the file. Decoding is sequential through the shared
 * native decoder and never cached when it fails, matching the sample loader.
 */
const decoded = new Map<string, AudioBuffer>();
const pending = new Map<string, Promise<AudioBuffer | null>>();

/** Files are decoded at the same rate as the bundled samples. */
const SAMPLE_RATE = 44100;

/** v1 only accepts loops that fit the current tempo exactly. */
const MAX_TRIM_SECONDS = 0.05;
const TRIM_THRESHOLD_DB = -50;
const BAR_TOLERANCE_SECONDS = 0.04;
const ALLOWED_BARS = [1, 2, 4, 8, 16] as const;

export function isLoopLoaded(uri: string): boolean {
  return decoded.has(uri);
}

export function getLoopBuffer(uri: string): AudioBuffer | undefined {
  return decoded.get(uri);
}

/** Decode a loop file, returning `null` when it cannot be read or decoded. */
export function loadLoop(uri: string): Promise<AudioBuffer | null> {
  const cached = decoded.get(uri);
  if (cached) {
    return Promise.resolve(cached);
  }

  const inFlight = pending.get(uri);
  if (inFlight) {
    return inFlight;
  }

  const task = decodeAudioData(uri, SAMPLE_RATE)
    .then((buffer) => {
      decoded.set(uri, buffer);
      return buffer;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[loop] failed to decode "${uri}": ${message}`, error);
      return null;
    })
    .finally(() => {
      pending.delete(uri);
    });

  pending.set(uri, task);
  return task;
}

/** Resolves to `true` once the loop buffer is available. */
export async function ensureLoopLoaded(uri: string): Promise<boolean> {
  return (await loadLoop(uri)) !== null;
}

/** Drop a decoded buffer when its file is rejected or replaced. */
export function forgetLoop(uri: string): void {
  decoded.delete(uri);
}

export interface TrimmedLoop {
  trimStartSeconds: number;
  durationSeconds: number;
}

/**
 * Remove at most 50 ms of leading encoder silence below -50 dB. The returned
 * duration is the musical length of the buffer after that trim.
 */
export function trimLoopLeadingSilence(buffer: AudioBuffer): TrimmedLoop {
  const threshold = Math.pow(10, TRIM_THRESHOLD_DB / 20);
  const channels = Array.from(
    { length: buffer.numberOfChannels },
    (_, channel) => buffer.getChannelData(channel),
  );
  const maxFrames = Math.min(
    buffer.length,
    Math.floor(buffer.sampleRate * MAX_TRIM_SECONDS),
  );

  let startFrame = maxFrames;
  for (let index = 0; index < maxFrames; index += 1) {
    if (channels.some((data) => Math.abs(data[index] ?? 0) >= threshold)) {
      startFrame = index;
      break;
    }
  }

  const trimStartSeconds = startFrame / buffer.sampleRate;
  return {
    trimStartSeconds,
    durationSeconds: Math.max(0, buffer.duration - trimStartSeconds),
  };
}

export type LoopTempoValidation =
  | {
      ok: true;
      bars: number;
      trimStartSeconds: number;
      durationSeconds: number;
      barDurationSeconds: number;
    }
  | {
      ok: false;
      message: string;
      trimStartSeconds: number;
      durationSeconds: number;
    };

function formatBarLabel(bars: number): string {
  return `${bars} ${bars === 1 ? "bar" : "bars"}`;
}

/**
 * Validate that the trimmed buffer fits 1/2/4/8/16 bars at the progression's
 * exact tempo within 40 ms. No time-stretching is allowed in v1.
 */
export function validateLoopTempo(
  buffer: AudioBuffer,
  bpm: number,
  timeSignature: TimeSignature,
): LoopTempoValidation {
  const trimmed = trimLoopLeadingSilence(buffer);
  const barDurationSeconds = secondsPerBar(bpm, timeSignature);
  const candidates = ALLOWED_BARS.map((bars) => ({
    bars,
    expected: bars * barDurationSeconds,
  }));
  const match = candidates.find(
    (candidate) =>
      Math.abs(trimmed.durationSeconds - candidate.expected) <=
      BAR_TOLERANCE_SECONDS,
  );

  if (match) {
    return {
      ok: true,
      bars: match.bars,
      trimStartSeconds: trimmed.trimStartSeconds,
      durationSeconds: trimmed.durationSeconds,
      barDurationSeconds,
    };
  }

  const nearest = [...candidates]
    .sort(
      (first, second) =>
        Math.abs(trimmed.durationSeconds - first.expected) -
        Math.abs(trimmed.durationSeconds - second.expected),
    )
    .slice(0, 2)
    .sort((first, second) => first.bars - second.bars);

  const expectedText = nearest
    .map(
      (candidate) =>
        `${candidate.expected.toFixed(2)}s for ${formatBarLabel(candidate.bars)}`,
    )
    .join(" or ");

  return {
    ok: false,
    message: `Tempo mismatch: this audio is ${trimmed.durationSeconds.toFixed(2)}s, which doesn't fit whole bars at ${bpm} BPM (expected ${expectedText}).`,
    trimStartSeconds: trimmed.trimStartSeconds,
    durationSeconds: trimmed.durationSeconds,
  };
}
