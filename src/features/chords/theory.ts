import type { ChordSlot, Quality } from './types';

export const QUALITY_INTERVALS: Record<Quality, readonly number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dim: [0, 3, 6],
  sus4: [0, 5, 7],
};

export function slotPitchClass(slot: ChordSlot, tonic: number): number {
  return (tonic + slot.semitone) % 12;
}

export function chordPitchClasses(slot: ChordSlot, tonic: number): number[] {
  return QUALITY_INTERVALS[slot.quality].map(
    (interval) => (tonic + slot.semitone + interval) % 12,
  );
}
