import { Pressable, Text, View } from 'react-native';

import { useProgressionStore } from '@/features/progression/store';

import { ChordChip } from '../components/ChordChip';
import { defaultQualityFor, isDiatonic } from '../notation';

const SEMITONES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

export function ChordPickerView() {
  const mode = useProgressionStore((state) => state.progression.mode);
  const updateSlot = useProgressionStore((state) => state.updateSlot);

  return (
    <View className="gap-3">
      <Text className="text-sm font-semibold text-foreground">Chord picker</Text>
      <Text className="text-xs text-muted">
        Diatonic chords are highlighted. Chromatic chords default to a major
        quality.
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {SEMITONES.map((semitone) => {
          const diatonic = isDiatonic(mode, semitone);

          return (
            <Pressable
              key={semitone}
              onPress={() =>
                updateSlot(0, {
                  semitone,
                  quality: defaultQualityFor(mode, semitone),
                })
              }
              className={
                diatonic
                  ? 'rounded-xl active:opacity-70'
                  : 'rounded-xl opacity-50 active:opacity-70'
              }
            >
              <ChordChip
                semitone={semitone}
                quality={defaultQualityFor(mode, semitone)}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
