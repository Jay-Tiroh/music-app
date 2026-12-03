import { Text, View } from "react-native";

import { ChordChip } from "@/features/chords/components/ChordChip";
import { getSoundPreset } from "@/features/playback/sounds";
import { isWholeBars, totalBars } from "@/features/playback/timing";

import { formatTimeSignature } from "../timeSignature";
import type { Progression } from "../types";

interface ProgressionSummaryCardProps {
  progression: Progression;
}

function formatBarCount(bars: number): string {
  if (Number.isInteger(bars)) {
    return String(bars);
  }

  return bars.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function ProgressionSummaryCard({
  progression,
}: ProgressionSummaryCardProps) {
  const sound = getSoundPreset(progression.sound);
  const bars = totalBars(progression.slots, progression.timeSignature);
  const wholeBars = isWholeBars(progression.slots, progression.timeSignature);
  const barLabel = formatBarCount(bars);

  return (
    <View className="gap-3 rounded-2xl border border-border bg-surface p-4">
      <View className="gap-1">
        <Text className="text-lg font-semibold text-foreground">
          {progression.name}
        </Text>
        <Text className="text-xs text-muted">
          {progression.bpm} BPM ·{" "}
          {formatTimeSignature(progression.timeSignature)} · {barLabel} bars ·{" "}
          {progression.mode} · {sound.name}
        </Text>
        {wholeBars ? null : (
          <View className="self-start rounded-full border border-accent px-3 py-1">
            <Text className="text-xs text-accent">
              Not a whole number of bars ({barLabel} bars)
            </Text>
          </View>
        )}
      </View>
      <View className="flex-row flex-wrap gap-2">
        {progression.slots.map((slot, index) => (
          <ChordChip
            key={`${index}-${slot.semitone}-${slot.quality}`}
            semitone={slot.semitone}
            quality={slot.quality}
            beats={slot.beats}
          />
        ))}
      </View>
    </View>
  );
}
