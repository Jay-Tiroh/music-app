import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { useCSSVariable } from "uniwind";

import type { LoopFile, LoopLoadStatus } from "../types";

interface LoopAudioCardProps {
  loop?: LoopFile;
  bpm: number;
  status: LoopLoadStatus;
  error?: string | null;
  onImport: () => void;
  onRemove: () => void;
}

export function LoopAudioCard({
  loop,
  bpm,
  status,
  error = null,
  onImport,
  onRemove,
}: LoopAudioCardProps) {
  const [primary] = useCSSVariable(["--color-primary"]);
  const processing = status === "copying" || status === "decoding";
  const ready = Boolean(loop) && (status === "ready" || status === "idle");
  const badge = loop
    ? `${loop.bars} ${loop.bars === 1 ? "bar" : "bars"} · ${bpm} BPM · Ready`
    : null;

  return (
    <View className="gap-3 rounded-2xl border border-border bg-surface p-4">
      <View className="gap-1">
        <Text className="text-sm font-semibold text-foreground">
          {loop ? loop.name : "No loop audio"}
        </Text>

        {processing ? (
          <View className="flex-row items-center gap-2">
            <ActivityIndicator
              size="small"
              color={typeof primary === "string" ? primary : undefined}
            />
            <Text className="text-xs font-medium text-accent">
              Processing loop audio…
            </Text>
          </View>
        ) : (
          <Text className="text-xs text-muted">
            {loop
              ? "Exact-tempo loop. It stays locked to the bar grid."
              : "Import a beat or loop from your device."}
          </Text>
        )}
      </View>

      {error ? <Text className="text-xs text-accent">{error}</Text> : null}

      {ready && badge ? (
        <View className="self-start rounded-full bg-primary px-3 py-1">
          <Text className="text-[11px] font-semibold text-background">
            {badge}
          </Text>
        </View>
      ) : null}

      {ready && loop ? (
        <Text className="text-xs text-muted">
          Remove the loop to change the progression BPM or time signature.
        </Text>
      ) : null}

      <View className="flex-row gap-2">
        <Pressable
          disabled={processing}
          onPress={onImport}
          className={
            processing
              ? "flex-1 items-center rounded-xl bg-primary px-3 py-2 opacity-50"
              : "flex-1 items-center rounded-xl bg-primary px-3 py-2 active:opacity-80"
          }
        >
          <Text className="text-sm font-semibold text-background">
            {processing ? "Processing…" : loop ? "Replace loop" : "Import loop"}
          </Text>
        </Pressable>

        {loop && !processing ? (
          <Pressable
            onPress={onRemove}
            className="items-center rounded-xl border border-border bg-background px-3 py-2 active:opacity-80"
          >
            <Text className="text-sm text-foreground">Remove</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
