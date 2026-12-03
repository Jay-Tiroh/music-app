import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { getSoundPreset } from "@/features/playback/sounds";
import { isWholeBars, totalBars } from "@/features/playback/timing";

import { formatTimeSignature } from "../timeSignature";
import type { Progression } from "../types";

interface ProgressionSummaryCardProps {
  progression: Progression;
  onNameChange?: (name: string) => void;
  onSave?: () => Promise<Progression>;
  onNew?: () => void;
}

function formatBarCount(bars: number): string {
  if (Number.isInteger(bars)) {
    return String(bars);
  }

  return bars.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function ProgressionSummaryCard({
  progression,
  onNameChange,
  onSave,
  onNew,
}: ProgressionSummaryCardProps) {
  const sound = getSoundPreset(progression.sound);
  const bars = totalBars(progression.slots, progression.timeSignature);
  const wholeBars = isWholeBars(progression.slots, progression.timeSignature);
  const barLabel = formatBarCount(bars);

  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const saved = savedAt !== null && savedAt === progression.updatedAt;

  const runSave = async (action?: () => Promise<Progression>) => {
    if (!action || saving) {
      return;
    }

    setSaving(true);
    try {
      const saved = await action();
      setSavedAt(saved.updatedAt);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="gap-2 rounded-2xl border border-border bg-surface p-4">
      <View className="flex-row items-center gap-2">
        {onNameChange ? (
          <TextInput
            value={progression.name}
            onChangeText={onNameChange}
            placeholder="Progression title"
            placeholderTextColor="#8a8a8a"
            returnKeyType="done"
            maxLength={80}
            accessibilityLabel="Progression title"
            className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-lg font-semibold text-foreground"
          />
        ) : (
          <Text className="flex-1 text-lg font-semibold text-foreground">
            {progression.name}
          </Text>
        )}

        {onNew ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start a new progression"
            disabled={saving}
            onPress={onNew}
            className="rounded-xl border border-border bg-background px-3 py-2 active:opacity-80"
          >
            <Text className="text-sm font-semibold text-foreground">+ New</Text>
          </Pressable>
        ) : null}

        {onSave ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save progression"
            disabled={saving}
            onPress={() => {
              void runSave(onSave);
            }}
            className={
              saved
                ? "rounded-xl border border-border bg-background px-3 py-2"
                : "rounded-xl bg-primary px-3 py-2 active:opacity-80"
            }
          >
            <Text
              className={
                saved
                  ? "text-sm font-semibold text-muted"
                  : "text-sm font-semibold text-background"
              }
            >
              {saving ? "Saving…" : saved ? "Saved" : "Save"}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Text className="text-xs text-muted">
        {progression.bpm} BPM · {formatTimeSignature(progression.timeSignature)}{" "}
        · {barLabel} bars · {progression.mode} · {sound.name}
      </Text>
      {wholeBars ? null : (
        <View className="self-start rounded-full border border-accent px-3 py-1">
          <Text className="text-xs text-accent">
            Not a whole number of bars ({barLabel} bars)
          </Text>
        </View>
      )}
    </View>
  );
}
