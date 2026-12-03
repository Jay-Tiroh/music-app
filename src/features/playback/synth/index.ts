import type { SoundId } from "@/features/progression/types";

import { SampledVoice } from "@/features/playback/samples/voice";

import type { SynthVoice } from "./types";

/** Tempered/sampled voices. There is intentionally no synth fallback. */
const VOICES: Record<SoundId, SynthVoice> = {
  keys: new SampledVoice("keys"),
  pad: new SampledVoice("pad"),
  organ: new SampledVoice("organ"),
  pluck: new SampledVoice("pluck"),
};

export function getVoice(sound: SoundId): SynthVoice {
  return VOICES[sound];
}
