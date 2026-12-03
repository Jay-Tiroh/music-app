import { Pressable, Text, TextInput, View } from 'react-native';

import type { Accidental, NotationStyle } from '@/features/chords/notation';
import { DEFAULT_SOLFA_LABELS } from '@/features/chords/notation';

import { useSettingsStore } from '../store';

const NOTATION_OPTIONS: readonly { id: NotationStyle; label: string }[] = [
  { id: 'names', label: 'Note names' },
  { id: 'numbers', label: 'Nashville numbers' },
  { id: 'solfa', label: 'Solfa' },
];

const ACCIDENTAL_OPTIONS: readonly { id: Accidental; label: string }[] = [
  { id: 'sharp', label: 'Sharps' },
  { id: 'flat', label: 'Flats' },
];

export function NotationSettings() {
  const accidental = useSettingsStore((state) => state.accidental);
  const notation = useSettingsStore((state) => state.notation);
  const solfaLabels = useSettingsStore((state) => state.solfaLabels);
  const setAccidental = useSettingsStore((state) => state.setAccidental);
  const setNotation = useSettingsStore((state) => state.setNotation);
  const setSolfaLabel = useSettingsStore((state) => state.setSolfaLabel);
  const resetSolfaLabels = useSettingsStore((state) => state.resetSolfaLabels);

  return (
    <View className="gap-5">
      <View className="gap-2">
        <Text className="text-sm font-semibold text-foreground">Notation</Text>
        <View className="flex-row flex-wrap gap-2">
          {NOTATION_OPTIONS.map((option) => {
            const selected = option.id === notation;

            return (
              <Pressable
                key={option.id}
                onPress={() => setNotation(option.id)}
                className={
                  selected
                    ? 'rounded-xl bg-primary px-3 py-2 active:opacity-80'
                    : 'rounded-xl border border-border bg-surface px-3 py-2 active:opacity-80'
                }
              >
                <Text
                  className={
                    selected
                      ? 'text-sm font-semibold text-background'
                      : 'text-sm text-foreground'
                  }
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="gap-2">
        <Text className="text-sm font-semibold text-foreground">Accidentals</Text>
        <View className="flex-row gap-2">
          {ACCIDENTAL_OPTIONS.map((option) => {
            const selected = option.id === accidental;

            return (
              <Pressable
                key={option.id}
                onPress={() => setAccidental(option.id)}
                className={
                  selected
                    ? 'rounded-xl bg-primary px-3 py-2 active:opacity-80'
                    : 'rounded-xl border border-border bg-surface px-3 py-2 active:opacity-80'
                }
              >
                <Text
                  className={
                    selected
                      ? 'text-sm font-semibold text-background'
                      : 'text-sm text-foreground'
                  }
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="gap-2">
        <Text className="text-sm font-semibold text-foreground">Solfa labels</Text>
        <Text className="text-xs text-muted">
          Movable-do labels for each of the 12 chromatic degrees.
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {solfaLabels.map((label, index) => (
            <TextInput
              key={DEFAULT_SOLFA_LABELS[index] ?? String(index)}
              value={label}
              onChangeText={(value) => setSolfaLabel(index, value)}
              maxLength={4}
              autoCapitalize="none"
              autoCorrect={false}
              className="w-16 rounded-lg border border-border bg-surface px-2 py-2 text-center text-sm text-foreground"
            />
          ))}
        </View>
        <Pressable
          onPress={resetSolfaLabels}
          className="self-start rounded-xl border border-border bg-surface px-3 py-2 active:opacity-80"
        >
          <Text className="text-sm text-foreground">Reset solfa labels</Text>
        </Pressable>
      </View>
    </View>
  );
}
