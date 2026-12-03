import { ScrollView, Text, View } from 'react-native';

import { LoopAudioCard } from '../components/LoopAudioCard';

export function LibraryView() {
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-4 pb-8 pt-safe"
    >
      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">Library</Text>
        <Text className="text-sm text-muted">
          Saved progressions and loop audio will appear here.
        </Text>
      </View>

      <LoopAudioCard />

      <View className="gap-1 rounded-2xl border border-border bg-surface p-4">
        <Text className="text-sm font-semibold text-foreground">
          Saved progressions
        </Text>
        <Text className="text-xs text-muted">
          Nothing saved yet. Save a progression from the Practice tab to see it
          here.
        </Text>
      </View>
    </ScrollView>
  );
}
