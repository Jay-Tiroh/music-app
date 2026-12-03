import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";

import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";

import type { GetChordLooperState } from "../engine";
import { ChordLooper } from "../engine";
import { usePlaybackStore } from "../store";

export interface ChordLooperControls {
  start: () => void;
  stop: () => void;
}

const KEEP_AWAKE_TAG = "chord-looper-playback";

export function useChordLooper(
  getState: GetChordLooperState,
): ChordLooperControls {
  const getStateRef = useRef(getState);
  useEffect(() => {
    getStateRef.current = getState;
  }, [getState]);

  const looperRef = useRef<ChordLooper | null>(null);
  const frameRef = useRef<number | null>(null);
  const pollingRef = useRef(false);
  const keepAwakeRef = useRef(false);
  const lastPositionRef = useRef<{
    slotIndex: number | null;
    barIndex: number | null;
  }>({ slotIndex: null, barIndex: null });

  const acquireKeepAwake = useCallback(() => {
    if (keepAwakeRef.current) {
      return;
    }
    keepAwakeRef.current = true;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG)
      .then(() => {
        // Playback may have stopped before activation resolved.
        if (!keepAwakeRef.current) {
          void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
        }
      })
      .catch(() => {
        keepAwakeRef.current = false;
      });
  }, []);

  const releaseKeepAwake = useCallback(() => {
    if (!keepAwakeRef.current) {
      return;
    }
    keepAwakeRef.current = false;
    void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {
      // The lock may already be released after an interruption.
    });
  }, []);

  const stopPolling = useCallback(() => {
    pollingRef.current = false;
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    lastPositionRef.current = { slotIndex: null, barIndex: null };
  }, []);

  /**
   * One lightweight frame loop replaces per-step timers or store updates. The
   * position is derived from `audioContext.currentTime`, and Zustand is only
   * touched when the audible slot or bar actually changes.
   */
  const startPolling = useCallback(() => {
    if (pollingRef.current) {
      return;
    }

    pollingRef.current = true;
    lastPositionRef.current = { slotIndex: null, barIndex: null };

    const loop = () => {
      if (!pollingRef.current) {
        return;
      }

      // Do zero React/Zustand work while the app is backgrounded.
      if (AppState.currentState !== "active") {
        frameRef.current = requestAnimationFrame(loop);
        return;
      }

      const position = looperRef.current?.getActivePosition() ?? null;
      const nextSlot = position?.slotIndex ?? null;
      const nextBar = position?.barIndex ?? null;
      const last = lastPositionRef.current;

      if (last.slotIndex !== nextSlot || last.barIndex !== nextBar) {
        lastPositionRef.current = {
          slotIndex: nextSlot,
          barIndex: nextBar,
        };
        usePlaybackStore.getState().setActivePosition(nextSlot, nextBar);
      }

      frameRef.current = requestAnimationFrame(loop);
    };

    frameRef.current = requestAnimationFrame(loop);
  }, []);

  useEffect(() => {
    looperRef.current = new ChordLooper(() => getStateRef.current(), {
      onStopped: () => {
        stopPolling();
        releaseKeepAwake();
        usePlaybackStore.getState().reset();
      },
    });

    return () => {
      stopPolling();
      looperRef.current?.stop(true);
      looperRef.current = null;
      releaseKeepAwake();
      usePlaybackStore.getState().reset();
    };
  }, [releaseKeepAwake, stopPolling]);

  const start = useCallback(() => {
    acquireKeepAwake();
    usePlaybackStore.getState().setPlaying(true);
    startPolling();
    looperRef.current?.start();
  }, [acquireKeepAwake, startPolling]);

  const stop = useCallback(() => {
    // The engine decides when playback actually ends: immediately without
    // quantization, or on the next downbeat with it. `onStopped` then clears
    // the UI state and releases keep-awake.
    looperRef.current?.stop();
  }, []);

  return { start, stop };
}
