import { Text, View } from "react-native";

import { loopBpm } from "@/features/playback/timing";
import { DEFAULT_TIME_SIGNATURE } from "@/features/progression/timeSignature";
import type { TimeSignature } from "@/features/progression/types";

import type { LoopFile } from "../types";

interface LoopAudioCardProps {
  loop?: LoopFile;
  timeSignature?: TimeSignature;
}

export function LoopAudioCard({
  loop,
  timeSignature = DEFAULT_TIME_SIGNATURE,
}: LoopAudioCardProps) {
  // TODO: Load `durationSeconds` from the uploaded audio file with
  // react-native-audio-api once duration inspection is implemented. Until then
  // the field stays optional and the derived BPM is unavailable.
  const derivedBpm =
    loop !== undefined &&
    loop.durationSeconds !== undefined &&
    loop.durationSeconds > 0 &&
    loop.bars > 0 &&
    timeSignature.beatsPerBar > 0
      ? loopBpm({
          bars: loop.bars,
          timeSignature,
          durationSeconds: loop.durationSeconds,
        })
      : null;

  return (
    <View className="gap-2 rounded-2xl border border-border bg-surface p-4">
      <Text className="text-sm font-semibold text-foreground">
        {loop ? loop.name : "No loop audio"}
      </Text>
      <Text className="text-xs text-muted">
        {loop
          ? `${loop.bars} bars · ${
              derivedBpm === null
                ? "BPM pending loop duration"
                : `${Math.round(derivedBpm)} BPM`
            }`
          : "Import a beat or loop from your device."}
      </Text>
      <Text className="text-xs text-muted">
        Audio playback will be wired up in the playback engine.
      </Text>
    </View>
  );
}
