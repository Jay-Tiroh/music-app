import { create } from "zustand";

import {
  APP_SCHEMA_VERSION,
  DEFAULT_BEATS_PER_SLOT,
  DEFAULT_BPM,
  DEFAULT_PROGRESSION_NAME,
  DEFAULT_SOUND,
  DEFAULT_TONIC,
  MAX_BPM,
  MIN_BPM,
} from "@/core/config/app";
import { progressionRepository } from "@/core/storage/progressionRepository";
import { createId, now } from "@/core/utils/id";
import { clamp } from "@/core/utils/math";
import type { ChordSlot, Quality } from "@/features/chords/types";
import type { LoopFile } from "@/features/loops/types";

import { DEFAULT_TIME_SIGNATURE } from "./timeSignature";
import type { Mode, Progression, SoundId, TimeSignature } from "./types";

function createDefaultSlots(): ChordSlot[] {
  return [
    { semitone: 0, quality: "maj", beats: DEFAULT_BEATS_PER_SLOT },
    { semitone: 5, quality: "maj", beats: DEFAULT_BEATS_PER_SLOT },
    { semitone: 7, quality: "maj", beats: DEFAULT_BEATS_PER_SLOT },
    { semitone: 0, quality: "maj", beats: DEFAULT_BEATS_PER_SLOT },
  ];
}

export function createDefaultProgression(): Progression {
  const timestamp = now();

  return {
    id: createId("progression"),
    name: DEFAULT_PROGRESSION_NAME,
    tonic: DEFAULT_TONIC,
    mode: "major",
    slots: createDefaultSlots(),
    bpm: DEFAULT_BPM,
    timeSignature: { ...DEFAULT_TIME_SIGNATURE },
    sound: DEFAULT_SOUND,
    schemaVersion: APP_SCHEMA_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function withUpdate(
  progression: Progression,
  patch: Partial<Progression>,
): Progression {
  return { ...progression, ...patch, updatedAt: now() };
}

interface ProgressionEditorState {
  progression: Progression;
  setName: (name: string) => void;
  setTonic: (tonic: number) => void;
  setMode: (mode: Mode) => void;
  setBpm: (bpm: number) => void;
  setTimeSignature: (timeSignature: TimeSignature) => void;
  setSound: (sound: SoundId) => void;
  setLoop: (loop: LoopFile | undefined) => void;
  updateSlot: (index: number, patch: Partial<ChordSlot>) => void;
  setSlotQuality: (index: number, quality: Quality) => void;
  addSlot: () => void;
  removeSlot: (index: number) => void;
  reset: () => void;
  save: () => Promise<void>;
}

export const useProgressionStore = create<ProgressionEditorState>()(
  (set, get) => ({
    progression: createDefaultProgression(),
    setName: (name) =>
      set((state) => ({
        progression: withUpdate(state.progression, { name }),
      })),
    setTonic: (tonic) =>
      set((state) => ({
        progression: withUpdate(state.progression, {
          tonic: clamp(Math.trunc(tonic), 0, 11),
        }),
      })),
    setMode: (mode) =>
      set((state) => ({
        progression: withUpdate(state.progression, { mode }),
      })),
    setBpm: (bpm) =>
      set((state) => ({
        progression: withUpdate(state.progression, {
          bpm: clamp(Math.round(bpm), MIN_BPM, MAX_BPM),
        }),
      })),
    setTimeSignature: (timeSignature) =>
      set((state) => ({
        progression: withUpdate(state.progression, { timeSignature }),
      })),
    setSound: (sound) =>
      set((state) => ({
        progression: withUpdate(state.progression, { sound }),
      })),
    setLoop: (loop) =>
      set((state) => ({
        progression: withUpdate(state.progression, { loop }),
      })),
    updateSlot: (index, patch) =>
      set((state) => {
        const slots = state.progression.slots.map((slot, slotIndex) => {
          if (slotIndex !== index) {
            return slot;
          }

          return {
            semitone:
              patch.semitone === undefined
                ? slot.semitone
                : clamp(Math.trunc(patch.semitone), 0, 11),
            quality: patch.quality ?? slot.quality,
            beats:
              patch.beats === undefined
                ? slot.beats
                : Math.max(1, Math.round(patch.beats)),
          };
        });

        return { progression: withUpdate(state.progression, { slots }) };
      }),
    setSlotQuality: (index, quality) =>
      set((state) => {
        const slots = state.progression.slots.map((slot, slotIndex) =>
          slotIndex === index ? { ...slot, quality } : slot,
        );

        return { progression: withUpdate(state.progression, { slots }) };
      }),
    addSlot: () =>
      set((state) => ({
        progression: withUpdate(state.progression, {
          slots: [
            ...state.progression.slots,
            { semitone: 0, quality: "maj", beats: DEFAULT_BEATS_PER_SLOT },
          ],
        }),
      })),
    removeSlot: (index) =>
      set((state) => {
        if (state.progression.slots.length <= 1) {
          return state;
        }

        return {
          progression: withUpdate(state.progression, {
            slots: state.progression.slots.filter(
              (_, slotIndex) => slotIndex !== index,
            ),
          }),
        };
      }),
    reset: () => set({ progression: createDefaultProgression() }),
    save: () => progressionRepository.save(get().progression),
  }),
);
