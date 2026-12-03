import { createMMKV } from 'react-native-mmkv';
import type { StateStorage } from 'zustand/middleware';

export const appStorage = createMMKV({ id: 'music-app' });

export const zustandStorage: StateStorage = {
  setItem: (name, value) => {
    appStorage.set(name, value);
  },
  getItem: (name) => appStorage.getString(name) ?? null,
  removeItem: (name) => {
    appStorage.remove(name);
  },
};
