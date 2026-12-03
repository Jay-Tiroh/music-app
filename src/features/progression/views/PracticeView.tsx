import { useRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { ChordPickerView } from "@/features/chords/views/ChordPickerView";
import { useChordLooper } from "@/features/playback/hooks/useChordLooper";
import { SOUND_PRESET_LIST } from "@/features/playback/sounds";

import { ProgressionSummaryCard } from "../components/ProgressionSummaryCard";
import { TimeSignatureSelector } from "../components/TimeSignatureSelector";
import { useProgressionStore } from "../store";

export function PracticeView() {
  const progression = useProgressionStore((state) => state.progression);
  const addSlot = useProgressionStore((state) => state.addSlot);
  const removeSlot = useProgressionStore((state) => state.removeSlot);
  const setBpm = useProgressionStore((state) => state.setBpm);
  const setTimeSignature = useProgressionStore(
    (state) => state.setTimeSignature,
  );
  const setSound = useProgressionStore((state) => state.setSound);

  const progressionRef = useRef(progression);
  progressionRef.current = progression;

  const { start, stop } = useChordLooper(() => ({
    progression: progressionRef.current,
    timeSignature: progressionRef.current.timeSignature,
    isPlaying: false,
  }));

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-4 pb-8 pt-safe"
    >
      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">Practice</Text>
        <Text className="text-sm text-muted">
          Build a progression, pick a sound, and loop it.
        </Text>
      </View>

      <ProgressionSummaryCard progression={progression} />

      <View className="flex-row gap-3">
        <Pressable
          onPress={start}
          className="flex-1 items-center rounded-xl bg-primary px-4 py-3 active:opacity-80"
        >
          <Text className="text-sm font-semibold text-background">Play</Text>
        </Pressable>
        <Pressable
          onPress={stop}
          className="flex-1 items-center rounded-xl border border-border bg-surface px-4 py-3 active:opacity-80"
        >
          <Text className="text-sm font-semibold text-foreground">Stop</Text>
        </Pressable>
      </View>

      <View className="gap-3 rounded-2xl border border-border bg-surface p-4">
        <Text className="text-sm font-semibold text-foreground">Tempo</Text>
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => setBpm(progression.bpm - 1)}
            className="h-10 w-10 items-center justify-center rounded-full bg-background active:opacity-70"
          >
            <Text className="text-lg text-foreground">-</Text>
          </Pressable>
          <Text className="text-base font-semibold text-foreground">
            {progression.bpm} BPM
          </Text>
          <Pressable
            onPress={() => setBpm(progression.bpm + 1)}
            className="h-10 w-10 items-center justify-center rounded-full bg-background active:opacity-70"
          >
            <Text className="text-lg text-foreground">+</Text>
          </Pressable>
        </View>
        <TimeSignatureSelector
          value={progression.timeSignature}
          onChange={setTimeSignature}
        />
      </View>

      <View className="gap-3 rounded-2xl border border-border bg-surface p-4">
        <Text className="text-sm font-semibold text-foreground">Sound</Text>
        <View className="flex-row flex-wrap gap-2">
          {SOUND_PRESET_LIST.map((preset) => {
            const selected = preset.id === progression.sound;

            return (
              <Pressable
                key={preset.id}
                onPress={() => setSound(preset.id)}
                className={
                  selected
                    ? "rounded-xl bg-primary px-3 py-2 active:opacity-80"
                    : "rounded-xl border border-border bg-background px-3 py-2 active:opacity-80"
                }
              >
                <Text
                  className={
                    selected
                      ? "text-sm font-semibold text-background"
                      : "text-sm text-foreground"
                  }
                >
                  {preset.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="gap-3 rounded-2xl border border-border bg-surface p-4">
        <ChordPickerView />
        <View className="flex-row gap-2">
          <Pressable
            onPress={addSlot}
            className="flex-1 items-center rounded-xl border border-border bg-background px-3 py-2 active:opacity-80"
          >
            <Text className="text-sm text-foreground">Add chord</Text>
          </Pressable>
          <Pressable
            onPress={() => removeSlot(progression.slots.length - 1)}
            className="flex-1 items-center rounded-xl border border-border bg-background px-3 py-2 active:opacity-80"
          >
            <Text className="text-sm text-foreground">Remove chord</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}
