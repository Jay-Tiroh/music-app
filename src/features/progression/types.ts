import type { EntityId, Timestamp } from "@/core/types";
import type { ChordSlot } from "@/features/chords/types";
import type { LoopFile } from "@/features/loops/types";

export type Mode = "major" | "minor";

export type SoundId = "keys" | "pad" | "organ" | "pluck";

export type TimeSignature = { beatsPerBar: number; beatUnit: 4 | 8 };

export interface Progression {
  id: EntityId;
  name: string;
  tonic: number;
  mode: Mode;
  slots: ChordSlot[];
  bpm: number;
  timeSignature: TimeSignature;
  sound: SoundId;
  loop?: LoopFile;
  schemaVersion: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
