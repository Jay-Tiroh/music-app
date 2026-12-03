import { Image } from "react-native";
import { decodeAudioData } from "react-native-audio-api";

import type { SoundId } from "@/features/progression/types";

import { SAMPLES } from "./manifest";
import type { DecodedSampleMap } from "./types";

/** Files are rendered at 44.1 kHz mono by scripts/render-samples.py. */
const SAMPLE_RATE = 44100;

/**
 * Number of files decoded concurrently. The native decoder is a shared
 * singleton, so a small batch keeps it busy without overwhelming it.
 */
const DECODE_BATCH_SIZE = 4;

/** Every bundled preset, prewarmed during app boot. */
export const SOUND_IDS: readonly SoundId[] = ["keys", "pad", "organ", "pluck"];

export type SoundLoadStatus =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "loaded"; noteCount: number }
  | { state: "error"; message: string };

const IDLE_STATUS: SoundLoadStatus = { state: "idle" };

const decoded = new Map<SoundId, DecodedSampleMap>();
const pending = new Map<SoundId, Promise<boolean>>();
const statuses = new Map<SoundId, SoundLoadStatus>();
const listeners = new Set<() => void>();

function setStatus(sound: SoundId, status: SoundLoadStatus): void {
  statuses.set(sound, status);
  for (const listener of listeners) {
    listener();
  }
}

/** Current load state for a preset, used to drive UI and diagnostics. */
export function getSoundStatus(sound: SoundId): SoundLoadStatus {
  return statuses.get(sound) ?? IDLE_STATUS;
}

/** Subscribe to any preset's status change. Returns an unsubscribe function. */
export function subscribeSoundStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True once a preset has been decoded successfully. */
export function isSoundLoaded(sound: SoundId): boolean {
  return decoded.has(sound);
}

/** Decoded buffers for a preset, or undefined if not loaded yet. */
export function getDecodedSamples(
  sound: SoundId,
): DecodedSampleMap | undefined {
  return decoded.get(sound);
}

/** True once at least one preset is available to play. */
export function hasLoadedSound(): boolean {
  return decoded.size > 0;
}

/**
 * Sound to play for `preferred`. If it failed to load but another preset is
 * ready, that preset is used so a failed decode never silences the transport.
 */
export function getPlayableSound(preferred: SoundId): SoundId {
  if (decoded.has(preferred)) {
    return preferred;
  }

  for (const sound of SOUND_IDS) {
    if (decoded.has(sound)) {
      return sound;
    }
  }

  return preferred;
}

/** Resolve the `require()`d asset to a URI the decoder can read. */
function resolveAssetUri(assetId: number): string {
  const uri = Image.resolveAssetSource(assetId)?.uri;
  if (!uri) {
    throw new Error(`Could not resolve the bundled asset (id ${assetId})`);
  }
  return uri;
}

/**
 * Decode every rendered file for a preset and cache the buffers.
 *
 * Resolves to `true` when the samples are ready and `false` when decoding
 * failed. A failed decode is never cached, so calling again retries from
 * scratch instead of permanently falling back to silence.
 *
 * Files are decoded concurrently in small batches. Once app boot prewarms every
 * preset, switching sounds mid-playback is a synchronous in-memory lookup.
 */
export function ensureSoundLoaded(sound: SoundId): Promise<boolean> {
  const inFlight = pending.get(sound);
  if (inFlight) {
    return inFlight;
  }

  if (decoded.has(sound)) {
    return Promise.resolve(true);
  }

  const entries = Object.entries(SAMPLES[sound]);

  if (entries.length === 0) {
    const message = `No samples are bundled for "${sound}".`;
    console.warn(`[samples] ${message}`);
    setStatus(sound, { state: "error", message });
    return Promise.resolve(false);
  }

  setStatus(sound, { state: "loading" });

  const task = (async () => {
    const result: DecodedSampleMap = {};

    for (let offset = 0; offset < entries.length; offset += DECODE_BATCH_SIZE) {
      const batch = entries.slice(offset, offset + DECODE_BATCH_SIZE);
      const buffers = await Promise.all(
        batch.map(async ([midiKey, assetId]) => {
          try {
            const buffer = await decodeAudioData(
              resolveAssetUri(assetId),
              SAMPLE_RATE,
            );
            return { midiKey: Number(midiKey), buffer };
          } catch (error) {
            const detail =
              error instanceof Error ? error.message : String(error);
            throw new Error(`MIDI note ${midiKey}: ${detail}`);
          }
        }),
      );

      for (const { midiKey, buffer } of buffers) {
        result[midiKey] = buffer;
      }
    }

    decoded.set(sound, result);
    setStatus(sound, {
      state: "loaded",
      noteCount: Object.keys(result).length,
    });
    return true;
  })()
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[samples] failed to load "${sound}": ${message}`, error);
      // Leave the preset undecoded so a later call (or Retry) can succeed.
      setStatus(sound, { state: "error", message });
      return false;
    })
    .finally(() => {
      pending.delete(sound);
    });

  pending.set(sound, task);
  return task;
}

/** Preload a preset ahead of playback (e.g. when the user changes sound). */
export function preloadSound(sound: SoundId): Promise<boolean> {
  return ensureSoundLoaded(sound);
}

/**
 * Decode and cache every bundled preset. Called during app boot while the
 * splash screen is still visible, so no tap ever waits on the decoder.
 * Presets are warmed sequentially, but each preset's files decode in batches.
 */
export async function prewarmAllSounds(): Promise<void> {
  for (const sound of SOUND_IDS) {
    if (!decoded.has(sound)) {
      await ensureSoundLoaded(sound);
    }
  }
}

/** Re-attempt a preset that previously failed to load. */
export function retrySound(sound: SoundId): Promise<boolean> {
  decoded.delete(sound);
  statuses.delete(sound);
  return ensureSoundLoaded(sound);
}
