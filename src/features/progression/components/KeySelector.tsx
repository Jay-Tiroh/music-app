import { Pressable, ScrollView, Text, View } from "react-native";

import { NOTE_NAMES_FLAT, NOTE_NAMES_SHARP } from "@/features/chords/notation";
import { useSettingsStore } from "@/features/settings/store";

import type { Mode } from "../types";

interface KeySelectorProps {
  value: number;
  onChange: (tonic: number) => void;
  mode?: Mode;
  onModeChange?: (mode: Mode) => void;
}

export function KeySelector({
  value,
  onChange,
  mode,
  onModeChange,
}: KeySelectorProps) {
  const accidental = useSettingsStore((state) => state.accidental);
  const noteNames = accidental === "sharp" ? NOTE_NAMES_SHARP : NOTE_NAMES_FLAT;

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-semibold text-foreground">Key</Text>
        <View className="flex-row items-center gap-2">
          {mode && onModeChange ? (
            <View className="flex-row rounded-lg border border-border p-0.5">
              {(["major", "minor"] as const).map((option) => {
                const selected = option === mode;

                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => onModeChange(option)}
                    className={
                      selected
                        ? "rounded-md bg-primary px-2 py-1"
                        : "rounded-md px-2 py-1"
                    }
                  >
                    <Text
                      className={
                        selected
                          ? "text-xs font-semibold capitalize text-background"
                          : "text-xs capitalize text-muted"
                      }
                    >
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <Text className="text-sm font-semibold text-primary">
            {noteNames[value] ?? ""}
          </Text>
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-1.5"
      >
        {noteNames.map((name, index) => {
          const selected = index === value;

          return (
            <Pressable
              key={name}
              accessibilityState={{ selected }}
              onPress={() => onChange(index)}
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
                {name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
