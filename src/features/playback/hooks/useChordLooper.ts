import { useCallback, useRef } from 'react';

import type { GetChordLooperState } from '../engine';
import { ChordLooper } from '../engine';

export interface ChordLooperControls {
  start: () => void;
  stop: () => void;
}

export function useChordLooper(getState: GetChordLooperState): ChordLooperControls {
  const getStateRef = useRef(getState);
  getStateRef.current = getState;

  const looperRef = useRef<ChordLooper | null>(null);
  if (looperRef.current === null) {
    looperRef.current = new ChordLooper(() => getStateRef.current());
  }

  const start = useCallback(() => {
    looperRef.current?.start();
  }, []);

  const stop = useCallback(() => {
    looperRef.current?.stop();
  }, []);

  return { start, stop };
}
