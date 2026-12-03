import { Pressable, Text, View } from 'react-native';

import type { SoundId } from '@/features/progression/types';

import { retrySound } from '../samples/loader';
import { useSoundStatus } from '../samples/useSoundStatus';
import { getSoundPreset } from '../sounds';

interface SoundStatusBannerProps {
  sound: SoundId;
}

/**
 * Surfaces sample loading failures. Because there is no synth fallback, a
 * failed decode means silence, so the user must be told why and given a retry.
 */
export function SoundStatusBanner({ sound }: SoundStatusBannerProps) {
  const status = useSoundStatus(sound);
  const preset = getSoundPreset(sound);

  if (status.state === 'error') {
    return (
      <View className="gap-2 rounded-2xl border border-accent bg-surface p-4">
        <Text className="text-sm font-semibold text-foreground">
          Couldn&apos;t load the {preset.name} samples
        </Text>
        <Text className="text-xs text-muted">{status.message}</Text>
        <Pressable
          onPress={() => {
            void retrySound(sound);
          }}
          className="self-start rounded-xl bg-primary px-3 py-2 active:opacity-80"
        >
          <Text className="text-sm font-semibold text-background">Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (status.state === 'loading') {
    return (
      <View className="rounded-2xl border border-border bg-surface p-4">
        <Text className="text-xs text-muted">
          Loading {preset.name} samples…
        </Text>
      </View>
    );
  }

  return null;
}
