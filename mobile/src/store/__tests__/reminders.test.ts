/// <reference types="jest" />
/* Reminders are opt-in: the person's choice (profile.reminders) plus the phone's permission, and the phone is only asked on a tap. */
const mem: Record<string, string> = {};
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: (k: string) => mem[k] ?? null, setItemSync: (k: string, v: string) => { mem[k] = v; } } }));
const perm = { granted: true, canAskAgain: true };
const scheduled: string[] = [];
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(), AndroidImportance: { DEFAULT: 3 }, SchedulableTriggerInputTypes: { DATE: 'date' },
  getPermissionsAsync: jest.fn(async () => perm), requestPermissionsAsync: jest.fn(async () => perm),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => { scheduled.length = 0; }),
  scheduleNotificationAsync: jest.fn(async (n: { identifier: string }) => { scheduled.push(n.identifier); }),
  setNotificationChannelAsync: jest.fn(async () => null),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

import type { Profile } from '@/core/types';

import { fresh, newCard, upgrade, useApp } from '../app';
import { disableReminders, enableReminders, refreshPermission, remindersOn, setNotify } from '../reminders';

const pr = () => useApp.getState().state.profile;
const start = (profile: Partial<Profile>) => useApp.getState().replace(upgrade({ ...fresh(), onboarded: true,
  wallet: ['chase_freedom_flex', 'usbank_cash_plus'].map(newCard), profile: { name: '', theme: 'system', ...profile } }));

const notif = jest.requireMock('expo-notifications');
beforeEach(() => { perm.granted = true; perm.canAskAgain = true; scheduled.length = 0; notif.requestPermissionsAsync.mockClear(); });

test('a phone that already allows Lucro does not turn reminders on by itself', async () => {
  start({});
  expect(await refreshPermission()).toBe('on');
  expect(pr().reminders).toBeUndefined();
  expect(remindersOn()).toBe(false);
  expect(scheduled).toEqual([]);
});

test('Turn on: the phone prompt shows only then, and reminders are scheduled once allowed', async () => {
  perm.granted = false;
  start({});
  await refreshPermission();
  expect(notif.requestPermissionsAsync).not.toHaveBeenCalled();
  notif.requestPermissionsAsync.mockImplementationOnce(async () => { perm.granted = true; return perm; });
  expect(await enableReminders()).toBe(true);
  expect(notif.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(remindersOn()).toBe(true);
  expect(scheduled.length).toBeGreaterThan(0);
});

test('declining the prompt leaves reminders off; a blocked phone is never prompted', async () => {
  perm.granted = false;
  start({});
  notif.requestPermissionsAsync.mockImplementationOnce(async () => { perm.canAskAgain = false; return perm; });
  expect(await enableReminders()).toBe(false);
  expect(pr().reminders).toBe(false);
  expect(await enableReminders()).toBe(false);
  expect(notif.requestPermissionsAsync).toHaveBeenCalledTimes(1);
});

test('turning reminders off in Lucro clears what was scheduled; blocking in the phone pauses them', async () => {
  start({ reminders: true, notify: {} });
  await setNotify('bonus', true);
  expect(scheduled.length).toBeGreaterThan(0);
  perm.granted = false; perm.canAskAgain = false;
  await refreshPermission();
  expect(remindersOn()).toBe(false);
  expect(pr().reminders).toBe(true); // their choice is kept for when the phone allows it again
  perm.granted = true;
  await refreshPermission();
  expect(remindersOn()).toBe(true);
  await disableReminders();
  expect(remindersOn()).toBe(false);
  expect(scheduled).toEqual([]);
});

test('not asked yet stays not asked', async () => {
  perm.granted = false;
  start({});
  expect(await refreshPermission()).toBe('ask');
  expect(pr().reminders).toBeUndefined();
});

test('turning a kind off reschedules without it', async () => {
  start({ reminders: true, notify: {} });
  await refreshPermission();
  await setNotify('bonus', true);
  const before = [...scheduled];
  await setNotify('bonus', false);
  expect(pr().notify).toEqual({ bonus: false });
  expect(scheduled.length).toBeGreaterThan(0);
  expect(scheduled.length).toBeLessThan(before.length);
  expect(scheduled.every(id => /^pick/.test(id))).toBe(true);
});
