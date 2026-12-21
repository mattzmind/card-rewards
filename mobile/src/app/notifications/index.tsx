/* Notifications (bell): one list, soonest due first. Each row: a colored icon for the kind, a bold title, one line
   of detail, and on the right how long is left (amber within a week) with an unread dot until it's opened.
   Tap a row to open what it's about (the Quarterly bonuses screen, or the card); swipe left to dismiss an
   activation or undo a cap. The gear opens Notification settings in this sheet; Mark all read clears the dots. */
import { router } from 'expo-router';
import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { type Notice, daysUntil, inbox } from '@/core/inbox';
import { shortDate } from '@/core/dates';
import { dismissTask, undoCap } from '@/store/actions';
import { useApp, useCtx } from '@/store/app';
import { enableReminders, useRemindersOn } from '@/store/reminders';
import { Icon } from '@/ui/icon';
import { SheetBar, tap } from '@/ui/parts';
import { GUTTER, fonts, useColors } from '@/ui/theme';
import { toast } from '@/ui/toast';

type C = ReturnType<typeof useColors>;
/* Solid icon squares, one color per kind (white glyph) */
const KIND: Record<Notice['kind'], { icon: string; bg: string }> = {
  activate: { icon: 'bolt', bg: '#f59e0b' }, confirm: { icon: 'refresh', bg: '#14b8a6' },
  pick: { icon: 'list', bg: '#3b82f6' }, cap: { icon: 'gauge', bg: '#8b5cf6' },
};
const UNREAD = '#f43f5e';

export default function Notifications() {
  const c = useColors(), ctx = useCtx(), update = useApp(s => s.update), remindOn = useRemindersOn();
  const list = inbox(ctx), seen = new Set(ctx.state.seen || []);
  const anyUnread = list.some(n => !seen.has(n.id));
  const markRead = (id: string) => update(s => { if (!(s.seen || []).includes(id)) s.seen = [...(s.seen || []), id]; });
  const markAll = () => { tap(); update(s => { s.seen = list.map(n => n.id); }); }; // only current ids, so the list never grows
  const open = (n: Notice) => {
    tap(); markRead(n.id);
    if (n.kind === 'activate' || n.kind === 'confirm') router.push('/bonuses');
    else router.push({ pathname: '/card/[id]', params: { id: n.w.id } });
  };

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.wrap} stickyHeaderIndices={[0]}>
      {/* Same bar as Profile: gear left, title centred, X right */}
      <SheetBar title="Notifications" onClose={() => router.back()}
        left={<Pressable onPress={() => { tap(); router.push('/notifications/settings'); }} accessibilityLabel="Notification settings"
          style={[styles.round, { backgroundColor: c.surface, borderColor: c.line }]}><Icon name="gear" color={c.ink} size={20} /></Pressable>} />

      {list.length > 0 && !remindOn ? (
        <Pressable onPress={async () => { tap(); if (await enableReminders()) toast("Reminders on. We'll give you a heads-up before deadlines."); else router.push('/notifications/settings'); }}
          style={[styles.remind, { backgroundColor: c.surface }]}>
          <View style={[styles.ic, { backgroundColor: c.hl }]}><Icon name="bell" color={c.hlInk} size={22} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rTitle, { color: c.ink }]}>Remind me before deadlines</Text>
            <Text style={[styles.rBody, { color: c.muted }]}>Get a heads-up a week and a day before a bonus or pick is due.</Text>
          </View>
          <Icon name="chevR" color={c.muted} size={18} />
        </Pressable>
      ) : null}

      {list.length ? (
        <>
          <View style={styles.toolbar}>
            <Text style={[styles.count, { color: c.muted }]}>{list.length} notification{list.length === 1 ? '' : 's'}</Text>
            {anyUnread ? <Pressable onPress={markAll} hitSlop={10} accessibilityRole="button"><Text style={[styles.markAll, { color: c.accent }]}>Mark all read</Text></Pressable> : null}
          </View>
          <View>
            {list.map((n, i) => <NoticeRow key={n.id} c={c} n={n} first={i === 0} unread={!seen.has(n.id)} onPress={() => open(n)}
              right={n.due ? daysUntil(ctx, n.due) : null} />)}
          </View>
        </>
      ) : (
        <View style={styles.empty}>
          <View style={[styles.emptyIc, { backgroundColor: c.hl }]}><Icon name="check" color={c.hlInk} size={30} strokeWidth={2.4} /></View>
          <Text style={[styles.emptyH, { color: c.ink }]}>You’re all caught up</Text>
          <Text style={[styles.emptyP, { color: c.muted }]}>Quarterly activations, category picks and spending caps will show up here.</Text>
        </View>
      )}
    </ScrollView>
  );
}

function NoticeRow({ c, n, first, unread, onPress, right }: { c: C; n: Notice; first: boolean; unread: boolean; onPress: () => void; right: { n: number; label: string } | null }) {
  const ref = useRef<SwipeableMethods>(null), k = KIND[n.kind];
  /* Swipe left: Dismiss an activation reminder, or "Not capped" to undo a cap */
  const action = n.kind === 'activate' && n.key && !n.pending ? { label: 'Dismiss', run: () => dismissTask(n.w.id, n.key!) }
    : n.kind === 'cap' && n.key ? { label: 'Not capped', run: () => undoCap(n.w.id, n.key!) } : null;
  /* A swipe must never count as a tap (same guard as Wallet rows): ignore presses that moved, that land while the row
     is being dragged, or while its action is open (then a tap just closes it). */
  const start = useRef({ x: 0, y: 0 }), swiping = useRef(false), open = useRef(false);
  const settle = (isOpen: boolean) => { open.current = isOpen; setTimeout(() => { swiping.current = false; }, 250); };
  const onRowPress = (e: { nativeEvent: { pageX: number; pageY: number } }) => {
    const moved = Math.abs(e.nativeEvent.pageX - start.current.x) > 8 || Math.abs(e.nativeEvent.pageY - start.current.y) > 8;
    if (moved || swiping.current) return;
    if (open.current) { ref.current?.close(); return; }
    onPress();
  };
  const row = (
    <Pressable onPressIn={e => { start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; }} onPress={onRowPress} accessibilityLabel={`${unread ? 'Unread. ' : ''}${n.title}. ${n.body}${right ? `. ${right.label} left` : ''}`}
      style={[styles.row, { backgroundColor: c.bg }, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
      <View style={[styles.kind, { backgroundColor: k.bg }]}><Icon name={k.icon} color="#fff" size={22} strokeWidth={2.2} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.nTitle, { color: c.ink }]} numberOfLines={2}>{n.title}</Text>
        <Text style={[styles.nBody, { color: c.muted }]} numberOfLines={3}>{n.body}</Text>
      </View>
      <View style={styles.side}>
        {right ? <Text style={[styles.when, { color: right.n <= 7 ? c.warn : c.muted }]}>{right.label}</Text>
          : n.resets ? <Text style={[styles.when, { color: c.muted }]}>{shortDate(n.resets)}</Text> : <Text style={styles.when}> </Text>}
        {unread ? <View style={[styles.dot, { backgroundColor: UNREAD }]} /> : null}
      </View>
    </Pressable>
  );
  if (!action) return row;
  return (
    <Swipeable ref={ref} friction={1.6} rightThreshold={50} overshootRight={false}
      onSwipeableOpenStartDrag={() => { swiping.current = true; }} onSwipeableCloseStartDrag={() => { swiping.current = true; }}
      onSwipeableOpen={() => settle(true)} onSwipeableClose={() => settle(false)} onSwipeableWillClose={() => settle(false)}
      renderRightActions={() => (
        <Pressable onPress={() => { tap(); ref.current?.close(); action.run(); }} style={[styles.swipe, { backgroundColor: n.kind === 'cap' ? '#0f766e' : '#b7791f' }]}
          accessibilityLabel={`${action.label}: ${n.title}`}>
          <Text style={styles.swipeText}>{action.label}</Text>
        </Pressable>
      )}>
      {row}
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER, paddingBottom: 48 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  remind: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, marginTop: 10 },
  ic: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 },
  rBody: { fontFamily: fonts.body, fontSize: 14, marginTop: 3 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 4, minHeight: 32 },
  count: { fontFamily: fonts.medium, fontSize: 14 },
  markAll: { fontFamily: fonts.semibold, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 16 },
  kind: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  nTitle: { fontFamily: fonts.bold, fontSize: 16.5, lineHeight: 22 },
  nBody: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, marginTop: 3 },
  side: { alignItems: 'flex-end', gap: 12, minWidth: 56 },
  when: { fontFamily: fonts.medium, fontSize: 14 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  swipe: { width: 104, alignItems: 'center', justifyContent: 'center' },
  swipeText: { fontFamily: fonts.semibold, fontSize: 14, color: '#fff' },
  empty: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 20 },
  emptyIc: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyH: { fontFamily: fonts.display, fontSize: 22, marginBottom: 6 },
  emptyP: { fontFamily: fonts.body, fontSize: 15, textAlign: 'center' },
});
