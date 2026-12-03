import { useRef } from "react";
import { Pressable, Text, View } from "react-native";

import { BottomSheetModal, BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useCSSVariable } from "uniwind";

import { ChordPickerView } from "@/features/chords/views/ChordPickerView";
import { usePlaybackStore } from "@/features/playback/store";
import { totalBeats } from "@/features/playback/timing";

import { useProgressionStore } from "../store";
import { ChordTimeline } from "./ChordTimeline";

const ACTION_BUTTON =
  "flex-1 items-center justify-center rounded-lg border border-border bg-background px-1 py-2 active:opacity-80";
const ACTION_TEXT = "text-[11px] font-semibold text-foreground";

export function ArrangementCard() {
  const progression = useProgressionStore((state) => state.progression);
  const activeSlotIndex = useProgressionStore((state) => state.activeSlotIndex);
  const setActiveSlotIndex = useProgressionStore(
    (state) => state.setActiveSlotIndex,
  );
  const updateSlot = useProgressionStore((state) => state.updateSlot);
  const addSlot = useProgressionStore((state) => state.addSlot);
  const removeSlot = useProgressionStore((state) => state.removeSlot);
  const duplicateSlot = useProgressionStore((state) => state.duplicateSlot);
  const splitSlot = useProgressionStore((state) => state.splitSlot);
  const clearSlot = useProgressionStore((state) => state.clearSlot);
  const isPlaying = usePlaybackStore((state) => state.isPlaying);

  const sheetRef = useRef<BottomSheetModal>(null);
  const [surface, muted] = useCSSVariable(["--color-surface", "--color-muted"]);
  const sheetBackground = typeof surface === "string" ? surface : undefined;
  const handleColor = typeof muted === "string" ? muted : undefined;

  const { slots } = progression;
  const beatsPerBar = Math.max(1, progression.timeSignature.beatsPerBar);
  const activeSlot = slots[activeSlotIndex];
  const beats = activeSlot?.beats ?? 0;
  const total = totalBeats(slots);

  const canShrink = beats > 1;
  const canRemove = slots.length > 1;
  const presets = Array.from(new Set([1, 2, beatsPerBar]));

  const openEditor = () => {
    sheetRef.current?.present();
  };

  return (
    <View className="gap-2 rounded-2xl border border-border bg-surface p-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-semibold text-foreground">
          Arrangement
        </Text>
        <View className="flex-row items-center gap-2">
          {isPlaying ? (
            <View className="flex-row items-center gap-1.5">
              <View className="h-2 w-2 rounded-full bg-accent" />
              <Text className="text-xs font-semibold text-accent">Playing</Text>
            </View>
          ) : null}
          <Text className="text-xs text-muted">
            {total} beats · {beatsPerBar}/bar
          </Text>
        </View>
      </View>

      <ChordTimeline
        progression={progression}
        activeSlotIndex={activeSlotIndex}
        onSelectSlot={setActiveSlotIndex}
        onOpenEditor={openEditor}
        onDuplicateSlot={duplicateSlot}
        onSplitSlot={splitSlot}
        onClearSlot={clearSlot}
      />

      <View className="flex-row gap-1">
        <Pressable
          accessibilityRole="button"
          onPress={() => duplicateSlot(activeSlotIndex)}
          className={ACTION_BUTTON}
        >
          <Text numberOfLines={1} className={ACTION_TEXT}>
            Duplicate
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={!canShrink}
          onPress={() => splitSlot(activeSlotIndex)}
          className={canShrink ? ACTION_BUTTON : `${ACTION_BUTTON} opacity-40`}
        >
          <Text numberOfLines={1} className={ACTION_TEXT}>
            Split
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => clearSlot(activeSlotIndex)}
          className={ACTION_BUTTON}
        >
          <Text numberOfLines={1} className={ACTION_TEXT}>
            Clear
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={addSlot}
          className={ACTION_BUTTON}
        >
          <Text numberOfLines={1} className={ACTION_TEXT}>
            + Chord
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={!canRemove}
          onPress={() => removeSlot(activeSlotIndex)}
          className={canRemove ? ACTION_BUTTON : `${ACTION_BUTTON} opacity-40`}
        >
          <Text numberOfLines={1} className={ACTION_TEXT}>
            Delete
          </Text>
        </Pressable>
      </View>

      <BottomSheetModal
        ref={sheetRef}
        snapPoints={["68%", "92%"]}
        enablePanDownToClose
        backgroundStyle={{ backgroundColor: sheetBackground }}
        handleIndicatorStyle={{ backgroundColor: handleColor }}
      >
        <BottomSheetScrollView
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 4,
            paddingBottom: 32,
            gap: 16,
          }}
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-1 gap-0.5">
              <Text className="text-lg font-semibold text-foreground">
                Edit chord {activeSlotIndex + 1}
              </Text>
              <Text className="text-xs text-muted">
                Pick a root and quality, then adjust its length.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => sheetRef.current?.dismiss()}
              className="rounded-xl bg-primary px-4 py-2 active:opacity-80"
            >
              <Text className="text-sm font-semibold text-background">
                Done
              </Text>
            </Pressable>
          </View>

          <ChordPickerView />

          <View className="gap-3 rounded-xl border border-border bg-background p-3">
            <View className="flex-row items-center justify-between">
              <View className="gap-0.5">
                <Text className="text-sm font-semibold text-foreground">
                  Length
                </Text>
                <Text className="text-xs text-muted">
                  {beats} {beats === 1 ? "beat" : "beats"} ·{" "}
                  {(beats / beatsPerBar).toFixed(2).replace(/\.?0+$/, "")} bars
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Pressable
                  disabled={!canShrink}
                  onPress={() =>
                    updateSlot(activeSlotIndex, {
                      beats: Math.max(1, beats - 1),
                    })
                  }
                  className={
                    canShrink
                      ? "h-9 w-9 items-center justify-center rounded-full bg-surface active:opacity-70"
                      : "h-9 w-9 items-center justify-center rounded-full bg-surface opacity-40"
                  }
                >
                  <Text className="text-lg text-foreground">-</Text>
                </Pressable>
                <Text className="w-10 text-center text-base font-semibold text-foreground">
                  {beats}
                </Text>
                <Pressable
                  onPress={() =>
                    updateSlot(activeSlotIndex, { beats: beats + 1 })
                  }
                  className="h-9 w-9 items-center justify-center rounded-full bg-surface active:opacity-70"
                >
                  <Text className="text-lg text-foreground">+</Text>
                </Pressable>
              </View>
            </View>

            <View className="flex-row flex-wrap gap-2">
              {presets.map((preset) => {
                const selected = beats === preset;

                return (
                  <Pressable
                    key={preset}
                    onPress={() =>
                      updateSlot(activeSlotIndex, { beats: preset })
                    }
                    className={
                      selected
                        ? "rounded-lg bg-primary px-3 py-1.5 active:opacity-80"
                        : "rounded-lg border border-border bg-surface px-3 py-1.5 active:opacity-80"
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
                      {preset === 1
                        ? "1 beat"
                        : preset === beatsPerBar
                          ? "1 bar"
                          : `${preset} beats`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </BottomSheetScrollView>
      </BottomSheetModal>
    </View>
  );
}
