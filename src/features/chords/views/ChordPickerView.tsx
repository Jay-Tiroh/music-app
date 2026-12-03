import { Pressable, Text, View } from "react-native";

import { auditionChord } from "@/features/playback/audition";
import { useProgressionStore } from "@/features/progression/store";

import { ChordChip } from "../components/ChordChip";
import { defaultQualityFor, isDiatonic } from "../notation";
import { QUALITY_LABELS, QUALITY_OPTIONS } from "../types";

const SEMITONES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

export function ChordPickerView() {
  const mode = useProgressionStore((state) => state.progression.mode);
  const tonic = useProgressionStore((state) => state.progression.tonic);
  const sound = useProgressionStore((state) => state.progression.sound);
  const activeSlotIndex = useProgressionStore((state) => state.activeSlotIndex);
  const activeSlot = useProgressionStore(
    (state) => state.progression.slots[state.activeSlotIndex],
  );
  const updateSlot = useProgressionStore((state) => state.updateSlot);
  const setSlotQuality = useProgressionStore((state) => state.setSlotQuality);

  const selectRoot = (semitone: number) => {
    const quality = defaultQualityFor(mode, semitone);
    updateSlot(activeSlotIndex, { semitone, quality });
    auditionChord(
      { semitone, quality, beats: activeSlot?.beats ?? 1 },
      tonic,
      sound,
    );
  };

  const selectQuality = (quality: (typeof QUALITY_OPTIONS)[number]) => {
    if (!activeSlot) {
      return;
    }

    setSlotQuality(activeSlotIndex, quality);
    auditionChord({ ...activeSlot, quality }, tonic, sound);
  };

  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text className="text-sm font-semibold text-foreground">
          Chord picker
        </Text>
        <Text className="text-xs text-muted">
          Editing chord {activeSlotIndex + 1}. Tap a chord in the arrangement
          above to switch. Diatonic chords are highlighted; chromatic chords
          default to a major quality.
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {SEMITONES.map((semitone) => {
          const diatonic = isDiatonic(mode, semitone);
          const selected = activeSlot?.semitone === semitone;

          return (
            <Pressable
              key={semitone}
              onPress={() => selectRoot(semitone)}
              className={
                selected
                  ? "rounded-xl border border-accent active:opacity-70"
                  : diatonic
                    ? "rounded-xl border border-transparent active:opacity-70"
                    : "rounded-xl border border-transparent opacity-50 active:opacity-70"
              }
            >
              <ChordChip
                semitone={semitone}
                quality={defaultQualityFor(mode, semitone)}
                tonic={tonic}
              />
            </Pressable>
          );
        })}
      </View>
      <View className="gap-1">
        <Text className="text-xs font-semibold text-foreground">Quality</Text>
        <View className="flex-row flex-wrap gap-2">
          {QUALITY_OPTIONS.map((quality) => {
            const selected = activeSlot?.quality === quality;

            return (
              <Pressable
                key={quality}
                onPress={() => selectQuality(quality)}
                className={
                  selected
                    ? "rounded-xl bg-primary px-3 py-2 active:opacity-80"
                    : "rounded-xl border border-border bg-background px-3 py-2 active:opacity-80"
                }
              >
                <Text
                  className={
                    selected
                      ? "text-xs font-semibold text-background"
                      : "text-xs text-foreground"
                  }
                >
                  {QUALITY_LABELS[quality]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
