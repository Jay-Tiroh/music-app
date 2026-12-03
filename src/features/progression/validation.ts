import { z } from "zod";

import type { Progression } from "./types";

const qualitySchema = z.enum([
  "maj",
  "min",
  "7",
  "maj7",
  "min7",
  "dim",
  "sus4",
]);

const modeSchema = z.enum(["major", "minor"]);

const soundSchema = z.enum(["keys", "pad", "organ", "pluck"]);

const timeSignatureSchema = z.object({
  beatsPerBar: z.number().int().min(1).max(16),
  beatUnit: z.union([z.literal(4), z.literal(8)]),
});

const chordSlotSchema = z.object({
  semitone: z.number().int().min(0).max(11),
  quality: qualitySchema,
  beats: z.number().positive(),
});

const loopSchema = z.object({
  uri: z.string().min(1),
  name: z.string().min(1),
  bars: z.number().int().positive(),
  durationSeconds: z.number().positive().optional(),
  trimStartSeconds: z.number().nonnegative().optional(),
  volume: z.number().min(0).max(1).optional(),
});

export const progressionSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  tonic: z.number().int().min(0).max(11),
  mode: modeSchema,
  slots: z.array(chordSlotSchema),
  bpm: z.number().positive(),
  timeSignature: timeSignatureSchema.default({ beatsPerBar: 4, beatUnit: 4 }),
  sound: soundSchema,
  loop: loopSchema.nullable().optional(),
  schemaVersion: z.number().int().positive(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export function parseProgression(value: unknown): Progression {
  const parsed = progressionSchema.parse(value);
  // `loop: null` is accepted for backward compatibility; normalize it away so
  // the inferred type matches `Progression`.
  return { ...parsed, loop: parsed.loop ?? undefined };
}

export function safeParseProgression(value: unknown) {
  return progressionSchema.safeParse(value);
}
