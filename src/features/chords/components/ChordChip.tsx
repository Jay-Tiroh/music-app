import { Text, View } from 'react-native';

import { formatSemitone } from '@/features/chords/notation';
import type { Quality } from '@/features/chords/types';
import { QUALITY_LABELS } from '@/features/chords/types';
import { useSettingsStore } from '@/features/settings/store';

interface ChordChipProps {
  semitone: number;
  quality: Quality;
  beats?: number;
}

export function ChordChip({ semitone, quality, beats }: ChordChipProps) {
  const accidental = useSettingsStore((state) => state.accidental);
  const notation = useSettingsStore((state) => state.notation);
  const solfaLabels = useSettingsStore((state) => state.solfaLabels);

  const label = formatSemitone(semitone, notation, accidental, solfaLabels);

  return (
    <View className="flex-row items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
      <Text className="text-base font-semibold text-foreground">{label}</Text>
      <Text className="text-xs text-muted">{QUALITY_LABELS[quality]}</Text>
      {beats === undefined ? null : (
        <Text className="text-xs text-muted">{beats} beats</Text>
      )}
    </View>
  );
}
