import type {
  AudioBuffer,
  AudioContext,
  AudioNode,
} from "react-native-audio-api";

import type { SoundId } from "@/features/progression/types";

import type { SynthVoice, VoiceHandle } from "../synth/types";
import { getDecodedSamples } from "./loader";
import type { DecodedSampleMap } from "./types";

/** Per-note peak. Six simultaneous notes stay below clipping with master gain. */
const PER_NOTE_GAIN = 0.3;
/** Short click-free attack for the very start of the sample (10-20 ms). */
const ATTACK_SECONDS = 0.012;
/** Release fade applied before the source stops (40-80 ms). */
const RELEASE_SECONDS: Record<SoundId, number> = {
  keys: 0.06,
  pluck: 0.05,
  pad: 0.08,
  organ: 0.06,
};
/** Sustained presets loop a region in the middle of the buffer. */
const LOOPING: Record<SoundId, boolean> = {
  keys: false,
  pluck: false,
  pad: true,
  organ: true,
};
const LOOP_START_FRACTION = 0.45;
const LOOP_END_FRACTION = 0.8;
/**
 * Warm Pad samples have a ~0.9 s slow attack that can be heard as a second
 * articulation on beat 4. Start pad notes past that bloom so the chord speaks
 * immediately on its grid onset.
 */
const PAD_START_OFFSET_FRACTION = 0.08;
/** Fade used by the early-stop handle so stop() never clicks. */
const STOP_FADE_SECONDS = 0.045;
/** How far to look for a zero crossing when placing loop points. */
const LOOP_SEARCH_FRACTION = 0.02;

interface NearestSample {
  midiNote: number;
  buffer: AudioBuffer;
}

interface LoopPoints {
  start: number;
  end: number;
}

const loopPointsCache = new WeakMap<AudioBuffer, LoopPoints>();

/** Nearest sample index where the waveform crosses zero, searching outward. */
function findZeroCrossing(
  data: Float32Array,
  target: number,
  span: number,
): number {
  const limit = Math.max(1, Math.trunc(span));
  const crossesZero = (index: number): boolean =>
    index <= 0 ||
    data[index] === 0 ||
    data[index] >= 0 !== data[index - 1] >= 0;

  for (let offset = 0; offset <= limit; offset += 1) {
    const forward = Math.min(data.length - 1, target + offset);
    if (crossesZero(forward)) {
      return forward;
    }

    const backward = Math.max(0, target - offset);
    if (crossesZero(backward)) {
      return backward;
    }
  }

  return target;
}

/**
 * Loop points snapped to zero crossings, cached per buffer. Looping across a
 * non-zero boundary is the main source of clicks on sustained Pad/Organ notes.
 */
function getLoopPoints(buffer: AudioBuffer): LoopPoints {
  const cached = loopPointsCache.get(buffer);
  if (cached) {
    return cached;
  }

  const data = buffer.getChannelData(0);
  const span = buffer.length * LOOP_SEARCH_FRACTION;
  const start = findZeroCrossing(
    data,
    Math.trunc(buffer.length * LOOP_START_FRACTION),
    span,
  );
  const end = findZeroCrossing(
    data,
    Math.trunc(buffer.length * LOOP_END_FRACTION),
    span,
  );

  const points = {
    start: start / buffer.sampleRate,
    end: Math.max(end, start + 1) / buffer.sampleRate,
  };
  loopPointsCache.set(buffer, points);
  return points;
}

function pickNearestSample(
  samples: DecodedSampleMap | undefined,
  midiNote: number,
): NearestSample | null {
  if (!samples) {
    return null;
  }

  const notes = Object.keys(samples).map(Number);
  if (notes.length === 0) {
    return null;
  }

  let nearest = notes[0];
  let nearestDistance = Math.abs(nearest - midiNote);
  for (const candidate of notes) {
    const distance = Math.abs(candidate - midiNote);
    if (distance < nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }

  const buffer = samples[nearest];
  if (!buffer) {
    return null;
  }
  return { midiNote: nearest, buffer };
}

/**
 * Sample-based voice. Uses the nearest rendered note and pitch-shifts it via
 * `playbackRate`. There is no synthesized fallback: if a preset has not loaded,
 * notes stay silent and the loader surfaces the error in the UI.
 */
export class SampledVoice implements SynthVoice {
  constructor(private readonly sound: SoundId) {}

  playNote(
    ctx: AudioContext,
    destination: AudioNode,
    midiNote: number,
    startTime: number,
    duration: number,
    velocity: number,
    onEnded?: () => void,
  ): VoiceHandle {
    const sample = pickNearestSample(getDecodedSamples(this.sound), midiNote);

    if (!sample) {
      // Play nothing rather than substituting a synth that sounds wrong.
      // Report completion on the next tick so callers can drop the handle.
      queueMicrotask(() => onEnded?.());
      return { stop: () => {} };
    }

    const source = ctx.createBufferSource();
    source.buffer = sample.buffer;
    source.playbackRate.value = Math.pow(2, (midiNote - sample.midiNote) / 12);

    const output = ctx.createGain();
    output.connect(destination);

    const peak = PER_NOTE_GAIN * velocity;
    const noteEnd = startTime + duration;
    const attackEnd = startTime + Math.min(ATTACK_SECONDS, duration * 0.5);
    const releaseEnd = noteEnd + RELEASE_SECONDS[this.sound];

    output.gain.setValueAtTime(0, startTime);
    output.gain.linearRampToValueAtTime(peak, attackEnd);
    output.gain.setValueAtTime(peak, noteEnd);
    output.gain.linearRampToValueAtTime(0, releaseEnd);

    if (LOOPING[this.sound]) {
      const loopPoints = getLoopPoints(sample.buffer);
      source.loop = true;
      source.loopStart = loopPoints.start;
      source.loopEnd = loopPoints.end;
    }

    source.connect(output);
    const startOffset =
      this.sound === "pad"
        ? Math.min(
            sample.buffer.duration * PAD_START_OFFSET_FRACTION,
            Math.max(0, sample.buffer.duration - 0.01),
          )
        : 0;
    source.start(startTime, startOffset);
    // Always hard-stop the source, including looped Pad/Organ regions: the
    // release tail finishes and the native node is torn down at releaseEnd.
    source.stop(releaseEnd);

    let stopped = false;
    let released = false;

    const release = () => {
      if (released) {
        return;
      }
      released = true;

      // Break the native -> JS callback reference first so the host object can
      // be collected as soon as the JS handle is dropped.
      source.onended = null;

      try {
        source.disconnect();
      } catch {
        // Already disconnected.
      }
      try {
        source.buffer = null;
      } catch {
        // The source may already be detached.
      }
      try {
        output.disconnect();
      } catch {
        // Already disconnected.
      }

      onEnded?.();
    };

    source.onended = release;

    return {
      stop: (time: number) => {
        if (stopped) {
          return;
        }
        stopped = true;

        const start = Math.max(time, ctx.currentTime);

        try {
          output.gain.cancelAndHoldAtTime(start);
        } catch {
          output.gain.cancelScheduledValues(start);
        }
        output.gain.linearRampToValueAtTime(0, start + STOP_FADE_SECONDS);

        try {
          source.stop(start + STOP_FADE_SECONDS);
        } catch {
          // Already stopped; the scheduled stop will fire `onended`.
        }
      },
    };
  }
}
