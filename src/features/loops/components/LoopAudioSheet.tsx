import { forwardRef, useImperativeHandle, useRef } from "react";
import { Pressable, Text, View } from "react-native";

import { BottomSheetModal, BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useCSSVariable } from "uniwind";

import {
  forgetLoop,
  loadLoop,
  validateLoopTempo,
} from "@/features/playback/loopAudio";
import { useProgressionStore } from "@/features/progression/store";

import type { PickedLoop } from "../importLoop";
import { deleteLoopFile, pickLoopFile } from "../importLoop";
import { LoopAudioCard } from "./LoopAudioCard";

export interface LoopAudioSheetHandle {
  present: () => void;
}

export const LoopAudioSheet = forwardRef<LoopAudioSheetHandle>(
  function LoopAudioSheet(_props, ref) {
    const sheetRef = useRef<BottomSheetModal>(null);
    const loop = useProgressionStore((state) => state.progression.loop);
    const bpm = useProgressionStore((state) => state.progression.bpm);
    const setLoop = useProgressionStore((state) => state.setLoop);
    const loopStatus = useProgressionStore((state) => state.loopStatus);
    const loopError = useProgressionStore((state) => state.loopError);
    const setLoopStatus = useProgressionStore((state) => state.setLoopStatus);
    const processing = loopStatus === "copying" || loopStatus === "decoding";
    const [surface, muted] = useCSSVariable([
      "--color-surface",
      "--color-muted",
    ]);
    const sheetBackground = typeof surface === "string" ? surface : undefined;
    const handleColor = typeof muted === "string" ? muted : undefined;

    useImperativeHandle(
      ref,
      () => ({
        present: () => sheetRef.current?.present(),
      }),
      [],
    );

    const handleImport = async () => {
      if (processing) {
        return;
      }

      let picked: PickedLoop | null = null;

      try {
        picked = await pickLoopFile({
          onSelected: () => setLoopStatus("copying"),
        });
        if (!picked) {
          return;
        }

        setLoopStatus("decoding");
        const buffer = await loadLoop(picked.uri);
        if (!buffer) {
          deleteLoopFile(picked.uri);
          setLoopStatus("error", "Could not decode this audio file.");
          return;
        }

        // Read the live tempo/meter: the user may have adjusted them while the
        // picker or decoder was open.
        const current = useProgressionStore.getState().progression;
        const validation = validateLoopTempo(
          buffer,
          current.bpm,
          current.timeSignature,
        );
        if (!validation.ok) {
          forgetLoop(picked.uri);
          deleteLoopFile(picked.uri);
          setLoopStatus("error", validation.message);
          return;
        }

        const previous = loop;
        setLoop({
          uri: picked.uri,
          name: picked.name,
          bars: validation.bars,
          durationSeconds: validation.durationSeconds,
          trimStartSeconds: validation.trimStartSeconds,
        });

        if (previous && previous.uri !== picked.uri) {
          forgetLoop(previous.uri);
          deleteLoopFile(previous.uri);
        }
      } catch (cause) {
        if (picked) {
          forgetLoop(picked.uri);
          deleteLoopFile(picked.uri);
        }
        setLoopStatus(
          "error",
          cause instanceof Error ? cause.message : String(cause),
        );
      }
    };

    const handleRemove = () => {
      if (loop) {
        forgetLoop(loop.uri);
        deleteLoopFile(loop.uri);
      }
      setLoop(undefined);
    };

    return (
      <BottomSheetModal
        ref={sheetRef}
        snapPoints={["62%", "90%"]}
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
                Loop audio
              </Text>
              <Text className="text-xs text-muted">
                Import a beat and keep it locked to the bar grid.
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

          <LoopAudioCard
            loop={loop}
            bpm={bpm}
            status={loopStatus}
            error={loopError}
            onImport={handleImport}
            onRemove={handleRemove}
          />
        </BottomSheetScrollView>
      </BottomSheetModal>
    );
  },
);

LoopAudioSheet.displayName = "LoopAudioSheet";
