/* Quarterly bonuses (from the Wallet chip): how far through the quarter we are, then one tile per card with a quarterly
   bonus (art, rate, categories, and its status or the one thing to do), next quarter's once activation opens, and
   Past bonuses. Tap a tile for the card's details. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { qEnd, qLabel, qStart, shortDate } from '@/core/dates';
import { dn, fmtRate } from '@/core/engine';
import { type PastBonus, type QuarterRow, pastBonuses, quarterRows } from '@/core/wallet';
import { confirmSame, finishAct, startAct } from '@/store/actions';
import { useCtx } from '@/store/app';
import { CardArt } from '@/ui/card-art';
import { Icon } from '@/ui/icon';
import { openBank } from '@/ui/links';
import { GroupLabel, SheetBar, tap } from '@/ui/parts';
import { GUTTER, fonts, useColors } from '@/ui/theme';

type C = ReturnType<typeof useColors>;
const openCard = (id: string) => router.push({ pathname: '/card/[id]', params: { id } });
const PAST: Record<PastBonus['status'], string> = { missed: 'Activation closed', activated: 'Activated', ended: 'Ended' };

export default function Bonuses() {
  const c = useColors(), ctx = useCtx(), { QK, NOW, daysLeftInQ } = ctx.clock;
  const all = quarterRows(ctx).filter(r => r.state !== 'missed'), past = pastBonuses(ctx);
  /* Next quarter: activations that open early, and (near quarter end) next quarter's picks */
  const now = all.filter(r => r.q === QK), soon = all.filter(r => r.q !== QK);
  const [showPast, setShowPast] = useState(false);
  const start = qStart(QK), end = qEnd(QK), done = Math.min(1, Math.max(0, (NOW.getTime() - start.getTime()) / (end.getTime() + 864e5 - start.getTime())));

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.wrap} stickyHeaderIndices={[0]}>
      <SheetBar onClose={() => router.back()} title="Quarterly bonuses" />

      <View style={[styles.progress, { backgroundColor: c.surface }]}>
        <View style={styles.progressHead}>
          <Text style={[styles.qTitle, { color: c.ink }]}>{qLabel(QK)}</Text>
          <Text style={[styles.qDays, { color: daysLeftInQ <= 14 ? c.warn : c.muted }]}>{daysLeftInQ} day{daysLeftInQ === 1 ? '' : 's'} left</Text>
        </View>
        <View style={[styles.bar, { backgroundColor: c.surface2 }]} accessibilityLabel={`${Math.round(done * 100)}% through the quarter`}>
          <View style={[styles.barFill, { width: `${done * 100}%`, backgroundColor: daysLeftInQ <= 14 ? c.warn : c.rate }]} />
        </View>
        <Text style={[styles.qRange, { color: c.muted }]}>{shortDate(start)} – {shortDate(end)}</Text>
      </View>

      {now.length ? (
        <>
          <GroupLabel>This quarter</GroupLabel>
          <View style={styles.grid}>{now.map(r => <Tile key={r.w.id + r.q} c={c} r={r} name={dn(ctx, r.w)} onBank={() => openBank(ctx, r.w)} />)}</View>
        </>
      ) : null}

      {soon.length ? (
        <>
          <GroupLabel>{qLabel(soon[0].q)} · get ready</GroupLabel>
          <View style={styles.grid}>{soon.map(r => <Tile key={r.w.id + r.q} c={c} r={r} name={dn(ctx, r.w)} onBank={() => openBank(ctx, r.w)} />)}</View>
        </>
      ) : null}

      {past.length ? (
        <>
          <Pressable onPress={() => { tap(); setShowPast(!showPast); }} style={styles.pastHead} accessibilityRole="button" accessibilityState={{ expanded: showPast }}>
            <Text style={[styles.pastTitle, { color: c.muted }]}>Past bonuses ({past.length})</Text>
            <Icon name={showPast ? 'chevD' : 'chevR'} color={c.muted} size={16} />
          </Pressable>
          {showPast ? (
            <View style={[styles.pastList, { backgroundColor: c.surface }]}>
              {past.map((x, i) => (
                <Pressable key={x.w.id + x.q} onPress={() => { tap(); openCard(x.w.id); }} style={[styles.pastRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}
                  accessibilityLabel={`${dn(ctx, x.w)}, ${qLabel(x.q)}, ${x.what}, ${PAST[x.status]}`}>
                  <View style={{ opacity: 0.5 }}><CardArt product={x.w.product} width={34} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.pastName, { color: c.muted }]} numberOfLines={1}>{dn(ctx, x.w)}  {fmtRate(x.rate)}%  · {qLabel(x.q)}</Text>
                    <Text style={[styles.pastWhat, { color: c.muted }]} numberOfLines={2}>{x.what}</Text>
                  </View>
                  <Text style={[styles.pastStatus, { color: c.muted }]}>{PAST[x.status]}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

/* One card's bonus: art, rate, what it covers, then its status or the one action it needs */
function Tile({ c, r, name, onBank }: { c: C; r: QuarterRow; name: string; onBank: () => void }) {
  const pending = r.state === 'activate' && !!r.key && r.w.pending === r.key;
  const todo = r.state === 'activate' || r.state === 'pick' || r.state === 'confirm';
  return (
    <Pressable onPress={() => { tap(); openCard(r.w.id); }} accessibilityLabel={`${name}, ${fmtRate(r.rate)}%, ${r.what}`}
      style={[styles.tile, { backgroundColor: c.surface, borderColor: todo ? c.warn + '66' : 'transparent' }]}>
      <View style={styles.tileTop}>
        <CardArt product={r.w.product} width={56} />
        <Text style={[styles.tileRate, { color: r.state === 'tbd' ? c.muted : c.rate }]}>{fmtRate(r.rate)}%</Text>
      </View>
      <Text style={[styles.tileName, { color: c.ink }]} numberOfLines={2}>{name}</Text>
      <Text style={[styles.tileWhat, { color: c.muted }]} numberOfLines={3}>{r.what}</Text>
      <View style={{ flex: 1 }} />
      {pending ? (
        <View style={{ gap: 6 }}>
          <Text style={[styles.tileDue, { color: c.ink }]}>Did you activate it?</Text>
          <View style={styles.tileBtns}>
            <Btn c={c} title="Yes" onPress={() => finishAct(r.w.id, r.q, true)} />
            <Btn c={c} alt title="Not yet" onPress={() => finishAct(r.w.id, r.q, false)} />
          </View>
        </View>
      ) : r.state === 'on' ? (
        <View style={styles.status}><Icon name="check" color={c.rate} size={16} strokeWidth={2.6} /><Text style={[styles.statusText, { color: c.rate }]}>{r.key ? 'Activated' : 'Picks set'}</Text></View>
      ) : r.state === 'tbd' ? (
        <Text style={[styles.tileDue, { color: c.muted }]}>Not posted yet</Text>
      ) : (
        <View style={{ gap: 6 }}>
          {r.due ? <Text style={[styles.tileDue, { color: c.warn }]} numberOfLines={2}>{r.due}</Text> : null}
          {r.state === 'activate' ? <Btn c={c} title="Activate" onPress={() => { startAct(r.w.id, r.key!); onBank(); }} />
            : r.state === 'pick' ? <Btn c={c} title="Choose" onPress={() => openCard(r.w.id)} />
            : <Btn c={c} title="Keep same" onPress={() => confirmSame(r.w.id)} />}
        </View>
      )}
    </Pressable>
  );
}

function Btn({ c, title, onPress, alt }: { c: C; title: string; onPress: () => void; alt?: boolean }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} hitSlop={6} style={[styles.btn, { backgroundColor: alt ? c.surface2 : c.primary }]}>
      <Text style={[styles.btnText, { color: alt ? c.ink : c.onPrimary }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER, paddingBottom: 48 },
  progress: { borderRadius: 22, padding: 16, gap: 10, marginTop: 8 },
  progressHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  qTitle: { fontFamily: fonts.display, fontSize: 22 },
  qDays: { fontFamily: fonts.semibold, fontSize: 15 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  qRange: { fontFamily: fonts.body, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '48%', flexGrow: 0, minHeight: 210, borderRadius: 20, borderWidth: 1.5, padding: 14, gap: 4 }, // two across; an odd last tile stays half width
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  tileRate: { fontFamily: fonts.displayHeavy, fontSize: 26, letterSpacing: -0.6 },
  tileName: { fontFamily: fonts.semibold, fontSize: 15 },
  tileWhat: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  tileDue: { fontFamily: fonts.semibold, fontSize: 13, marginTop: 8 },
  tileBtns: { flexDirection: 'row', gap: 6 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  statusText: { fontFamily: fonts.semibold, fontSize: 14 },
  btn: { minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  btnText: { fontFamily: fonts.semibold, fontSize: 14 },
  pastHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 18, marginHorizontal: 16 },
  pastTitle: { fontFamily: fonts.medium, fontSize: 15 },
  pastList: { borderRadius: 22, overflow: 'hidden' },
  pastRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14, minHeight: 56 },
  pastName: { fontFamily: fonts.semibold, fontSize: 14 },
  pastWhat: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  pastStatus: { fontFamily: fonts.semibold, fontSize: 13 },
});
