/* Wallet: a slim chip for this quarter's bonuses ("Q4 2026 bonuses · 20 days left · 1 to do"), shown while the wallet
   has a rotating or quarterly-pick card. Tapping it opens the Quarterly bonuses screen (app/bonuses.tsx). */
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { qLabel } from '@/core/dates';
import { pastBonuses, quarterRows } from '@/core/wallet';
import { useCtx } from '@/store/app';

import { Icon } from './icon';
import { tap } from './parts';
import { fonts, useColors } from './theme';

export function QuarterCard() {
  const c = useColors(), ctx = useCtx(), { QK, daysLeftInQ } = ctx.clock;
  const rows = quarterRows(ctx).filter(r => r.state !== 'missed');
  if (!rows.length && !pastBonuses(ctx).length) return null;
  const todo = rows.filter(r => r.state === 'activate' || r.state === 'pick' || r.state === 'confirm').length;
  const days = `${daysLeftInQ}d left`; // short, so the chip stays one line on small phones
  return (
    <Pressable onPress={() => { tap(); router.push('/bonuses'); }} accessibilityRole="button"
      accessibilityLabel={`${qLabel(QK)} bonuses, ${daysLeftInQ} days left${todo ? `, ${todo} to do` : ''}`}
      style={[styles.chip, { backgroundColor: c.surface }]}>
      <Icon name="bolt" color={todo ? c.warn : c.rate} size={18} />
      <Text style={[styles.title, { color: c.ink }]} numberOfLines={1}>{qLabel(QK)} bonuses</Text>
      <Text style={[styles.meta, { color: c.muted }]} numberOfLines={1}>{days}</Text>
      {todo ? <View style={[styles.todo, { backgroundColor: c.warnBg }]}><Text style={[styles.todoText, { color: c.warn }]}>{todo} to do</Text></View> : null}
      <Icon name="chevR" color={c.muted} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 18, paddingHorizontal: 14, minHeight: 50, marginTop: 8 },
  title: { flexShrink: 1, fontFamily: fonts.display, fontSize: 16 },
  meta: { flex: 1, fontFamily: fonts.medium, fontSize: 13, textAlign: 'right' },
  todo: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  todoText: { fontFamily: fonts.semibold, fontSize: 12.5 },
});
