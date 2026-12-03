import type { GainNode } from "react-native-audio-api";

import type { ChordSlot } from "@/features/chords/types";
import type { SoundId } from "@/features/progression/types";

import { getAudioContext, resumeAudioSession } from "./audioContext";
import { bassMidiNote, voiceLeadChord } from "./chords";
import {
    ensureSoundLoaded,
    getPlayableSound,
    isSoundLoaded,
} from "./samples/loader";
import { getVoice } from "./synth";
import type { VoiceHandle } from "./synth/types";

/** Audition a chord just long enough to recognise it. */
const PREVIEW_SECONDS = 0.6;
const PREVIEW_VELOCITY = 0.85;
const BASS_VELOCITY = 0.55;
const PREVIEW_GAIN = 0.5;

let previewBus: GainNode | null = null;
let activeHandles: VoiceHandle[] = [];
let lastVoicing: readonly number[] | null = null;

function getPreviewBus(): GainNode {
  const ctx = getAudioContext();
  if (!previewBus) {
    previewBus = ctx.createGain();
    previewBus.gain.value = PREVIEW_GAIN;
    previewBus.connect(ctx.destination);
  }
  return previewBus;
}

/** Stop any preview currently ringing. Safe to call when nothing is playing. */
export function stopAudition(): void {
  const ctx = getAudioContext();
  const now = ctx.currentTime + 0.01;
  for (const handle of activeHandles) {
    handle.stop(now);
  }
  activeHandles = [];
}

function trigger(slot: ChordSlot, tonic: number, sound: SoundId): void {
  const ctx = getAudioContext();
  void resumeAudioSession();

  const playable = getPlayableSound(sound);
  if (!isSoundLoaded(playable)) {
    // The preset is still decoding (or failed). Try once more in the background.
    void ensureSoundLoaded(sound).then((ready) => {
      if (ready) {
        trigger(slot, tonic, sound);
      }
    });
    return;
  }

  stopAudition();

  const destination = getPreviewBus();
  const voice = getVoice(playable);
  const start = ctx.currentTime + 0.01;

  // Preview in the same register as playback, continuing the voice-leading
  // thread so repeated auditions stay smooth.
  const notes = voiceLeadChord(slot, tonic, lastVoicing);
  lastVoicing = notes;

  const register = (midiNote: number, velocity: number) => {
    let handle: VoiceHandle | null = null;
    handle = voice.playNote(
      ctx,
      destination,
      midiNote,
      start,
      PREVIEW_SECONDS,
      velocity,
      () => {
        if (handle) {
          activeHandles = activeHandles.filter((active) => active !== handle);
        }
      },
    );
    activeHandles.push(handle);
  };

  for (const note of notes) {
    register(note, PREVIEW_VELOCITY);
  }
  register(bassMidiNote(slot, tonic), BASS_VELOCITY);
}

/**
 * Play a short 600 ms preview of `slot` with the currently selected instrument.
 * Repeated taps cut the previous preview so previews never pile up.
 */
export function auditionChord(
  slot: ChordSlot,
  tonic: number,
  sound: SoundId,
): void {
  trigger(slot, tonic, sound);
}

/** Forget the preview's voice-leading history (e.g. after loading a song). */
export function resetAuditionVoicing(): void {
  lastVoicing = null;
}
