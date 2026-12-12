/* Profile is one sheet with its own stack: the menu, then Data & Privacy and Notification settings slide in from the
   right inside the same sheet. Each subpage has a back arrow, and swiping right anywhere goes back. */
import { Stack } from 'expo-router';

import { useColors } from '@/ui/theme';

export default function ProfileLayout() {
  const c = useColors();
  return <Stack screenOptions={{ headerShown: false, fullScreenGestureEnabled: true, contentStyle: { backgroundColor: c.bg } }} />;
}
