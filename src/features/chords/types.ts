export type Quality = 'maj' | 'min' | '7' | 'maj7' | 'min7' | 'dim' | 'sus4';

export interface ChordSlot {
  semitone: number;
  quality: Quality;
  beats: number;
}

export const QUALITY_OPTIONS: readonly Quality[] = [
  'maj',
  'min',
  '7',
  'maj7',
  'min7',
  'dim',
  'sus4',
];

export const QUALITY_LABELS: Record<Quality, string> = {
  maj: 'Major',
  min: 'Minor',
  '7': 'Dominant 7th',
  maj7: 'Major 7th',
  min7: 'Minor 7th',
  dim: 'Diminished',
  sus4: 'Suspended 4th',
};

export function isQuality(value: string): value is Quality {
  return QUALITY_OPTIONS.some((quality) => quality === value);
}
