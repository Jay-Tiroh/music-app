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
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

export interface ProgressionRepository {
  getAll(): Promise<Progression[]>;
  getById(id: string): Promise<Progression | null>;
  save(progression: Progression): Promise<void>;
  delete(id: string): Promise<void>;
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

  delete(id: string): Promise<void> {
    appStorage.remove(keyFor(id));
    return Promise.resolve();
  }
}

export const progressionRepository: ProgressionRepository =
  new MmkvProgressionRepository();
