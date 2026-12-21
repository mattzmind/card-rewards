/* Schedules the deadline reminders from core/reminders.ts as local phone notifications.
   Apple's pattern: nothing is asked on its own. Reminders start off; a screen explains them first (onboarding's
   "Never miss a 5% quarter", a card's setup, the Notifications inbox, Notification settings) and only when the person
   taps "Turn on" does the phone show its permission prompt.
   Two things must both be true for a reminder to fire:
   - profile.reminders: the person's own choice (undefined = not decided, true = turned on, false = turned off / declined)
   - the phone's permission (usePermission), re-read on launch and whenever the app comes back.
   Every screen reads remindersOn() / useRemindersOn(), so they always agree. */
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { makeClock } from '@/core/dates';
import { reminderPlan } from '@/core/reminders';
import type { NotifyKind } from '@/core/types';

import { create } from 'zustand';

import { useApp } from './app';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

/* Android lists these in the phone's own notification settings, one per kind, matching the rows in Notification settings */
const CHANNELS: Record<NotifyKind, string> = { bonus: 'Quarterly bonuses', picks: 'Category picks' };
let channelsMade = false;
async function makeChannels() {
  if (Platform.OS !== 'android' || channelsMade) return;
  for (const [id, name] of Object.entries(CHANNELS)) await Notifications.setNotificationChannelAsync(id, { name, importance: Notifications.AndroidImportance.DEFAULT });
  channelsMade = true;
}

/* Does the wallet have anything with a quarterly deadline? */
export function needsReminders() {
  const { state, catalog } = useApp.getState();
  return state.wallet.some(w => { const p = catalog.products[w.product]; return !w.inactive && p && (p.rotating || (p.choice || []).some(s => s.period === 'quarter')); });
}

/* What the phone allows: on, can still be asked, or blocked (only the phone's Settings can turn it on) */
export type Permission = 'on' | 'ask' | 'blocked';
/* Last permission seen (not saved: it's re-read on launch); null until the first read */
export const usePermission = create<{ perm: Permission | null }>(() => ({ perm: null }));
const setPerm = (perm: Permission) => usePermission.setState({ perm });

/* Reminders are on only when the person turned them on and the phone allows them */
export const remindersOn = () => useApp.getState().state.profile.reminders === true && usePermission.getState().perm === 'on';
export function useRemindersOn() {
  const chose = useApp(s => s.state.profile.reminders === true), perm = usePermission(s => s.perm);
  return chose && perm === 'on';
}
export async function getPermission(): Promise<Permission> {
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted ? 'on' : p.canAskAgain ? 'ask' : 'blocked';
  } catch { return 'blocked'; }
}

/* Re-read the permission (on launch and whenever the app comes back, since it can change in the phone's Settings).
   It never turns reminders on by itself: a phone that already allows Lucro (a reinstall, or after Erase all data)
   still waits for the person to choose. */
export async function refreshPermission(): Promise<Permission> {
  const perm = await getPermission();
  setPerm(perm);
  return perm;
}

/* Only ever called from a tap on "Turn on": shows the phone's prompt if it hasn't been answered yet.
   Returns whether reminders are now on; false means declined or blocked (point to the phone's Settings). */
export async function enableReminders(): Promise<boolean> {
  let ok = false;
  try {
    const cur = await Notifications.getPermissionsAsync();
    ok = cur.granted || (cur.canAskAgain && (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } })).granted);
  } catch {}
  await refreshPermission();
  useApp.getState().update(s => { s.profile.reminders = ok; if (s.profile.notify == null || !ok) s.profile.notify = {}; });
  await syncReminders();
  return ok;
}

/* The person turns reminders off in Lucro (the phone's permission stays as it is) */
export async function disableReminders() {
  useApp.getState().update(s => { s.profile.reminders = false; });
  await syncReminders();
}

/* Turn one kind of reminder on or off (Notification settings) */
export async function setNotify(kind: NotifyKind, on: boolean) {
  useApp.getState().update(s => { s.profile.notify = { ...s.profile.notify, [kind]: on }; });
  await syncReminders();
}

/* Replace everything scheduled with the current plan */
export async function syncReminders() {
  const { state, catalog } = useApp.getState();
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (state.profile.reminders !== true || (await refreshPermission()) !== 'on') return 0;
    await makeChannels();
    const plan = reminderPlan({ state, catalog, clock: makeClock() });
    for (const r of plan) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { url: '/notifications' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.date, channelId: r.kind },
      });
    }
    return plan.length;
  } catch { return 0; }
}

/* Tapping a reminder opens the Notifications sheet */
export function listenForReminderTaps() {
  const open = (resp: Notifications.NotificationResponse | null) => {
    const url = resp?.notification.request.content.data?.url;
    if (typeof url === 'string') setTimeout(() => router.push(url as '/notifications'), 300);
  };
  Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
