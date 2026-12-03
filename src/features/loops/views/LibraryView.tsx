import { ScrollView, Text, View } from "react-native";

import { SavedProgressionsList } from "@/features/progression/components/SavedProgressionsList";

export function LibraryView() {
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-4 pb-8 pt-safe"
    >
      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">Library</Text>
        <Text className="text-sm text-muted">
          Load a saved progression into Practice.
        </Text>
      </View>

      <SavedProgressionsList />
    </ScrollView>
  );
}
