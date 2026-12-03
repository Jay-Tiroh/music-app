import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import {
  APP_SCHEMA_VERSION,
  DEFAULT_BPM,
  DEFAULT_PROGRESSION_NAME,
  DEFAULT_SOUND,
  DEFAULT_TONIC,
  MAX_BPM,
  MIN_BPM,
} from "@/core/config/app";
import { zustandStorage } from "@/core/storage/mmkv";
import { progressionRepository } from "@/core/storage/progressionRepository";
import { createId, now } from "@/core/utils/id";
import { clamp } from "@/core/utils/math";
import type { ChordSlot, Quality } from "@/features/chords/types";
import {
  decodeAndCacheLoop,
  loopFileExists,
} from "@/features/loops/loopSession";
import type { LoopFile, LoopLoadStatus } from "@/features/loops/types";

import { DEFAULT_TIME_SIGNATURE } from "./timeSignature";
import type { Mode, Progression, SoundId, TimeSignature } from "./types";
import { progressionSchema } from "./validation";

function createDefaultSlots(): ChordSlot[] {
  // New chords fill exactly one bar so a fresh progression is a clean loop.
  const beats = DEFAULT_TIME_SIGNATURE.beatsPerBar;

  return [
    { semitone: 0, quality: "maj", beats },
    { semitone: 5, quality: "maj", beats },
    { semitone: 7, quality: "maj", beats },
    { semitone: 0, quality: "maj", beats },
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

/** Keep the persisted loop snapshot complete, defaulting legacy volume to 1. */
function normalizeLoop(loop?: LoopFile | null): LoopFile | undefined {
  if (!loop) {
    return undefined;
  }

  return {
    ...loop,
    volume: clamp(loop.volume ?? 1, 0, 1),
  };
}

interface ProgressionEditorState {
  progression: Progression;
  /**
   * Saved entry this editor is bound to. `null` means the editor is a new,
   * unsaved progression, so Save mints a fresh id instead of overwriting.
   */
  loadedId: string | null;
  /** Index of the chord slot the picker currently edits. */
  activeSlotIndex: number;
  /** Repeat the progression while playing. Distinct from `Progression.loop`. */
  loopEnabled: boolean;
  /** Transient import state for loop audio; never persisted. */
  loopStatus: LoopLoadStatus;
  loopError: string | null;
  setLoopStatus: (status: LoopLoadStatus, error?: string | null) => void;
  /** Play a synthesized click with the loop. */
  metronomeEnabled: boolean;
  /** Snap playback start/stop to whole bars instead of firing immediately. */
  quantizeEnabled: boolean;
  setName: (name: string) => void;
  setTonic: (tonic: number) => void;
  setMode: (mode: Mode) => void;
  setBpm: (bpm: number) => void;
  setTimeSignature: (timeSignature: TimeSignature) => void;
  setSound: (sound: SoundId) => void;
  setLoopEnabled: (enabled: boolean) => void;
  setMetronomeEnabled: (enabled: boolean) => void;
  setQuantizeEnabled: (enabled: boolean) => void;
  setLoop: (loop: LoopFile | undefined) => void;
  setActiveSlotIndex: (index: number) => void;
  updateSlot: (index: number, patch: Partial<ChordSlot>) => void;
  setSlotQuality: (index: number, quality: Quality) => void;
  addSlot: () => void;
  removeSlot: (index: number) => void;
  duplicateSlot: (index: number) => void;
  splitSlot: (index: number) => void;
  clearSlot: (index: number) => void;
  loadProgression: (progression: Progression) => void;
  reset: () => void;
  /** Update the loaded entry, or save a new one if nothing is loaded. */
  save: () => Promise<Progression>;
  /** Always mint a new id and save a separate copy. */
  saveCopy: () => Promise<Progression>;
}

/** Subset of the editor that survives an app restart. */
interface PersistedProgressionState {
  progression: Progression;
  loadedId: string | null;
  activeSlotIndex: number;
  loopEnabled: boolean;
  metronomeEnabled: boolean;
  quantizeEnabled: boolean;
}

export const useProgressionStore = create<ProgressionEditorState>()(
  persist(
    (set, get) => ({
      progression: createDefaultProgression(),
      loadedId: null,
      activeSlotIndex: 0,
      loopEnabled: true,
      loopStatus: "idle",
      loopError: null,
      metronomeEnabled: false,
      quantizeEnabled: true,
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
        set((state) => {
          const previous = state.progression.timeSignature;
          const next: TimeSignature = {
            beatsPerBar: clamp(Math.round(timeSignature.beatsPerBar), 1, 16),
            beatUnit: timeSignature.beatUnit,
          };
          const previousBar = Math.max(1, previous.beatsPerBar);

          // Re-flow chords that fill whole bars so a 4/4 progression becomes
          // four equally-spaced chords in 3/4 rather than an awkward loop.
          const slots =
            previousBar === next.beatsPerBar
              ? state.progression.slots
              : state.progression.slots.map((slot) => {
                  if (slot.beats % previousBar !== 0) {
                    return slot;
                  }

                  const bars = slot.beats / previousBar;
                  return { ...slot, beats: bars * next.beatsPerBar };
                });

          return {
            progression: withUpdate(state.progression, {
              timeSignature: next,
              slots,
            }),
          };
        }),
      setSound: (sound) =>
        set((state) => ({
          progression: withUpdate(state.progression, { sound }),
        })),
      setLoopEnabled: (loopEnabled) => set({ loopEnabled }),
      setMetronomeEnabled: (metronomeEnabled) => set({ metronomeEnabled }),
      setQuantizeEnabled: (quantizeEnabled) => set({ quantizeEnabled }),
      setLoopStatus: (loopStatus, loopError = null) =>
        set({ loopStatus, loopError }),
      setLoop: (loop) =>
        set((state) => {
          const normalized = normalizeLoop(loop);
          return {
            progression: withUpdate(state.progression, { loop: normalized }),
            loopStatus: normalized ? "ready" : "idle",
            loopError: null,
          };
        }),
      setActiveSlotIndex: (index) =>
        set((state) => ({
          activeSlotIndex: clamp(
            Math.trunc(index),
            0,
            Math.max(0, state.progression.slots.length - 1),
          ),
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
        set((state) => {
          const slots = [
            ...state.progression.slots,
            {
              semitone: 0,
              quality: "maj" as Quality,
              beats: Math.max(1, state.progression.timeSignature.beatsPerBar),
            },
          ];

          return {
            progression: withUpdate(state.progression, { slots }),
            activeSlotIndex: slots.length - 1,
          };
        }),
      removeSlot: (index) =>
        set((state) => {
          if (state.progression.slots.length <= 1) {
            return state;
          }

          const slots = state.progression.slots.filter(
            (_, slotIndex) => slotIndex !== index,
          );

          return {
            progression: withUpdate(state.progression, { slots }),
            activeSlotIndex: clamp(
              state.activeSlotIndex > index
                ? state.activeSlotIndex - 1
                : state.activeSlotIndex,
              0,
              slots.length - 1,
            ),
          };
        }),
      duplicateSlot: (index) =>
        set((state) => {
          const slot = state.progression.slots[index];
          if (!slot) {
            return state;
          }

          const slots = [...state.progression.slots];
          slots.splice(index + 1, 0, { ...slot });

          return {
            progression: withUpdate(state.progression, { slots }),
            activeSlotIndex: index + 1,
          };
        }),
      splitSlot: (index) =>
        set((state) => {
          const slot = state.progression.slots[index];
          if (!slot) {
            return state;
          }

          const beats = Math.max(1, Math.round(slot.beats));
          if (beats < 2) {
            return state;
          }

          const first = Math.floor(beats / 2);
          const slots = [...state.progression.slots];
          slots.splice(
            index,
            1,
            { ...slot, beats: first },
            { ...slot, beats: beats - first },
          );

          return {
            progression: withUpdate(state.progression, { slots }),
            activeSlotIndex: index,
          };
        }),
      clearSlot: (index) =>
        set((state) => {
          const tonicQuality: Quality =
            state.progression.mode === "minor" ? "min" : "maj";
          const slots = state.progression.slots.map((slot, slotIndex) =>
            slotIndex === index
              ? { ...slot, semitone: 0, quality: tonicQuality }
              : slot,
          );

          return { progression: withUpdate(state.progression, { slots }) };
        }),
      loadProgression: (progression) => {
        const loop = normalizeLoop(progression.loop);

        if (loop && !loopFileExists(loop.uri)) {
          set({
            progression: { ...progression, loop: undefined, updatedAt: now() },
            loadedId: progression.id,
            activeSlotIndex: 0,
            loopStatus: "error",
            loopError: "Attached loop file was not found on device",
          });
          return;
        }

        set({
          progression: { ...progression, loop, updatedAt: now() },
          loadedId: progression.id,
          activeSlotIndex: 0,
          loopStatus: loop ? "decoding" : "idle",
          loopError: null,
        });

        if (!loop) {
          return;
        }

        void decodeAndCacheLoop(loop).then((result) => {
          const current = get();
          if (current.progression.loop?.uri !== loop.uri) {
            return;
          }

          if (result.ok) {
            set({ loopStatus: "ready", loopError: null });
            return;
          }

          set({
            progression: {
              ...current.progression,
              loop: undefined,
              updatedAt: now(),
            },
            loopStatus: "error",
            loopError: result.message ?? "Could not load the attached loop",
          });
        });
      },
      reset: () =>
        set({
          progression: createDefaultProgression(),
          loadedId: null,
          activeSlotIndex: 0,
          loopStatus: "idle",
          loopError: null,
        }),
      save: async () => {
        const state = get();
        const timestamp = now();
        const id = state.loadedId ?? createId("progression");
        const loop = normalizeLoop(state.progression.loop);
        const saved: Progression = state.loadedId
          ? { ...state.progression, id, loop, updatedAt: timestamp }
          : {
              ...state.progression,
              id,
              loop,
              createdAt: timestamp,
              updatedAt: timestamp,
            };

        set({ progression: saved, loadedId: id });
        await progressionRepository.save(saved);
        return saved;
      },
      saveCopy: async () => {
        const current = get().progression;
        const timestamp = now();
        const id = createId("progression");
        const name = current.name.endsWith(" copy")
          ? current.name
          : `${current.name} copy`;
        const saved: Progression = {
          ...current,
          id,
          name,
          loop: normalizeLoop(current.loop),
          createdAt: timestamp,
          updatedAt: timestamp,
        };

        set({ progression: saved, loadedId: id });
        await progressionRepository.save(saved);
        return saved;
      },
    }),
    {
      name: "progression-editor",
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: (state): PersistedProgressionState => ({
        progression: state.progression,
        loadedId: state.loadedId,
        activeSlotIndex: state.activeSlotIndex,
        loopEnabled: state.loopEnabled,
        metronomeEnabled: state.metronomeEnabled,
        quantizeEnabled: state.quantizeEnabled,
      }),
      // Validate anything read back from storage so a bad write can never crash
      // the editor; fall back to the current defaults instead.
      merge: (persisted, current) => {
        const saved = persisted as
          Partial<PersistedProgressionState> | undefined;
        if (!saved?.progression) {
          return current;
        }

        const parsed = progressionSchema.safeParse(saved.progression);
        if (!parsed.success) {
          return current;
        }

        return {
          ...current,
          ...saved,
          progression: {
            ...parsed.data,
            loop: normalizeLoop(parsed.data.loop),
          },
          loadedId: typeof saved.loadedId === "string" ? saved.loadedId : null,
          activeSlotIndex: clamp(
            Math.trunc(saved.activeSlotIndex ?? 0),
            0,
            Math.max(0, parsed.data.slots.length - 1),
          ),
        };
      },
    },
  ),
);
