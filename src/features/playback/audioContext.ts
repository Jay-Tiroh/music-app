import { Platform } from "react-native";

import { AudioContext, AudioManager } from "react-native-audio-api";

let context: AudioContext | null = null;
let sessionConfigured = false;

/**
 * One-time audio session setup. Kept in a single place so every consumer shares
 * the same policy.
 *
 * iOS: category `playback` so sound is audible regardless of the silent switch.
 * `mixWithOthers` keeps other apps playing instead of taking exclusive focus.
 * Android: audio focus is acquired per-playback via `setAudioSessionActivity`.
 */
function configureSession(): void {
  if (sessionConfigured) {
    return;
  }
  sessionConfigured = true;

  AudioManager.setSystemOptions({
    ios: {
      category: "playback",
      mode: "default",
      options: ["mixWithOthers"],
      notifyOthersOnDeactivation: true,
    },
    android: {},
  });

  try {
    // Android needs an explicit audio-focus request; iOS/other platforms use
    // the session interruption observer.
    AudioManager.observeAudioInterruptions(
      Platform.OS === "android" ? "gain" : true,
    );
  } catch {
    // Interruption observation is best-effort.
  }
}

/** Lazily create and reuse a single AudioContext for the whole app. */
export function getAudioContext(): AudioContext {
  if (!context) {
    configureSession();
    // Interactive latency keeps the scheduling buffer short for tight rhythmic
    // playback; the media profile lets Android Oboe use its media output path.
    context = new AudioContext({
      latencyHint: "interactive",
      androidOutputProfile: "media",
    });
  }
  return context;
}

/** Resume the context and activate the platform audio session (audio focus). */
export async function resumeAudioSession(): Promise<void> {
  const ctx = getAudioContext();

  if (ctx.state !== "running") {
    try {
      await ctx.resume();
    } catch {
      // Resume can reject if the session cannot activate yet; playback is
      // retried through AudioManager below.
    }
  }

  try {
    await AudioManager.setAudioSessionActivity(true);
  } catch {
    // Session activation is best-effort.
  }
}
