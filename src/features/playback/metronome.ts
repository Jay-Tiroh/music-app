import type {
  AudioBuffer,
  AudioContext,
  AudioNode,
} from "react-native-audio-api";

import type { VoiceHandle } from "./synth/types";
import type { MetronomeAccent } from "./timing";

const ACCENT_FREQUENCY = 1568;
const SECONDARY_FREQUENCY = 1318;
const BEAT_FREQUENCY = 1046;
const CLICK_DURATION = 0.05;
const CLICK_ATTACK = 0.002;

const CLICK_SHAPE: Record<
  MetronomeAccent,
  { frequency: number; peak: number }
> = {
  primary: { frequency: ACCENT_FREQUENCY, peak: 0.55 },
  secondary: { frequency: SECONDARY_FREQUENCY, peak: 0.34 },
  weak: { frequency: BEAT_FREQUENCY, peak: 0.2 },
};

/**
 * Three click buffers are rendered once per sample rate and reused for every
 * metronome step. No oscillators or new buffers are allocated while playing.
 */
const clickBuffers = new Map<number, Record<MetronomeAccent, AudioBuffer>>();

function renderClickBuffer(
  ctx: AudioContext,
  accent: MetronomeAccent,
): AudioBuffer {
  const shape = CLICK_SHAPE[accent];
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.ceil(sampleRate * CLICK_DURATION));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = new Float32Array(length);
  const attackSamples = Math.max(1, Math.round(sampleRate * CLICK_ATTACK));
  const releaseStart = length - attackSamples;

  for (let index = 0; index < length; index += 1) {
    const time = index / sampleRate;
    const attack = Math.min(1, index / attackSamples);
    const release =
      index >= releaseStart
        ? Math.max(0, (length - index) / (length - releaseStart))
        : 1;
    const decay = Math.exp(-time / (CLICK_DURATION * 0.28));
    data[index] =
      Math.sin(2 * Math.PI * shape.frequency * time) *
      shape.peak *
      attack *
      release *
      decay;
  }

  buffer.copyToChannel(data, 0, 0);
  return buffer;
}

function getClickBuffer(
  ctx: AudioContext,
  accent: MetronomeAccent,
): AudioBuffer {
  let set = clickBuffers.get(ctx.sampleRate);
  if (!set) {
    set = {
      primary: renderClickBuffer(ctx, "primary"),
      secondary: renderClickBuffer(ctx, "secondary"),
      weak: renderClickBuffer(ctx, "weak"),
    };
    clickBuffers.set(ctx.sampleRate, set);
  }
  return set[accent];
}

/** Schedule a pre-rendered click at one of three metric accent levels. */
export function scheduleMetronomeClick(
  ctx: AudioContext,
  destination: AudioNode,
  time: number,
  accent: MetronomeAccent,
  onEnded?: () => void,
): VoiceHandle {
  const buffer = getClickBuffer(ctx, accent);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);

  const startTime = Math.max(time, ctx.currentTime);
  const endTime = startTime + buffer.duration;
  source.start(startTime);
  source.stop(endTime);

  let released = false;
  source.onended = () => {
    if (released) {
      return;
    }
    released = true;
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
    onEnded?.();
  };

  let stopped = false;
  return {
    stop: (stopTime: number) => {
      if (stopped) {
        return;
      }
      stopped = true;
      try {
        source.stop(Math.max(stopTime, ctx.currentTime));
      } catch {
        // Already stopped; `onended` will release the node.
      }
    },
  };
}
