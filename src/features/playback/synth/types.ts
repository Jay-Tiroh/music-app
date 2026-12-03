import type { AudioContext, AudioNode } from "react-native-audio-api";

/** Handle to a scheduled note, used to fade it out early on stop(). */
export interface VoiceHandle {
  /** Fade to silence and stop the underlying oscillators by `time`. */
  stop(time: number): void;
}

/** A single preset's note renderer. */
export interface SynthVoice {
  playNote(
    ctx: AudioContext,
    destination: AudioNode,
    midiNote: number,
    startTime: number,
    duration: number,
    velocity: number,
    onEnded?: () => void,
  ): VoiceHandle;
}
