import { Pressable, Text, View } from 'react-native';

import { formatTimeSignature, TIME_SIGNATURE_PRESETS } from '../timeSignature';
import type { TimeSignature } from '../types';

interface TimeSignatureSelectorProps {
  value: TimeSignature;
  onChange: (timeSignature: TimeSignature) => void;
}

export function TimeSignatureSelector({
  value,
  onChange,
}: TimeSignatureSelectorProps) {
  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-semibold text-foreground">
          Time signature
        </Text>
        <Text className="text-sm font-semibold text-primary">
          {formatTimeSignature(value)}
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {TIME_SIGNATURE_PRESETS.map((preset) => {
          const label = formatTimeSignature(preset);
          const selected =
            preset.beatsPerBar === value.beatsPerBar &&
            preset.beatUnit === value.beatUnit;

          return (
            <Pressable
              key={label}
              onPress={() => onChange(preset)}
              className={
                selected
                  ? 'rounded-xl bg-primary px-3 py-2 active:opacity-80'
                  : 'rounded-xl border border-border bg-background px-3 py-2 active:opacity-80'
              }
            >
              <Text
                className={
                  selected
                    ? 'text-sm font-semibold text-background'
                    : 'text-sm text-foreground'
                }
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
