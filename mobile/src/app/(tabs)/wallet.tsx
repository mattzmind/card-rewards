/* Wallet: summary, sort/filter, pinned + grouped lists. Press and hold a card to drag it (My order);
   swipe a card for actions; tap for details. */
import { router, useScrollToTop } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, AppState as RNAppState, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Sortable from 'react-native-sortables';

import { activeWallet, fmtRate } from '@/core/engine';
import type { WalletCard, WalletFilter } from '@/core/types';
import {
  FILTER_DEFAULT, VIEW_DEFAULT, activeFilterCount, filterValueLabel, viewOf, walletFiltered, walletGroups, walletSorted, walletSummary, walletTip,
} from '@/core/wallet';
import { reorder } from '@/store/actions';
import { useApp, useCtx } from '@/store/app';
import { HeaderButtons, ScreenTitle } from '@/ui/header-buttons';
import { Hero } from '@/ui/hero';
import { Icon } from '@/ui/icon';
import { Button, tap } from '@/ui/parts';
import { QuarterCard } from '@/ui/quarter-card';
import { TopFade, useScrollY } from '@/ui/top-fade';
import { GUTTER, fonts, useColors } from '@/ui/theme';
import { WalletRow } from '@/ui/wallet-row';

export default function Wallet() {
  const c = useColors(), insets = useSafeAreaInsets(), ctx = useCtx(), update = useApp(s => s.update);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  useScrollToTop(scrollRef);
  const { y, onScroll } = useScrollY();
  const [showOff, setShowOff] = useState(false);
  /* New tip each time the app opens or comes back from the background */
  const [seed, setSeed] = useState(Math.random);
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', s => { if (s === 'active') setSeed(Math.random()); });
    return () => sub.remove();
  }, []);
  const v = viewOf(ctx), nf = activeFilterCount(v.f);
  const act = activeWallet(ctx), all = ctx.state.wallet;
  const active = walletFiltered(ctx, act, v.f);
  const off = walletFiltered(ctx, all.filter(w => w.inactive), v.f).sort((a, b) => b.inactive!.localeCompare(a.inactive!));
  const pinned = walletSorted(ctx, active.filter(w => w.pinned), v), groups = walletGroups(ctx, walletSorted(ctx, active.filter(w => !w.pinned), v), v);
  const shown = [...pinned, ...groups.flatMap(g => g.items)].map(w => w.id);
  const canDrag = v.sort === 'custom' && !nf; // drag to reorder only in "My order" (hidden for now), and never on a filtered list
  /* Bottom spacing. On iOS the inset already includes the floating tab bar, so the + sits just above it and
     the list ends just above the +. Android's tab screen already stops above its bar. */
  const fabBottom = Platform.OS === 'ios' ? insets.bottom + 12 : 16, listPad = fabBottom + 60 + 12;
  const sum = walletSummary(ctx), tip = walletTip(ctx, seed);
  const clearFilter = (k: keyof WalletFilter | '*') => { tap(); update(s => { const cur = viewOf({ ...ctx, state: s }); s.view = { ...cur, f: k === '*' ? { ...FILTER_DEFAULT } : { ...cur.f, [k]: FILTER_DEFAULT[k] } }; }); };

  const list = (items: WalletCard[], key: string) => {
    const row = (w: WalletCard, i: number) => <WalletRow w={w} showRate={v.showRate} showLast4={v.showLast4} first={i === 0} />;
    return (
      <View key={key} style={[styles.list, { backgroundColor: c.surface }]}>
        {canDrag && items.length > 1 ? (
          <Sortable.Grid columns={1} data={items} keyExtractor={w => w.id} scrollableRef={scrollRef} rowGap={0}
            activeItemScale={1.03} dragActivationDelay={350} overDrag="vertical"
            renderItem={({ item, index }) => row(item, index)}
            onDragEnd={({ data, fromIndex, toIndex }) => { if (fromIndex !== toIndex) reorder(data.map(w => w.id), shown); }} />
        ) : items.map((w, i) => <View key={w.id}>{row(w, i)}</View>)}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: listPad, flexGrow: all.length ? undefined : 1 }}>
        <Hero style={[styles.hero, { paddingTop: insets.top + 4 }]}>
          <View style={styles.topRow}><ScreenTitle>Wallet</ScreenTitle><HeaderButtons /></View>
          <Text style={[styles.meta, { color: c.ink }]}>{act.length} CARD{act.length === 1 ? '' : 'S'}  ·  {sum.banks} BANK{sum.banks === 1 ? '' : 'S'}</Text>
        </Hero>

        <View style={{ paddingHorizontal: GUTTER, flex: all.length ? undefined : 1 }}>
          {act.length ? (
            <>
              <QuarterCard />
              {tip && ctx.state.profile.showTips !== false ? (
                <Pressable onPress={() => { tap(); router.push({ pathname: '/answer', params: { c: tip.catId } }); }}
                  style={[styles.best, { backgroundColor: c.surface }]}>
                  <Icon name="trophy" color={c.rate} size={20} />
                  <Text style={[styles.bestText, { color: c.ink }]}>Tip: <Text style={{ fontFamily: fonts.bold }}>{tip.card}</Text> earns <Text style={{ fontFamily: fonts.bold, color: c.rate }}>{fmtRate(tip.rate)}%</Text> on {tip.catLabel.toLowerCase()}</Text>
                  <Icon name="chevR" color={c.muted} size={18} />
                </Pressable>
              ) : null}
            </>
          ) : null}

          {all.length ? (
            <View style={styles.toolbar}>
              <Pill c={c} icon="sort" label="Sort" on={v.sort !== VIEW_DEFAULT.sort || v.order !== VIEW_DEFAULT.order || v.group !== 'none'} onPress={() => router.push({ pathname: '/display', params: { mode: 'sort' } })} />
              <Pill c={c} icon="filter" label={`Filter${nf ? ` · ${nf}` : ''}`} on={!!nf} onPress={() => router.push({ pathname: '/display', params: { mode: 'filter' } })} />
            </View>
          ) : null}
          {nf ? (
            <View style={styles.chips}>
              {(Object.keys(FILTER_DEFAULT) as (keyof WalletFilter)[]).filter(k => v.f[k] !== FILTER_DEFAULT[k]).map(k => (
                <Pressable key={k} onPress={() => clearFilter(k)} accessibilityLabel={`Remove filter ${filterValueLabel(ctx, k, v.f[k])}`}
                  style={[styles.chip, { borderColor: c.ink, backgroundColor: c.surface }]}>
                  <Text style={[styles.chipText, { color: c.ink }]}>{filterValueLabel(ctx, k, v.f[k])}</Text><Icon name="x" color={c.ink} size={14} />
                </Pressable>
              ))}
              <Pressable onPress={() => clearFilter('*')} style={styles.clearAll}><Text style={[styles.link, { color: c.accent }]}>Clear all</Text></Pressable>
            </View>
          ) : null}

          {!all.length ? (
            <View style={[styles.empty, styles.emptyCenter]}>
              <Text style={[styles.emptyH, { color: c.ink }]}>No cards yet</Text>
              <Text style={[styles.emptyP, { color: c.muted }]}>Add the cards you carry and Earn picks the best one for every purchase.</Text>
              <View style={styles.emptyBtn}><Button title="Add a card" onPress={() => router.push('/add')} /></View>
            </View>
          ) : !active.length && nf ? (
            <View style={styles.empty}>
              <Text style={[styles.emptyP, { color: c.muted }]}>No cards match these filters.</Text>
              <Button kind="ghost" title="Clear filters" onPress={() => clearFilter('*')} />
            </View>
          ) : !active.length ? (
            <Text style={[styles.hint, { color: c.muted }]}>All your cards are deactivated. Reactivate one below or tap + to add a card.</Text>
          ) : (
            <>
              {pinned.length ? <><SecHead c={c} icon="pin" title="Pinned" />{list(pinned, 'pinned')}</> : null}
              {groups.map(g => (
                <View key={g.key}>
                  {g.title ? <SecHead c={c} title={g.title} n={g.items.length} /> : pinned.length ? <SecHead c={c} title="All cards" /> : <View style={{ height: 18 }} />}
                  {list(g.items, g.key)}
                </View>
              ))}
              {!ctx.state.dragTipSeen && active.length > 1 ? (
                <Text style={[styles.hint, { color: c.muted, textAlign: 'center' }]}>
                  {canDrag ? 'Tip: press and hold a card to move it. Swipe a card for more options.' : 'Tip: swipe a card to pin, edit, deactivate or delete it.'}{' '}
                  <Text style={{ color: c.accent, fontFamily: fonts.semibold }} onPress={() => update(s => { s.dragTipSeen = true; })}>Got it</Text>
                </Text>
              ) : null}
            </>
          )}

          {off.length ? (
            <>
              <Pressable onPress={() => { tap(); setShowOff(!showOff); }} style={[styles.more, { backgroundColor: c.surface }]} accessibilityState={{ expanded: showOff }}>
                <Icon name="archive" color={c.ink} size={20} />
                <Text style={[styles.moreText, { color: c.ink }]}>Deactivated cards ({off.length})</Text>
                <Icon name={showOff ? 'chevD' : 'chevR'} color={c.muted} size={18} />
              </Pressable>
              {showOff ? (
                <>
                  <Text style={[styles.hint, { color: c.muted }]}>Cards you no longer use. They don’t show up on Earn or in notifications.</Text>
                  <View style={[styles.list, { backgroundColor: c.surface }]}>
                    {off.map((w, i) => <WalletRow key={w.id} w={w} showRate={false} showLast4={v.showLast4} first={i === 0} />)}
                  </View>
                </>
              ) : null}
            </>
          ) : null}
        </View>
      </Animated.ScrollView>
      <TopFade y={y} />

      {/* Bottom right, just above the tab bar (like Todoist) */}
      <Pressable onPress={() => { tap(); router.push('/add'); }} accessibilityLabel="Add a card"
        style={({ pressed }) => [styles.fab, { backgroundColor: c.primary, bottom: fabBottom, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
        <Icon name="plus" color={c.onPrimary === '#ffffff' ? c.hl : c.onPrimary} size={28} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

type C = ReturnType<typeof useColors>;
function Pill({ c, icon, label, on, onPress }: { c: C; icon: string; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }}
      style={[styles.pill, { borderColor: on ? c.ink : c.line, backgroundColor: on ? c.hl + '4D' : c.surface }]}>
      <Icon name={icon} color={c.ink} size={18} /><Text style={[styles.pillText, { color: c.ink }]} numberOfLines={1}>{label}</Text><Icon name="chevD" color={c.muted} size={16} />
    </Pressable>
  );
}
function SecHead({ c, title, icon, n }: { c: C; title: string; icon?: string; n?: number }) {
  return (
    <View style={styles.sec}>
      {icon ? <Icon name={icon} color={c.ink} size={18} /> : null}
      <Text style={[styles.secText, { color: c.ink }]}>{title}</Text>
      {n != null ? <Text style={[styles.secN, { color: c.muted }]}>{n}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: GUTTER, paddingBottom: 18, overflow: 'hidden' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44, marginBottom: 8 },
  meta: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1 },
  best: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, marginTop: 12, minHeight: 52 },
  bestText: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  toolbar: { flexDirection: 'row', gap: 10, marginTop: 20 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, minHeight: 44, flexShrink: 1 },
  pillText: { fontFamily: fonts.semibold, fontSize: 14, flexShrink: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, minHeight: 36 },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
  clearAll: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  link: { fontFamily: fonts.semibold, fontSize: 14 },
  list: { borderRadius: 22, overflow: 'hidden' },
  sec: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26, marginBottom: 10, marginHorizontal: 4 },
  secText: { fontFamily: fonts.display, fontSize: 20 },
  secN: { fontFamily: fonts.body, fontSize: 15 },
  hint: { fontFamily: fonts.body, fontSize: 13, marginTop: 14, marginHorizontal: 2, lineHeight: 19 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingHorizontal: 16, minHeight: 52, marginTop: 20 },
  moreText: { flex: 1, fontFamily: fonts.semibold, fontSize: 15 },
  empty: { alignItems: 'stretch', gap: 10, paddingVertical: 36 },
  emptyCenter: { flex: 1, justifyContent: 'center', paddingTop: 0, paddingBottom: 36 }, // no cards: centred below the header
  emptyBtn: { alignSelf: 'center', minWidth: 180 },
  emptyH: { fontFamily: fonts.display, fontSize: 22, textAlign: 'center' },
  emptyP: { fontFamily: fonts.body, fontSize: 15, textAlign: 'center', marginBottom: 8 },
  fab: { position: 'absolute', right: 20, width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
});
