import { useEffect, useRef } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";

import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useCSSVariable } from "uniwind";

import {
  LoopAudioSheet,
  type LoopAudioSheetHandle,
} from "@/features/loops/components/LoopAudioSheet";
import { deleteLoopFile } from "@/features/loops/importLoop";
import { SoundStatusBanner } from "@/features/playback/components/SoundStatusBanner";
import { useChordLooper } from "@/features/playback/hooks/useChordLooper";
import {
  forgetLoop,
  isLoopLoaded,
  loadLoop,
} from "@/features/playback/loopAudio";
import { preloadSound } from "@/features/playback/samples/loader";
import { usePlaybackStore } from "@/features/playback/store";

import { ArrangementCard } from "../components/ArrangementCard";
import { KeySelector } from "../components/KeySelector";
import { ProgressionSummaryCard } from "../components/ProgressionSummaryCard";
import { TimeSignatureSelector } from "../components/TimeSignatureSelector";
import { TransportBar } from "../components/TransportBar";
import { useProgressionStore } from "../store";

export function PracticeView() {
  const progression = useProgressionStore((state) => state.progression);
  const setTonic = useProgressionStore((state) => state.setTonic);
  const setMode = useProgressionStore((state) => state.setMode);
  const setName = useProgressionStore((state) => state.setName);
  const saveProgression = useProgressionStore((state) => state.save);
  const resetProgression = useProgressionStore((state) => state.reset);
  const setBpm = useProgressionStore((state) => state.setBpm);
  const setTimeSignature = useProgressionStore(
    (state) => state.setTimeSignature,
  );
  const setSound = useProgressionStore((state) => state.setSound);
  const loopEnabled = useProgressionStore((state) => state.loopEnabled);
  const setLoopEnabled = useProgressionStore((state) => state.setLoopEnabled);
  const loopStatus = useProgressionStore((state) => state.loopStatus);
  const loopError = useProgressionStore((state) => state.loopError);
  const setLoop = useProgressionStore((state) => state.setLoop);
  const setLoopStatus = useProgressionStore((state) => state.setLoopStatus);
  const metronomeEnabled = useProgressionStore(
    (state) => state.metronomeEnabled,
  );
  const setMetronomeEnabled = useProgressionStore(
    (state) => state.setMetronomeEnabled,
  );
  const quantizeEnabled = useProgressionStore((state) => state.quantizeEnabled);
  const setQuantizeEnabled = useProgressionStore(
    (state) => state.setQuantizeEnabled,
  );
  const isPlaying = usePlaybackStore((state) => state.isPlaying);
  const [foregroundColor] = useCSSVariable(["--color-foreground"]);
  const plainIcon =
    typeof foregroundColor === "string" ? foregroundColor : undefined;
  const loopSheetRef = useRef<LoopAudioSheetHandle>(null);

  const { start, stop } = useChordLooper(() => {
    const state = useProgressionStore.getState();
    return {
      progression: state.progression,
      timeSignature: state.progression.timeSignature,
      isPlaying: false,
      loopEnabled: state.loopEnabled,
      metronomeEnabled: state.metronomeEnabled,
      quantizeEnabled: state.quantizeEnabled,
    };
  });

  // Preload the selected preset's samples as soon as the sound changes.
  useEffect(() => {
    void preloadSound(progression.sound);
  }, [progression.sound]);

  // Decode a persisted loop on mount so the transport never starts before the
  // attached loop buffer is ready.
  useEffect(() => {
    const loop = progression.loop;
    let active = true;

    if (!loop) {
      // Preserve a missing-file notice set by loadProgression; only clear a
      // stale idle/ready status when there is genuinely no loop.
      if (useProgressionStore.getState().loopStatus !== "error") {
        setLoopStatus("idle");
      }
      return;
    }

    if (isLoopLoaded(loop.uri)) {
      setLoopStatus("ready");
      return;
    }

    setLoopStatus("decoding");
    void loadLoop(loop.uri).then((buffer) => {
      if (!active) {
        return;
      }
      setLoopStatus(
        buffer ? "ready" : "error",
        buffer ? null : "Could not decode the saved loop audio.",
      );
    });

    return () => {
      active = false;
    };
  }, [progression.loop, setLoopStatus]);

  const tempoLocked = Boolean(progression.loop);
  const loopProcessing = loopStatus === "copying" || loopStatus === "decoding";

  const removeLoop = () => {
    if (progression.loop) {
      forgetLoop(progression.loop.uri);
      deleteLoopFile(progression.loop.uri);
    }
    setLoop(undefined);
  };

  const promptRemoveLoop = (change: string) => {
    Alert.alert(
      `Remove loop to change ${change}`,
      "The imported loop is locked to the current tempo and time signature.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove loop",
          style: "destructive",
          onPress: removeLoop,
        },
      ],
    );
  };

  const handleBpmChange = (nextBpm: number) => {
    if (tempoLocked) {
      promptRemoveLoop("tempo");
      return;
    }
    setBpm(nextBpm);
  };

  const handleTimeSignatureChange = (
    next: typeof progression.timeSignature,
  ) => {
    if (tempoLocked) {
      promptRemoveLoop("time signature");
      return;
    }
    setTimeSignature(next);
  };

  const handleNew = () => {
    if (isPlaying) {
      stop();
    }
    resetProgression();
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-3 px-4 pb-4 pt-safe"
      >
        <View className="gap-0.5">
          <Text className="text-xl font-bold text-foreground">Practice</Text>
          <Text className="text-xs text-muted">
            Build, hear, and loop your progression.
          </Text>
        </View>

        <SoundStatusBanner sound={progression.sound} />

        <ProgressionSummaryCard
          progression={progression}
          onNameChange={setName}
          onSave={saveProgression}
          onNew={handleNew}
        />

        <View className="gap-3 rounded-2xl border border-border bg-surface p-3">
          <KeySelector
            value={progression.tonic}
            onChange={setTonic}
            mode={progression.mode}
            onModeChange={setMode}
          />
          <View className="h-px bg-border" />
          <TimeSignatureSelector
            value={progression.timeSignature}
            onChange={handleTimeSignatureChange}
          />
        </View>

        <ArrangementCard />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Manage loop audio"
          onPress={() => loopSheetRef.current?.present()}
          className="flex-row items-center justify-between rounded-xl border border-border bg-surface px-3 py-2.5 active:opacity-80"
        >
          <View className="flex-row items-center gap-2">
            <Ionicons
              name="musical-notes-outline"
              size={16}
              color={plainIcon}
            />
            <Text className="text-sm font-semibold text-foreground">
              Loop audio
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <Text
              numberOfLines={1}
              className="max-w-[170px] text-xs text-muted"
            >
              {progression.loop ? progression.loop.name : "Off"}
            </Text>
            <Ionicons name="chevron-forward" size={14} color={plainIcon} />
          </View>
        </Pressable>

        {loopError ? (
          <View className="flex-row items-start gap-2 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2">
            <Ionicons name="alert-circle-outline" size={16} color={plainIcon} />
            <Text className="flex-1 text-xs text-foreground">{loopError}</Text>
          </View>
        ) : null}
      </ScrollView>

      <TransportBar
        isPlaying={isPlaying}
        onTogglePlay={() => {
          if (loopProcessing) {
            return;
          }
          if (isPlaying) {
            stop();
          } else {
            start();
          }
        }}
        loopEnabled={loopEnabled}
        onToggleLoop={() => setLoopEnabled(!loopEnabled)}
        metronomeEnabled={metronomeEnabled}
        onToggleMetronome={() => setMetronomeEnabled(!metronomeEnabled)}
        quantizeEnabled={quantizeEnabled}
        onToggleQuantize={() => setQuantizeEnabled(!quantizeEnabled)}
        bpm={progression.bpm}
        onBpmChange={handleBpmChange}
        tempoLocked={tempoLocked}
        onLockedTempoPress={() => promptRemoveLoop("tempo")}
        loopProcessing={loopProcessing}
        sound={progression.sound}
        onSoundChange={setSound}
      />

      <LoopAudioSheet ref={loopSheetRef} />
    </View>
  );
}
