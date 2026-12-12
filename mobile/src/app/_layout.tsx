import { BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import { IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold, IBMPlexSans_700Bold } from '@expo-google-fonts/ibm-plex-sans';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useApp } from '@/store/app';
import { flushOutbox } from '@/store/feedback';
import { enableReminders, listenForReminderTaps, needsReminders, refreshPermission, syncReminders } from '@/store/reminders';
import { useColors, useScheme } from '@/ui/theme';
import { OpeningSplash } from '@/ui/opening';
import { ToastHost } from '@/ui/toast';
import { WelcomeOverlay } from '@/ui/welcome';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded] = useFonts({
    BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold,
    IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold, IBMPlexSans_700Bold,
  });
  const scheme = useScheme(), c = useColors();
  const onboarded = useApp(s => s.state.onboarded || s.state.wallet.length > 0);
  const syncCatalog = useApp(s => s.syncCatalog);

  useEffect(() => { if (loaded) SplashScreen.hideAsync(); }, [loaded]);
  useEffect(() => { syncCatalog(); flushOutbox(); }, [syncCatalog]);
  /* Keep deadline reminders in step with the wallet. They're on by default: the first time the wallet has a card
     with quarterly deadlines, ask for notification permission (unless the phone has blocked it). */
  const wallet = useApp(s => s.state.wallet), reminders = useApp(s => s.state.profile.reminders);
  useEffect(() => {
    if (reminders === false || !onboarded) return;
    const t = setTimeout(() => { if (reminders) syncReminders(); else if (needsReminders()) enableReminders(); }, 800);
    return () => clearTimeout(t);
  }, [wallet, reminders, onboarded]);
  useEffect(() => listenForReminderTaps(), []);
  /* The permission can change in the phone's Settings, so re-read it on launch and whenever the app comes back */
  useEffect(() => {
    refreshPermission();
    const sub = AppState.addEventListener('change', st => { if (st === 'active') refreshPermission(); });
    return () => sub.remove();
  }, []);
  if (!loaded) return null;

  /* Standard iOS modal (full-height page sheet, swipe down to close). A shorter custom-height formSheet is drawn as
     floating Liquid Glass on iOS 26, which lights up faintly wherever you tap. */
  const sheet = { presentation: 'modal' as const, contentStyle: { backgroundColor: c.bg } };
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, background: c.bg, card: c.surface, text: c.ink, border: c.line, primary: c.accent } };
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={theme}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="(tabs)" />
            {/* profile and notifications are stacks of their own (subpages push inside the sheet) */}
            {['answer', 'card/[id]', 'add', 'notifications', 'display', 'report', 'profile', 'bonuses'].map(name => (
              <Stack.Screen key={name} name={name} options={sheet} />
            ))}
          </Stack.Protected>
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
          </Stack.Protected>
        </Stack>
        <ToastHost />
        <WelcomeOverlay />
        <OpeningSplash />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
