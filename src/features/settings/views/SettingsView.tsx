import { ScrollView, Text } from 'react-native';

import { NotationSettings } from '../components/NotationSettings';

export function SettingsView() {
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-4 pb-8 pt-safe"
    >
      <Text className="text-2xl font-bold text-foreground">Settings</Text>
      <NotationSettings />
    </ScrollView>
  );
}
