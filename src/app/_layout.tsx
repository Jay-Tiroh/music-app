import "../global.css";

import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { Tabs } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  SafeAreaListener,
  SafeAreaProvider,
} from "react-native-safe-area-context";
import { Uniwind, useCSSVariable, useResolveClassNames } from "uniwind";

SplashScreen.preventAutoHideAsync().catch(() => {
  // The splash screen may already be hidden during fast refresh.
});

export default function RootLayout() {
  const tabBarStyle = useResolveClassNames("border-t border-border bg-surface");
  const [activeColor, inactiveColor] = useCSSVariable([
    "--color-primary",
    "--color-muted",
  ]);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {
      // Ignore hide errors during fast refresh.
    });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SafeAreaListener
          onChange={({ insets }) => {
            Uniwind.updateInsets(insets);
          }}
        >
          <BottomSheetModalProvider>
            <Tabs
              screenOptions={{
                headerShown: false,
                tabBarStyle,
                tabBarActiveTintColor:
                  typeof activeColor === "string" ? activeColor : undefined,
                tabBarInactiveTintColor:
                  typeof inactiveColor === "string" ? inactiveColor : undefined,
              }}
            >
              <Tabs.Screen name="index" options={{ title: "Practice" }} />
              <Tabs.Screen name="library" options={{ title: "Library" }} />
              <Tabs.Screen name="settings" options={{ title: "Settings" }} />
            </Tabs>
          </BottomSheetModalProvider>
        </SafeAreaListener>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
