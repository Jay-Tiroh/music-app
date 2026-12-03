import { useSyncExternalStore } from "react";

import type { SoundId } from "@/features/progression/types";

import { getSoundStatus, subscribeSoundStatus } from "./loader";

/** Subscribe a component to a preset's sample load status. */
export function useSoundStatus(sound: SoundId) {
  return useSyncExternalStore(
    subscribeSoundStatus,
    () => getSoundStatus(sound),
    () => getSoundStatus(sound),
  );
}
