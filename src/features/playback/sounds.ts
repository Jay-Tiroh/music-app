import type { SoundId } from '@/features/progression/types';

export interface SoundPreset {
  id: SoundId;
  name: string;
  description: string;
}

export const SOUND_PRESETS: Record<SoundId, SoundPreset> = {
  keys: {
    id: 'keys',
    name: 'Keys',
    description: 'Clean electric piano',
  },
  pad: {
    id: 'pad',
    name: 'Pad',
    description: 'Soft sustained strings',
  },
  organ: {
    id: 'organ',
    name: 'Organ',
    description: 'Bright drawbar organ',
  },
  pluck: {
    id: 'pluck',
    name: 'Pluck',
    description: 'Short percussive pluck',
  },
};

export const SOUND_PRESET_LIST: readonly SoundPreset[] = Object.values(SOUND_PRESETS);

export function getSoundPreset(id: SoundId): SoundPreset {
  return SOUND_PRESETS[id];
}
