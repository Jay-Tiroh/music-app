import { create } from "zustand";

interface PlaybackState {
  /** True while the looper is running. */
  isPlaying: boolean;
  /** Index of the chord slot that is currently sounding, if any. */
  activeSlotIndex: number | null;
  /** Bar the playhead is inside, so only that cell's highlight updates. */
  activeBarIndex: number | null;
  setPlaying: (isPlaying: boolean) => void;
  setActiveSlotIndex: (index: number | null) => void;
  setActivePosition: (
    slotIndex: number | null,
    barIndex: number | null,
  ) => void;
  reset: () => void;
}

/**
 * Transient UI state for playback. Kept separate from the progression editor
 * store because it is not persisted and changes many times per second.
 */
export const usePlaybackStore = create<PlaybackState>()((set) => ({
  isPlaying: false,
  activeSlotIndex: null,
  activeBarIndex: null,
  setPlaying: (isPlaying) => set({ isPlaying }),
  setActiveSlotIndex: (activeSlotIndex) => set({ activeSlotIndex }),
  setActivePosition: (activeSlotIndex, activeBarIndex) =>
    set({ activeSlotIndex, activeBarIndex }),
  reset: () =>
    set({ isPlaying: false, activeSlotIndex: null, activeBarIndex: null }),
}));
