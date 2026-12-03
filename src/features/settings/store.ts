import { create } from 'zustand';

import { zustandStorage } from '@/core/storage/mmkv';
import type { Accidental, NotationStyle } from '@/features/chords/notation';
import { DEFAULT_SOLFA_LABELS } from '@/features/chords/notation';
import { createJSONStorage, persist } from 'zustand/middleware';

interface SettingsState {
  accidental: Accidental;
  notation: NotationStyle;
  solfaLabels: string[];
  setAccidental: (accidental: Accidental) => void;
  setNotation: (notation: NotationStyle) => void;
  setSolfaLabel: (index: number, label: string) => void;
  resetSolfaLabels: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      accidental: 'sharp',
      notation: 'names',
      solfaLabels: [...DEFAULT_SOLFA_LABELS],
      setAccidental: (accidental) => set({ accidental }),
      setNotation: (notation) => set({ notation }),
      setSolfaLabel: (index, label) =>
        set((state) => {
          if (index < 0 || index >= state.solfaLabels.length) {
            return state;
          }

          return {
            solfaLabels: state.solfaLabels.map((existing, labelIndex) =>
              labelIndex === index ? label : existing,
            ),
          };
        }),
      resetSolfaLabels: () => set({ solfaLabels: [...DEFAULT_SOLFA_LABELS] }),
    }),
    {
      name: 'settings',
      storage: createJSONStorage(() => zustandStorage),
    },
  ),
);
