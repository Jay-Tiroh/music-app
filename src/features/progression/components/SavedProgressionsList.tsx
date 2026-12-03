import { useCallback, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

import { Ionicons } from "@react-native-vector-icons/ionicons";
import { router, useFocusEffect } from "expo-router";
import { useCSSVariable } from "uniwind";

import { progressionRepository } from "@/core/storage/progressionRepository";
import {
  NOTE_NAMES_FLAT,
  NOTE_NAMES_SHARP,
  formatSemitone,
} from "@/features/chords/notation";
import { QUALITY_SUFFIX } from "@/features/chords/types";
import { resetAuditionVoicing } from "@/features/playback/audition";
import { useSettingsStore } from "@/features/settings/store";

import { useProgressionStore } from "../store";
import { formatTimeSignature } from "../timeSignature";
import type { Progression } from "../types";

function normalizeTonic(tonic: number): number {
  return ((Math.trunc(tonic) % 12) + 12) % 12;
}

function ProgressionRow({
  progression,
  onLoad,
  onDelete,
}: {
  progression: Progression;
  onLoad: (progression: Progression) => void;
  onDelete: (progression: Progression) => void;
}) {
  const accidental = useSettingsStore((state) => state.accidental);
  const notation = useSettingsStore((state) => state.notation);
  const solfaLabels = useSettingsStore((state) => state.solfaLabels);
  const [muted] = useCSSVariable(["--color-muted"]);
  const iconColor = typeof muted === "string" ? muted : undefined;

  const noteNames = accidental === "sharp" ? NOTE_NAMES_SHARP : NOTE_NAMES_FLAT;
  const key = noteNames[normalizeTonic(progression.tonic)] ?? "";
  const preview = progression.slots
    .slice(0, 8)
    .map(
      (slot) =>
        `${formatSemitone(
          slot.semitone,
          notation,
          accidental,
          solfaLabels,
          progression.tonic,
        )}${QUALITY_SUFFIX[slot.quality]}`,
    )
    .join("  ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Load ${progression.name}`}
      onPress={() => onLoad(progression)}
      className="gap-1 rounded-xl border border-border bg-background p-3 active:opacity-80"
    >
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1 gap-0.5">
          <Text
            numberOfLines={1}
            className="text-sm font-semibold text-foreground"
          >
            {progression.name}
          </Text>
          <View className="flex-row items-center gap-1.5">
            <Text className="text-xs text-muted">
              {key} · {progression.bpm} BPM ·{" "}
              {formatTimeSignature(progression.timeSignature)}
            </Text>
            {progression.loop ? (
              <View className="flex-row items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-0.5">
                <Ionicons name="musical-notes" size={10} color={iconColor} />
                <Text className="text-[10px] font-medium text-primary">
                  Loop
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${progression.name}`}
          hitSlop={8}
          onPress={() => onDelete(progression)}
          className="h-8 w-8 items-center justify-center rounded-full active:opacity-70"
        >
          <Ionicons name="trash-outline" size={18} color={iconColor} />
        </Pressable>
      </View>

      <Text numberOfLines={1} className="text-sm font-medium text-primary">
        {preview}
      </Text>
    </Pressable>
  );
}

/** Saved progressions, newest first. Tap loads into the Practice editor. */
export function SavedProgressionsList() {
  const loadProgression = useProgressionStore((state) => state.loadProgression);
  const [progressions, setProgressions] = useState<Progression[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const all = await progressionRepository.getAll();
      setProgressions(
        [...all].sort((first, second) => second.updatedAt - first.updatedAt),
      );
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const handleLoad = (progression: Progression) => {
    loadProgression(progression);
    resetAuditionVoicing();
    router.navigate("/");
  };

  const handleDelete = (progression: Progression) => {
    Alert.alert("Delete progression?", progression.name, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void progressionRepository
            .delete(
              progression.id,
              useProgressionStore.getState().progression.loop?.uri ?? null,
            )
            .then(refresh);
        },
      },
    ]);
  };

  return (
    <View className="gap-3 rounded-2xl border border-border bg-surface p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-semibold text-foreground">
          Saved progressions
        </Text>
        {progressions.length > 0 ? (
          <Text className="text-xs text-muted">{progressions.length}</Text>
        ) : null}
      </View>

      {error ? <Text className="text-xs text-accent">{error}</Text> : null}

      {loading && progressions.length === 0 ? (
        <Text className="text-xs text-muted">Loading…</Text>
      ) : null}

      {!loading && progressions.length === 0 ? (
        <Text className="text-xs text-muted">
          Nothing saved yet. Give the progression a title in Practice and tap
          Save.
        </Text>
      ) : null}

      {progressions.map((progression) => (
        <ProgressionRow
          key={progression.id}
          progression={progression}
          onLoad={handleLoad}
          onDelete={handleDelete}
        />
      ))}
    </View>
  );
}
