import { File } from "expo-file-system";

import type { Progression } from "@/features/progression/types";
import { progressionSchema } from "@/features/progression/validation";

import { appStorage } from "./mmkv";

const KEY_PREFIX = "progression:";

function keyFor(id: string): string {
  return `${KEY_PREFIX}${id}`;
}

function decode(raw: string | undefined): Progression | undefined {
  if (!raw) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const result = progressionSchema.safeParse(parsed);
    if (!result.success) {
      return undefined;
    }

    // `loop: null` is accepted for backward compatibility; normalize it away.
    return { ...result.data, loop: result.data.loop ?? undefined };
  } catch {
    return undefined;
  }
}

export interface ProgressionRepository {
  getAll(): Promise<Progression[]>;
  getById(id: string): Promise<Progression | null>;
  save(progression: Progression): Promise<void>;
  /**
   * Delete a saved progression. Its audio file is removed only when no other
   * saved progression and no active draft reference the same URI.
   */
  delete(id: string, activeLoopUri?: string | null): Promise<void>;
}

export class MmkvProgressionRepository implements ProgressionRepository {
  getAll(): Promise<Progression[]> {
    const progressions = appStorage
      .getAllKeys()
      .filter((key) => key.startsWith(KEY_PREFIX))
      .map((key) => decode(appStorage.getString(key)))
      .filter(
        (progression): progression is Progression => progression !== undefined,
      );

    return Promise.resolve(progressions);
  }

  getById(id: string): Promise<Progression | null> {
    return Promise.resolve(decode(appStorage.getString(keyFor(id))) ?? null);
  }

  save(progression: Progression): Promise<void> {
    appStorage.set(keyFor(progression.id), JSON.stringify(progression));
    return Promise.resolve();
  }

  async delete(id: string, activeLoopUri?: string | null): Promise<void> {
    const target = decode(appStorage.getString(keyFor(id)));
    appStorage.remove(keyFor(id));

    const uri = target?.loop?.uri;
    if (!uri || uri === activeLoopUri) {
      return;
    }

    const remaining = await this.getAll();
    if (remaining.some((progression) => progression.loop?.uri === uri)) {
      return;
    }

    try {
      const file = new File(uri);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // The file may already be gone or owned by another app.
    }
  }
}

export const progressionRepository: ProgressionRepository =
  new MmkvProgressionRepository();
