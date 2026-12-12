/* Notifications is one sheet with its own stack: the gear pushes Notification settings inside the same sheet
   (back arrow, or swipe right). */
import { Stack } from 'expo-router';

import { useColors } from '@/ui/theme';

export default function NotificationsLayout() {
  const c = useColors();
  return <Stack screenOptions={{ headerShown: false, fullScreenGestureEnabled: true, contentStyle: { backgroundColor: c.bg } }} />;
}
