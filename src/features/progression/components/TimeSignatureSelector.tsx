import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { clamp } from "@/core/utils/math";

import { formatTimeSignature, TIME_SIGNATURE_PRESETS } from "../timeSignature";
import type { TimeSignature } from "../types";

const MIN_BEATS_PER_BAR = 1;
const MAX_BEATS_PER_BAR = 16;
const BEAT_UNITS = [4, 8] as const;

interface TimeSignatureSelectorProps {
  value: TimeSignature;
  onChange: (timeSignature: TimeSignature) => void;
}

export function TimeSignatureSelector({
  value,
  onChange,
}: TimeSignatureSelectorProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [draftUnit, setDraftUnit] = useState<4 | 8 | null>(null);
  const [showCustom, setShowCustom] = useState(
    () =>
      !TIME_SIGNATURE_PRESETS.some(
        (preset) =>
          preset.beatsPerBar === value.beatsPerBar &&
          preset.beatUnit === value.beatUnit,
      ),
  );

  const readBeats = () => {
    const parsed = Number.parseInt(draft ?? String(value.beatsPerBar), 10);
    return Number.isFinite(parsed)
      ? clamp(parsed, MIN_BEATS_PER_BAR, MAX_BEATS_PER_BAR)
      : value.beatsPerBar;
  };

  const displayBeats = draft ?? String(value.beatsPerBar);
  const displayUnit = draftUnit ?? value.beatUnit;
  const preview = formatTimeSignature({
    beatsPerBar: readBeats(),
    beatUnit: displayUnit,
  });

  const clearDraft = () => {
    setDraft(null);
    setDraftUnit(null);
  };

  const applyCustom = () => {
    const beats = readBeats();
    const unit = draftUnit ?? value.beatUnit;
    clearDraft();

    if (beats !== value.beatsPerBar || unit !== value.beatUnit) {
      onChange({ beatsPerBar: beats, beatUnit: unit });
    }
  };

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold text-muted">Time</Text>
        <Text className="text-sm font-semibold text-primary">{preview}</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-1.5"
      >
        {TIME_SIGNATURE_PRESETS.map((preset) => {
          const label = formatTimeSignature(preset);
          const selected =
            preset.beatsPerBar === value.beatsPerBar &&
            preset.beatUnit === value.beatUnit;

          return (
            <Pressable
              key={label}
              accessibilityState={{ selected }}
              onPress={() => {
                clearDraft();
                setShowCustom(false);
                onChange(preset);
              }}
              className={
                selected
                  ? "rounded-lg bg-primary px-2.5 py-1.5 active:opacity-80"
                  : "rounded-lg border border-border bg-background px-2.5 py-1.5 active:opacity-80"
              }
            >
              <Text
                numberOfLines={1}
                className={
                  selected
                    ? "text-xs font-semibold text-background"
                    : "text-xs text-foreground"
                }
              >
                {label}
              </Text>
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => setShowCustom((visible) => !visible)}
          className={
            showCustom
              ? "rounded-lg bg-primary px-2.5 py-1.5 active:opacity-80"
              : "rounded-lg border border-border bg-background px-2.5 py-1.5 active:opacity-80"
          }
        >
          <Text
            className={
              showCustom
                ? "text-xs font-semibold text-background"
                : "text-xs text-foreground"
            }
          >
            Custom
          </Text>
        </Pressable>
      </ScrollView>

      {showCustom ? (
        <View className="flex-row items-center gap-1.5">
          <TextInput
            value={displayBeats}
            onChangeText={setDraft}
            onSubmitEditing={applyCustom}
            keyboardType="number-pad"
            returnKeyType="done"
            maxLength={2}
            selectTextOnFocus
            accessibilityLabel="Beats per bar"
            className="w-12 rounded-lg border border-border bg-background px-2 py-1.5 text-center text-sm font-semibold text-foreground"
          />
          <Text className="text-xs text-muted">/</Text>

          <View className="flex-row rounded-lg border border-border p-0.5">
            {BEAT_UNITS.map((unit) => {
              const selected = displayUnit === unit;

              return (
                <Pressable
                  key={unit}
                  onPress={() => setDraftUnit(unit)}
                  accessibilityLabel={`Beat unit ${unit}`}
                  accessibilityState={{ selected }}
                  className={
                    selected
                      ? "rounded-md bg-primary px-2.5 py-1"
                      : "rounded-md px-2.5 py-1"
                  }
                >
                  <Text
                    className={
                      selected
                        ? "text-xs font-semibold text-background"
                        : "text-xs text-muted"
                    }
                  >
                    {unit}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={applyCustom}
            className="rounded-lg bg-primary px-3 py-1.5 active:opacity-80"
          >
            <Text className="text-xs font-semibold text-background">Apply</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
