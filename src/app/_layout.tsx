import "../global.css";

import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Tabs } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  SafeAreaListener,
  SafeAreaProvider,
} from "react-native-safe-area-context";
import { Uniwind, useCSSVariable, useResolveClassNames } from "uniwind";

import { prewarmAllSounds } from "@/features/playback/samples/loader";

SplashScreen.preventAutoHideAsync().catch(() => {
  // The splash screen may already be hidden during fast refresh.
});

/** Never hold the splash screen forever if a native decode stalls. */
const PREWARM_TIMEOUT_MS = 15_000;

export default function RootLayout() {
  const tabBarStyle = useResolveClassNames("border-t border-border bg-surface");
  const [activeColor, inactiveColor] = useCSSVariable([
    "--color-primary",
    "--color-muted",
  ]);

  useEffect(() => {
    let active = true;
    let guard: ReturnType<typeof setTimeout> | undefined;

    const timeout = new Promise<void>((resolve) => {
      guard = setTimeout(resolve, PREWARM_TIMEOUT_MS);
    });

    // Decode every preset while the splash screen is visible. Once this
    // finishes, switching sounds during playback is an in-memory lookup and
    // never blocks on the native decoder.
    void Promise.race([prewarmAllSounds(), timeout])
      .catch((error: unknown) => {
        console.warn("[samples] prewarm failed", error);
      })
      .finally(() => {
        if (guard) {
          clearTimeout(guard);
        }
        if (!active) {
          return;
        }
        SplashScreen.hideAsync().catch(() => {
          // Ignore hide errors during fast refresh.
        });
      });

    return () => {
      active = false;
      if (guard) {
        clearTimeout(guard);
      }
    };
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
              <Tabs.Screen
                name="index"
                options={{
                  title: "Practice",
                  tabBarIcon: ({ color, size, focused }) => (
                    <Ionicons
                      name={focused ? "musical-notes" : "musical-notes-outline"}
                      size={size}
                      color={color}
                    />
                  ),
                }}
              />
              <Tabs.Screen
                name="library"
                options={{
                  title: "Library",
                  tabBarIcon: ({ color, size, focused }) => (
                    <Ionicons
                      name={focused ? "library" : "library-outline"}
                      size={size}
                      color={color}
                    />
                  ),
                }}
              />
              <Tabs.Screen
                name="settings"
                options={{
                  title: "Settings",
                  tabBarIcon: ({ color, size, focused }) => (
                    <Ionicons
                      name={focused ? "settings" : "settings-outline"}
                      size={size}
                      color={color}
                    />
                  ),
                }}
              />
            </Tabs>
          </BottomSheetModalProvider>
        </SafeAreaListener>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
