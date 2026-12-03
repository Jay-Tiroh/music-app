import { File } from "expo-file-system";

import { loadLoop } from "@/features/playback/loopAudio";

import type { LoopFile } from "./types";

export function loopFileExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export interface DecodeLoopResult {
  ok: boolean;
  message?: string;
}

/**
 * Ensure a saved/loaded loop has an existing file and a decoded buffer in the
 * playback cache. The caller owns status/notice updates.
 */
export async function decodeAndCacheLoop(
  loop: LoopFile,
): Promise<DecodeLoopResult> {
  if (!loopFileExists(loop.uri)) {
    return {
      ok: false,
      message: "Attached loop file was not found on device",
    };
  }

  const buffer = await loadLoop(loop.uri);
  if (!buffer) {
    return {
      ok: false,
      message: "Could not decode the attached loop audio",
    };
  }

  return { ok: true };
}
