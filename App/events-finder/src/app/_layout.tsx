import { DarkTheme, DefaultTheme, Stack, Theme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider } from '../hooks/useAuth';
import { SavedEventsProvider } from '../hooks/useSaved';
import { ThemePreferenceProvider, useTheme } from '../hooks/useTheme';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemePreferenceProvider>
        <AuthProvider>
          <SavedEventsProvider>
            <ThemedStack />
          </SavedEventsProvider>
        </AuthProvider>
      </ThemePreferenceProvider>
    </GestureHandlerRootView>
  );
}

function ThemedStack() {
  const { scheme, colors } = useTheme();

  // Headers, back buttons and screen backgrounds follow the app's colors.
  const navigationTheme = useMemo<Theme>(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.background,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [scheme, colors]);

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerTintColor: colors.primary, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Map' }} />
        <Stack.Screen name="event/[id]" options={{ title: 'Event details' }} />
        <Stack.Screen name="sign-in" options={{ title: 'Sign in', presentation: 'modal' }} />
        <Stack.Screen name="create-event" options={{ title: 'Create event', presentation: 'modal' }} />
        <Stack.Screen name="my-events" options={{ title: 'My events' }} />
        <Stack.Screen name="edit-profile" options={{ title: 'Profile & social links' }} />
      </Stack>
    </ThemeProvider>
  );
}
