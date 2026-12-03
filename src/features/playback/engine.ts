import type { Progression, TimeSignature } from "@/features/progression/types";

export interface ChordLooperState {
  progression: Progression | null;
  timeSignature: TimeSignature;
  isPlaying: boolean;
}

export type GetChordLooperState = () => ChordLooperState;

export class ChordLooper {
  private readonly getState: GetChordLooperState;

  constructor(getState: GetChordLooperState) {
    this.getState = getState;
  }

  start(): void {
    // TODO: schedule the progression loop with react-native-audio-api.
    // TODO: read the current progression, bpm, sound and loop from this.getState().
    void this.getState;
  }

  stop(): void {
    // TODO: stop every scheduled audio node and reset the loop position.
  }
}
