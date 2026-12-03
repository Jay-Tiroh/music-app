import { Platform } from "react-native";

import {
  AudioManager,
  PlaybackNotificationManager,
} from "react-native-audio-api";

import { NOTE_NAMES_SHARP } from "@/features/chords/notation";
import { formatTimeSignature } from "@/features/progression/timeSignature";
import type { Progression } from "@/features/progression/types";

export type MediaPlaybackState = "playing" | "paused";

export interface MediaControlHandlers {
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
}

type Subscription = { remove: () => void };

let subscriptions: Subscription[] = [];
let sessionGeneration = 0;
let sessionDesiredVisible = false;

function subtitleFor(progression: Progression): string {
  const key = NOTE_NAMES_SHARP[progression.tonic] ?? "C";
  return `${key} ${progression.mode} · ${progression.bpm} BPM · ${formatTimeSignature(
    progression.timeSignature,
  )}`;
}

async function ensureNotificationPermission(): Promise<void> {
  if (Platform.OS !== "android") {
    return;
  }

  try {
    const status = await AudioManager.checkNotificationPermissions();
    if (status === "Undetermined") {
      await AudioManager.requestNotificationPermissions();
    }
  } catch {
    // The notification may still appear in the task-manager foreground service.
  }
}

/** Create/update the Android notification and iOS Now Playing entry. */
export async function showMediaSession(
  progression: Progression,
  state: MediaPlaybackState,
): Promise<void> {
  if (Platform.OS === "web") {
    return;
  }

  const generation = ++sessionGeneration;
  sessionDesiredVisible = true;
  await ensureNotificationPermission();

  try {
    await PlaybackNotificationManager.show({
      title: progression.name || "Untitled progression",
      artist: subtitleFor(progression),
      album: "Music App",
      state,
    });

    if (generation !== sessionGeneration || !sessionDesiredVisible) {
      if (!sessionDesiredVisible) {
        await PlaybackNotificationManager.hide().catch(() => {});
      }
      return;
    }

    await Promise.allSettled([
      PlaybackNotificationManager.enableControl("play", true),
      PlaybackNotificationManager.enableControl("pause", true),
      PlaybackNotificationManager.enableControl("stop", true),
      PlaybackNotificationManager.enableControl("nextTrack", false),
      PlaybackNotificationManager.enableControl("previousTrack", false),
      PlaybackNotificationManager.enableControl("skipForward", false),
      PlaybackNotificationManager.enableControl("skipBackward", false),
      PlaybackNotificationManager.enableControl("seekTo", false),
    ]);

    if (generation !== sessionGeneration && !sessionDesiredVisible) {
      await PlaybackNotificationManager.hide().catch(() => {});
    }
  } catch {
    // Media controls are best-effort; audio playback should continue.
  }
}

/** Hide Android's notification/foreground service. */
export function hideMediaSession(): void {
  if (Platform.OS === "web") {
    return;
  }

  sessionGeneration += 1;
  sessionDesiredVisible = false;
  void PlaybackNotificationManager.hide().catch(() => {
    // Already hidden.
  });
}

export function unsubscribeMediaControls(): void {
  for (const subscription of subscriptions) {
    subscription.remove();
  }
  subscriptions = [];
}

/** Wire lock-screen/notification Play, Pause, and Stop actions. */
export function subscribeMediaControls(handlers: MediaControlHandlers): void {
  if (Platform.OS === "web") {
    return;
  }

  unsubscribeMediaControls();

  const entries: [string, () => void][] = [
    ["playbackNotificationPlay", handlers.onPlay],
    ["playbackNotificationPause", handlers.onPause],
    ["playbackNotificationStop", handlers.onStop],
  ];

  for (const [eventName, handler] of entries) {
    const subscription = PlaybackNotificationManager.addEventListener(
      eventName as Parameters<
        typeof PlaybackNotificationManager.addEventListener
      >[0],
      handler,
    );
    if (subscription) {
      subscriptions.push(subscription);
    }
  }
}
