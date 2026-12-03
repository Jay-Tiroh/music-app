import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";

import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useCSSVariable } from "uniwind";

import { MAX_BPM, MIN_BPM } from "@/core/config/app";
import { clamp } from "@/core/utils/math";
import { MetronomeGlyph } from "@/features/playback/components/MetronomeGlyph";
import { SOUND_PRESET_LIST } from "@/features/playback/sounds";
import type { SoundId } from "@/features/progression/types";

interface TransportBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  loopEnabled: boolean;
  onToggleLoop: () => void;
  metronomeEnabled: boolean;
  onToggleMetronome: () => void;
  quantizeEnabled: boolean;
  onToggleQuantize: () => void;
  bpm: number;
  onBpmChange: (bpm: number) => void;
  tempoLocked: boolean;
  onLockedTempoPress: () => void;
  loopProcessing: boolean;
  sound: SoundId;
  onSoundChange: (sound: SoundId) => void;
}

function ToggleButton({
  active,
  label,
  onPress,
  children,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className={
        active
          ? "h-9 w-9 items-center justify-center rounded-full bg-primary active:opacity-80"
          : "h-9 w-9 items-center justify-center rounded-full border border-border bg-background active:opacity-80"
      }
    >
      {children}
    </Pressable>
  );
}

function BpmStepButton({
  direction,
  bpm,
  locked,
  onStep,
  onLocked,
}: {
  direction: -1 | 1;
  bpm: number;
  locked: boolean;
  onStep: (delta: number) => void;
  onLocked: () => void;
}) {
  const longPressed = useRef(false);
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const atLimit = direction < 0 ? bpm <= MIN_BPM : bpm >= MAX_BPM;

  const clearTimers = () => {
    if (delayRef.current !== null) {
      clearTimeout(delayRef.current);
      delayRef.current = null;
    }
    if (repeatRef.current !== null) {
      clearInterval(repeatRef.current);
      repeatRef.current = null;
    }
  };

  useEffect(() => clearTimers, []);

  const beginRepeat = () => {
    if (locked) {
      return;
    }

    longPressed.current = false;
    clearTimers();
    delayRef.current = setTimeout(() => {
      longPressed.current = true;
      onStep(direction * 5);
      repeatRef.current = setInterval(() => {
        onStep(direction * 5);
      }, 120);
    }, 350);
  };

  const endRepeat = () => {
    clearTimers();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        locked
          ? "Remove loop to change tempo"
          : direction < 0
            ? "Decrease tempo"
            : "Increase tempo"
      }
      disabled={!locked && atLimit}
      onPressIn={beginRepeat}
      onPressOut={endRepeat}
      onPress={() => {
        if (locked) {
          onLocked();
          return;
        }
        if (longPressed.current) {
          longPressed.current = false;
          return;
        }
        onStep(direction);
      }}
      className={
        !locked && atLimit
          ? "h-9 w-9 items-center justify-center opacity-30"
          : "h-9 w-9 items-center justify-center active:opacity-70"
      }
    >
      <Text className="text-lg text-foreground">
        {direction < 0 ? "−" : "+"}
      </Text>
    </Pressable>
  );
}

export function TransportBar({
  isPlaying,
  onTogglePlay,
  loopEnabled,
  onToggleLoop,
  metronomeEnabled,
  onToggleMetronome,
  quantizeEnabled,
  onToggleQuantize,
  bpm,
  onBpmChange,
  tempoLocked,
  onLockedTempoPress,
  loopProcessing,
  sound,
  onSoundChange,
}: TransportBarProps) {
  const [, backgroundColor, foregroundColor] = useCSSVariable([
    "--color-primary",
    "--color-background",
    "--color-foreground",
  ]);
  const onPrimary =
    typeof backgroundColor === "string" ? backgroundColor : undefined;
  const plain =
    typeof foregroundColor === "string" ? foregroundColor : undefined;
  const [draft, setDraft] = useState<string | null>(null);
  const bpmRef = useRef(bpm);
  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  const stepBpm = (delta: number) => {
    const next = clamp(bpmRef.current + delta, MIN_BPM, MAX_BPM);
    bpmRef.current = next;
    onBpmChange(next);
  };

  const commitBpm = () => {
    const parsed = Number.parseInt(draft ?? String(bpm), 10);
    setDraft(null);

    if (!Number.isFinite(parsed)) {
      return;
    }

    const next = clamp(Math.round(parsed), MIN_BPM, MAX_BPM);
    if (next !== bpm) {
      onBpmChange(next);
    }
  };

  return (
    <View className="gap-2 border-t border-border bg-surface px-3 pb-2 pt-2">
      {loopProcessing ? (
        <View className="flex-row items-center gap-1.5">
          <ActivityIndicator
            size="small"
            color={typeof plain === "string" ? plain : undefined}
          />
          <Text className="text-[11px] font-medium text-accent">
            Preparing loop audio…
          </Text>
        </View>
      ) : null}

      <View className="flex-row items-center gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            loopProcessing ? "Preparing loop" : isPlaying ? "Stop" : "Play"
          }
          disabled={loopProcessing}
          onPress={onTogglePlay}
          className={
            loopProcessing
              ? "h-11 w-11 items-center justify-center rounded-full bg-primary opacity-50"
              : "h-11 w-11 items-center justify-center rounded-full bg-primary active:opacity-80"
          }
        >
          {loopProcessing ? (
            <ActivityIndicator size="small" color={onPrimary} />
          ) : (
            <Ionicons
              name={isPlaying ? "stop" : "play"}
              size={22}
              color={onPrimary}
            />
          )}
        </Pressable>

        <ToggleButton
          active={loopEnabled}
          label={loopEnabled ? "Turn loop off" : "Turn loop on"}
          onPress={onToggleLoop}
        >
          <Ionicons
            name="repeat"
            size={18}
            color={loopEnabled ? onPrimary : plain}
          />
        </ToggleButton>

        <ToggleButton
          active={metronomeEnabled}
          label={metronomeEnabled ? "Turn click off" : "Turn click on"}
          onPress={onToggleMetronome}
        >
          <MetronomeGlyph
            size={18}
            color={metronomeEnabled ? onPrimary : plain}
          />
        </ToggleButton>

        <ToggleButton
          active={quantizeEnabled}
          label={
            quantizeEnabled
              ? "Turn quantized start and stop off"
              : "Turn quantized start and stop on"
          }
          onPress={onToggleQuantize}
        >
          <Ionicons
            name="grid"
            size={18}
            color={quantizeEnabled ? onPrimary : plain}
          />
        </ToggleButton>

        <View className="ml-auto flex-row items-center rounded-xl border border-border bg-background">
          <BpmStepButton
            direction={-1}
            bpm={bpm}
            locked={tempoLocked}
            onStep={stepBpm}
            onLocked={onLockedTempoPress}
          />

          {tempoLocked ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove loop to change tempo"
              onPress={onLockedTempoPress}
              className="items-center px-1"
            >
              <View className="flex-row items-center gap-1">
                <Text className="text-sm font-bold text-foreground">{bpm}</Text>
                <Ionicons name="lock-closed" size={10} color={plain} />
              </View>
              <Text className="text-[9px] font-semibold text-muted">BPM</Text>
            </Pressable>
          ) : (
            <View className="items-center px-1">
              <TextInput
                value={draft ?? String(bpm)}
                onChangeText={setDraft}
                onBlur={commitBpm}
                onSubmitEditing={commitBpm}
                keyboardType="number-pad"
                returnKeyType="done"
                maxLength={3}
                selectTextOnFocus
                accessibilityLabel="Tempo in beats per minute"
                className="w-12 p-0 text-center text-sm font-bold text-foreground"
              />
              <Text className="text-[9px] font-semibold text-muted">BPM</Text>
            </View>
          )}

          <BpmStepButton
            direction={1}
            bpm={bpm}
            locked={tempoLocked}
            onStep={stepBpm}
            onLocked={onLockedTempoPress}
          />
        </View>
      </View>

      <View className="flex-row gap-1.5">
        {SOUND_PRESET_LIST.map((preset) => {
          const selected = preset.id === sound;

          return (
            <Pressable
              key={preset.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onSoundChange(preset.id)}
              className={
                selected
                  ? "flex-1 items-center rounded-lg bg-primary px-1 py-1.5 active:opacity-80"
                  : "flex-1 items-center rounded-lg border border-border bg-background px-1 py-1.5 active:opacity-80"
              }
            >
              <Text
                numberOfLines={1}
                className={
                  selected
                    ? "text-xs font-semibold text-background"
                    : "text-xs font-medium text-foreground"
                }
              >
                {preset.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
