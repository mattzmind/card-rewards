/* Quarterly bonuses (from the Wallet chip): a line on what rotating bonuses are, then Upcoming (next quarter's),
   Active (this quarter's, with days left, including any still to activate), and Past bonuses. One full-width row per card; tap it for details. */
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
const isTodo = (r: QuarterRow) => r.state === 'activate' || r.state === 'pick' || r.state === 'confirm';

export default function Bonuses() {
  const c = useColors(), ctx = useCtx(), { QK, daysLeftInQ } = ctx.clock;
  const all = quarterRows(ctx).filter(r => r.state !== 'missed'), past = pastBonuses(ctx);
  /* Split by quarter, not by status: Upcoming is next quarter's (activations open early near quarter end), Active is this
     quarter's, including any not activated yet. A card can be in both: activate now for this quarter, and for the next. */
  const soon = all.filter(r => r.q !== QK), now = all.filter(r => r.q === QK);
  const [showPast, setShowPast] = useState(false);
  const days = `${daysLeftInQ} day${daysLeftInQ === 1 ? '' : 's'} left`;
  const row = (r: QuarterRow) => <Row key={r.w.id + r.q} c={c} r={r} name={dn(ctx, r.w)} onBank={() => openBank(ctx, r.w)} />;

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.wrap} stickyHeaderIndices={[0]}>
      <SheetBar onClose={() => router.back()} title="Quarterly bonuses" />
      <Text style={[styles.intro, { color: c.muted }]}>
        Some cards pay extra on categories that change every 3 months. Most need you to activate them each quarter.
      </Text>

      {soon.length ? (
        <>
          <GroupLabel>Upcoming · starts {shortDate(qStart(soon[0].q))}</GroupLabel>
          <View style={styles.list}>{soon.map(row)}</View>
        </>
      ) : null}

      {now.length ? (
        <>
          <GroupLabel>Active · ends {shortDate(qEnd(QK))} · {days}</GroupLabel>
          <View style={styles.list}>{now.map(row)}</View>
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

/* One card's bonus, full width: art, name + what it covers, rate on the right, then its status or the one action it needs */
function Row({ c, r, name, onBank }: { c: C; r: QuarterRow; name: string; onBank: () => void }) {
  const pending = r.state === 'activate' && !!r.key && r.w.pending === r.key;
  return (
    <Pressable onPress={() => { tap(); openCard(r.w.id); }} accessibilityLabel={`${name}, ${fmtRate(r.rate)}%, ${r.what}`}
      style={[styles.row, { backgroundColor: c.surface, borderColor: isTodo(r) ? c.warn + '66' : 'transparent' }]}>
      <View style={styles.rowTop}>
        <CardArt product={r.w.product} width={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.rowName, { color: c.ink }]} numberOfLines={1}>{name}</Text>
          <Text style={[styles.rowWhat, { color: c.muted }]} numberOfLines={3}>{r.what}</Text>
        </View>
        <Text style={[styles.rowRate, { color: r.state === 'tbd' ? c.muted : c.rate }]}>{fmtRate(r.rate)}%</Text>
      </View>
      {pending ? (
        <View style={styles.action}>
          <Text style={[styles.due, { color: c.ink }]}>Did you activate it?</Text>
          <Btn c={c} title="Yes" onPress={() => finishAct(r.w.id, r.q, true)} />
          <Btn c={c} alt title="Not yet" onPress={() => finishAct(r.w.id, r.q, false)} />
        </View>
      ) : r.state === 'on' ? (
        <View style={styles.status}><Icon name="check" color={c.rate} size={16} strokeWidth={2.6} /><Text style={[styles.statusText, { color: c.rate }]}>{r.key ? 'Activated' : 'Picks set'}</Text></View>
      ) : r.state === 'tbd' ? (
        <Text style={[styles.statusText, { color: c.muted }]}>Not posted yet</Text>
      ) : (
        <View style={styles.action}>
          <Text style={[styles.due, { color: c.warn }]} numberOfLines={2}>{r.due}</Text>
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
  intro: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, marginTop: 4, marginHorizontal: 4 },
  list: { gap: 10 },
  row: { borderRadius: 20, borderWidth: 1.5, padding: 14, gap: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  rowName: { fontFamily: fonts.semibold, fontSize: 16 },
  rowWhat: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, marginTop: 2 },
  rowRate: { fontFamily: fonts.displayHeavy, fontSize: 24, letterSpacing: -0.5 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  due: { flex: 1, fontFamily: fonts.semibold, fontSize: 13 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusText: { fontFamily: fonts.semibold, fontSize: 14 },
  btn: { minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnText: { fontFamily: fonts.semibold, fontSize: 14 },
  pastHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 18, marginHorizontal: 16 },
  pastTitle: { fontFamily: fonts.medium, fontSize: 15 },
  pastList: { borderRadius: 22, overflow: 'hidden' },
  pastRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14, minHeight: 56 },
  pastName: { fontFamily: fonts.semibold, fontSize: 14 },
  pastWhat: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  pastStatus: { fontFamily: fonts.semibold, fontSize: 13 },
});
