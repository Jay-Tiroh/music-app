import { useRef } from "react";
import { Alert, Pressable, Text, View } from "react-native";

import { formatSemitone } from "@/features/chords/notation";
import { QUALITY_SUFFIX } from "@/features/chords/types";
import { auditionChord } from "@/features/playback/audition";
import { usePlaybackStore } from "@/features/playback/store";
import { useSettingsStore } from "@/features/settings/store";

import type { Progression } from "../types";

interface ChordTimelineProps {
  progression: Progression;
  activeSlotIndex: number;
  onSelectSlot: (index: number) => void;
  /** Called on a normal tap to open the chord editor sheet. */
  onOpenEditor?: (index: number) => void;
  onDuplicateSlot?: (index: number) => void;
  onSplitSlot?: (index: number) => void;
  onClearSlot?: (index: number) => void;
}

interface BarSegment {
  slotIndex: number;
  beats: number;
}

interface Bar {
  index: number;
  segments: BarSegment[];
  filledBeats: number;
}

const BARS_PER_ROW = 4;

function buildBars(slots: Progression["slots"], beatsPerBar: number): Bar[] {
  const ranges: { index: number; start: number; end: number }[] = [];
  let cursor = 0;

  slots.forEach((slot, index) => {
    const beats = Math.max(0, slot.beats);
    ranges.push({ index, start: cursor, end: cursor + beats });
    cursor += beats;
  });

  const barCount = Math.max(1, Math.ceil(cursor / beatsPerBar));
  const bars: Bar[] = [];

  for (let barIndex = 0; barIndex < barCount; barIndex += 1) {
    const barStart = barIndex * beatsPerBar;
    const barEnd = barStart + beatsPerBar;
    const segments: BarSegment[] = [];

    for (const range of ranges) {
      const overlapStart = Math.max(range.start, barStart);
      const overlapEnd = Math.min(range.end, barEnd);
      if (overlapEnd > overlapStart + 1e-9) {
        segments.push({
          slotIndex: range.index,
          beats: overlapEnd - overlapStart,
        });
      }
    }

    bars.push({
      index: barIndex,
      segments,
      filledBeats: segments.reduce((sum, segment) => sum + segment.beats, 0),
    });
  }

  return bars;
}

/** Isolated highlight node: only the active bar's border re-renders. */
function BarPlayhead({ barIndex }: { barIndex: number }) {
  const active = usePlaybackStore(
    (state) => state.isPlaying && state.activeBarIndex === barIndex,
  );
  if (!active) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      className="absolute inset-0 rounded-xl border-2 border-accent"
    />
  );
}

/** Isolated tint: only the sounding chord's segment re-renders. */
function SegmentPlayhead({ slotIndex }: { slotIndex: number }) {
  const active = usePlaybackStore(
    (state) => state.isPlaying && state.activeSlotIndex === slotIndex,
  );
  if (!active) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      className="absolute inset-0 bg-accent opacity-20"
    />
  );
}

function BeatTicks({ beats }: { beats: number }) {
  const count = Math.min(8, Math.max(1, Math.round(beats)));
  return (
    <View className="mt-1 flex-row items-center gap-0.5">
      {Array.from({ length: count }, (_, index) => (
        <View key={index} className="h-0.5 flex-1 rounded-full bg-border" />
      ))}
    </View>
  );
}

export function ChordTimeline({
  progression,
  activeSlotIndex,
  onSelectSlot,
  onOpenEditor,
  onDuplicateSlot,
  onSplitSlot,
  onClearSlot,
}: ChordTimelineProps) {
  const accidental = useSettingsStore((state) => state.accidental);
  const notation = useSettingsStore((state) => state.notation);
  const solfaLabels = useSettingsStore((state) => state.solfaLabels);
  const suppressPressRef = useRef(false);

  const { slots, tonic, timeSignature, sound } = progression;
  const beatsPerBar = Math.max(1, Math.round(timeSignature.beatsPerBar));
  const bars = buildBars(slots, beatsPerBar);

  const rows: Bar[][] = [];
  for (let index = 0; index < bars.length; index += BARS_PER_ROW) {
    rows.push(bars.slice(index, index + BARS_PER_ROW));
  }

  const handleLongPress = (slotIndex: number) => {
    const slot = slots[slotIndex];
    if (!slot) {
      return;
    }

    // The release that follows a long-press should not also audition.
    suppressPressRef.current = true;
    onSelectSlot(slotIndex);
    Alert.alert("Bar actions", "Edit this bar:", [
      {
        text: "Duplicate",
        onPress: () => onDuplicateSlot?.(slotIndex),
      },
      {
        text: "Split",
        onPress: () => onSplitSlot?.(slotIndex),
      },
      {
        text: "Clear",
        style: "destructive",
        onPress: () => onClearSlot?.(slotIndex),
      },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handlePress = (slotIndex: number) => {
    if (suppressPressRef.current) {
      suppressPressRef.current = false;
      return;
    }

    onSelectSlot(slotIndex);

    // Auditioning a cell while stopped is instant: samples are prewarmed, so
    // this is an in-memory lookup with no decode on tap.
    if (!usePlaybackStore.getState().isPlaying) {
      const slot = slots[slotIndex];
      if (slot) {
        auditionChord(slot, tonic, sound);
      }
    }

    onOpenEditor?.(slotIndex);
  };

  return (
    <View className="gap-2">
      {rows.map((row) => (
        <View key={`row-${row[0]?.index ?? 0}`} className="flex-row">
          {row.map((bar) => (
            <View key={bar.index} style={{ width: "25%" }} className="px-0.5">
              <View className="relative h-[76px] overflow-hidden rounded-xl border border-border bg-background">
                <View className="absolute left-1.5 top-0.5 z-10">
                  <Text className="text-[9px] font-semibold text-muted">
                    {bar.index + 1}
                  </Text>
                </View>

                <BarPlayhead barIndex={bar.index} />

                <View className="mt-3 flex-1 flex-row">
                  {bar.segments.map((segment, segmentIndex) => {
                    const slot = slots[segment.slotIndex];
                    if (!slot) {
                      return null;
                    }

                    const selected = segment.slotIndex === activeSlotIndex;
                    const label = formatSemitone(
                      slot.semitone,
                      notation,
                      accidental,
                      solfaLabels,
                      tonic,
                    );
                    const label2 = `${label}${QUALITY_SUFFIX[slot.quality]}`;

                    return (
                      <Pressable
                        key={`${segment.slotIndex}-${segmentIndex}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Bar ${bar.index + 1}, chord ${label2}`}
                        onPress={() => handlePress(segment.slotIndex)}
                        onLongPress={() => handleLongPress(segment.slotIndex)}
                        style={{ flex: segment.beats }}
                        className={
                          selected
                            ? "justify-center border-l border-border bg-primary/20 px-1"
                            : "justify-center border-l border-border px-1 active:bg-surface"
                        }
                      >
                        <SegmentPlayhead slotIndex={segment.slotIndex} />
                        <Text
                          numberOfLines={1}
                          className={
                            selected
                              ? "text-base font-bold text-primary"
                              : "text-base font-semibold text-foreground"
                          }
                        >
                          {label2}
                        </Text>
                        {bar.segments.length > 1 ||
                        segment.beats < beatsPerBar - 1e-9 ? (
                          <BeatTicks beats={segment.beats} />
                        ) : null}
                      </Pressable>
                    );
                  })}

                  {bar.filledBeats < beatsPerBar - 1e-9 ? (
                    <View
                      style={{
                        flex: Math.max(0.01, beatsPerBar - bar.filledBeats),
                      }}
                      className="justify-center border-l border-dashed border-border px-1"
                    >
                      <Text className="text-xs text-muted">—</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
          ))}

          {row.length < BARS_PER_ROW
            ? Array.from({ length: BARS_PER_ROW - row.length }, (_, index) => (
                <View
                  key={`spacer-${index}`}
                  style={{ width: "25%" }}
                  className="px-0.5"
                />
              ))
            : null}
        </View>
      ))}
    </View>
  );
}
