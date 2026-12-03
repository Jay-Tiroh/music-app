import type {
    AudioContext,
    AudioParam,
    GainNode,
    OscillatorNode,
} from "react-native-audio-api";

import type { VoiceHandle } from "./types";

/** Exponential ramps cannot reach zero, so envelope tails end here, then snap to 0. */
const MIN_GAIN = 0.0001;

export function midiToFrequency(midiNote: number): number {
  return 440 * Math.pow(2, (midiNote - 69) / 12);
}

export interface EnvelopeShape {
  /** Seconds from note start to peak. */
  attack: number;
  /** Seconds from peak down to the sustain level. */
  decay: number;
  /** Sustained level as a fraction of peak (0..1). */
  sustain: number;
  /** Seconds to fade to silence after `duration`. */
  release: number;
}

/**
 * Apply an ADSR-ish gain envelope that always fades to zero before the note's
 * oscillators stop, preventing clicks. Returns the absolute time at which the
 * note has fully decayed (suitable as an oscillator `stop` time).
 */
export function applyAmpEnvelope(
  param: AudioParam,
  peak: number,
  startTime: number,
  duration: number,
  shape: EnvelopeShape,
): number {
  const attackEnd = startTime + Math.max(shape.attack, 0.001);
  const end = startTime + Math.max(duration, attackEnd - startTime + 0.01);
  const decayEnd = Math.min(attackEnd + shape.decay, end);
  const sustainLevel = Math.max(peak * shape.sustain, MIN_GAIN);
  const releaseEnd = end + shape.release;

  param.setValueAtTime(MIN_GAIN, startTime);
  param.exponentialRampToValueAtTime(peak, attackEnd);

  if (decayEnd > attackEnd) {
    param.exponentialRampToValueAtTime(sustainLevel, decayEnd);
    param.setValueAtTime(sustainLevel, end);
  } else {
    param.setValueAtTime(peak, end);
  }

  param.exponentialRampToValueAtTime(MIN_GAIN, releaseEnd);
  param.setValueAtTime(0, releaseEnd);

  return releaseEnd;
}

/**
 * Wire up end-of-life cleanup and return a handle that can stop the note early.
 * Disconnects nodes when the primary oscillator ends to avoid leaks.
 */
export function finalizeVoice(
  ctx: AudioContext,
  output: GainNode,
  oscillators: OscillatorNode[],
  onEnded?: () => void,
): VoiceHandle {
  const primary = oscillators[0];
  if (primary) {
    primary.onended = () => {
      for (const oscillator of oscillators) {
        try {
          oscillator.disconnect();
        } catch {
          // Already disconnected.
        }
      }
      try {
        output.disconnect();
      } catch {
        // Already disconnected.
      }
      onEnded?.();
    };
  }

  let stopped = false;

  return {
    stop: (time: number) => {
      if (stopped) {
        return;
      }
      stopped = true;

      const fade = 0.03;
      const start = Math.max(time, ctx.currentTime);

      try {
        output.gain.cancelAndHoldAtTime(start);
      } catch {
        output.gain.cancelScheduledValues(start);
      }

      // Linear (not exponential) so the fade is valid from any held value.
      output.gain.linearRampToValueAtTime(0, start + fade);

      for (const oscillator of oscillators) {
        try {
          oscillator.stop(start + fade);
        } catch {
          // Already stopped.
        }
      }
    },
  };
}
