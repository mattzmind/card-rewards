/* Notification settings, pushed inside the Profile sheet (and the Notifications inbox's, via notifications/settings).
   Grouped like Profile, with a back arrow.
   The phone controls whether Lucro may notify and how (banners, sounds, Lock Screen); this screen only picks which
   activity sends a reminder. While reminders are off, a banner explains them and "Turn on" asks (the phone's prompt
   only appears then), or points to the phone's Settings when it's blocked. */
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { notifyOn } from '@/core/reminders';
import type { NotifyKind } from '@/core/types';
import { useCtx } from '@/store/app';
import { disableReminders, enableReminders, refreshPermission, setNotify, usePermission, useRemindersOn } from '@/store/reminders';
import { Icon } from '@/ui/icon';
import { Button, Footnote, GroupLabel, List, Row, SheetBar, tap } from '@/ui/parts';
import { GUTTER, fonts, useColors } from '@/ui/theme';

const KINDS: { kind: NotifyKind; icon: string; title: string; sub: string }[] = [
  { kind: 'bonus', icon: 'bolt', title: 'Quarterly bonuses', sub: 'When a bonus opens, and before it’s due' },
  { kind: 'picks', icon: 'list', title: 'Category picks', sub: 'Before next quarter’s picks are due' },
];

export default function NotificationSettings() {
  const c = useColors(), ctx = useCtx();
  const perm = usePermission(s => s.perm), on = useRemindersOn();
  useEffect(() => {
    refreshPermission();
    const sub = AppState.addEventListener('change', st => { if (st === 'active') refreshPermission(); });
    return () => sub.remove();
  }, []);
  const blocked = perm === 'blocked';
  const turnOn = async () => { tap(); await enableReminders(); };
  /* Turning the last kind off turns reminders off */
  const flip = (kind: NotifyKind, v: boolean) => {
    tap(); setNotify(kind, v);
    if (!v && KINDS.every(k => k.kind === kind || !notifyOn(ctx, k.kind))) disableReminders();
  };
  const openSettings = () => { tap(); Linking.openSettings().catch(() => {}); };

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.wrap} stickyHeaderIndices={[0]}>
      <SheetBar onBack={() => router.back()} title="Notifications" />

      {perm && !on ? (
        <View style={[styles.banner, { backgroundColor: c.surface }]}>
          <View style={styles.bannerHead}>
            <View style={[styles.ic, { backgroundColor: c.hl }]}><Icon name="bell" color={c.hlInk} size={22} /></View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.bannerH, { color: c.ink }]}>{!blocked ? 'Get a heads-up before deadlines' : 'Notifications are off for Lucro'}</Text>
              <Text style={[styles.bannerP, { color: c.muted }]}>
                {!blocked ? 'Lucro reminds you before bonuses need activating and category picks are due.'
                  : 'Turn them on in your phone’s Settings to get reminders before bonuses and picks are due.'}
              </Text>
            </View>
          </View>
          <Button kind="lime" title={!blocked ? 'Turn on' : 'Open Settings'} onPress={!blocked ? turnOn : openSettings} />
        </View>
      ) : null}

      <GroupLabel>Remind me about</GroupLabel>
      <List grouped style={!on ? { opacity: 0.5 } : undefined}>
        {KINDS.map((k, i) => (
          <Row key={k.kind} first={i === 0} icon={k.icon} title={k.title} sub={k.sub}
            right={<Switch value={on && notifyOn(ctx, k.kind)} disabled={!on} onValueChange={v => flip(k.kind, v)}
              trackColor={{ true: '#16a34a' }} accessibilityLabel={k.title} />} />
        ))}
      </List>
      <Footnote>Sounds, banners and Lock Screen are set in your phone’s Settings.</Footnote>
      {on ? (
        <Pressable onPress={openSettings} accessibilityRole="link" style={styles.link}>
          <Text style={[styles.linkText, { color: c.accent }]}>Open phone Settings</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER, paddingBottom: 48 },
  banner: { borderRadius: 22, padding: 16, gap: 14, marginTop: 8 },
  bannerHead: { flexDirection: 'row', gap: 12 },
  ic: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bannerH: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 },
  bannerP: { fontFamily: fonts.body, fontSize: 14, marginTop: 3 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 16 },
  linkText: { fontFamily: fonts.semibold, fontSize: 14 },
});
