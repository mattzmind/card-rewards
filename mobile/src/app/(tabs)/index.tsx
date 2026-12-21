/* Earn: greeting, store/category search, a row of round shortcuts (favorites, most used, recent, popular), then the
   categories your cards earn extra in as tiles; "See all" opens every category A to Z (app/categories.tsx). */
import { router, useScrollToTop } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CAT_GROUPS, catById, catName } from '@/core/cats';
import { activeWallet, allTasks, dn, fmtRate, norm, rank, searchAll, visibleCats } from '@/core/engine';
import { earnCats, quickPicks } from '@/core/wallet';
import { myName, useApp, useCtx } from '@/store/app';
import { CardArt } from '@/ui/card-art';
import { HeaderButtons, ScreenTitle } from '@/ui/header-buttons';
import { Hero } from '@/ui/hero';
import { Icon } from '@/ui/icon';
import { Button, List, Row, SectionTitle, Tile, tap } from '@/ui/parts';
import { GUTTER, fonts, useColors } from '@/ui/theme';
import { TopFade, useScrollY } from '@/ui/top-fade';

/* Switched off for now (kept so they can come back): the card peeking in the hero, and "N CARDS READY" */
/* Also off: the separate Recent chips (recents now feed the shortcuts) and the old Quick picks tile panel */
/* catList: categories as a list with the winning rate and card (off: tiles, no rates) */
const SHOW = { cardPeek: false, cardCount: false, recentChips: false, pickTiles: false, catList: false };

const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const openAnswer = (c: string, s?: string) => router.push({ pathname: '/answer', params: s ? { c, s } : { c } });

export default function Earn() {
  const c = useColors(), insets = useSafeAreaInsets(), { width } = useWindowDimensions();
  const third = Math.floor((width - GUTTER * 2 - 20) / 3); // tile width when three share a row (gap 10)
  const quarter = Math.floor((width - GUTTER * 2) / 4); // shortcut width, four across
  const ctx = useCtx(), state = useApp(s => s.state), update = useApp(s => s.update);
  const [q, setQ] = useState('');
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  useScrollToTop(scrollRef);
  const { y, onScroll } = useScrollY();
  const act = activeWallet(ctx), tasks = allTasks(ctx).length, name = myName(state);
  const top = act.find(w => w.pinned) || act[0];
  const vis = visibleCats(ctx), stores = ctx.catalog.stores || [];
  /* Your categories, plus an Everything else tile (in Bills & everything else) for anywhere without a bonus */
  const mine = earnCats(ctx), listed = [...mine, catById('other')!], picks = quickPicks(ctx);
  const everyday = mine.length ? 0 : rank(ctx, catById('other')!)[0]?.rate ?? 0;
  const recents = state.recents.filter(x => catById(x.c) && (!x.s || stores.some(s => s.id === x.s)));
  const res = q.trim() ? searchAll(ctx, q) : null;
  /* Offer "Request a store" once the search looks like a name (2+ letters) that isn't already listed */
  const canRequest = !!res && norm(q).length >= 2 && !res.st.some(s => norm(s.name) === norm(q));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Animated.ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: insets.bottom + 24, flexGrow: act.length ? undefined : 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentInsetAdjustmentBehavior="never">
      <Hero style={[styles.hero, { paddingTop: insets.top + 4 }]}>
        <View style={styles.brandRow}>
          <ScreenTitle>Earn</ScreenTitle>
          <HeaderButtons />
        </View>
        {SHOW.cardPeek && top ? <View style={[styles.peek, { top: insets.top + 58 }]} pointerEvents="none"><CardArt product={top.product} width={120} plain /></View> : null}
        <Text style={[styles.greet, { color: c.ink }]} numberOfLines={2}>{greeting()}{name ? `, ${name}` : ''}</Text>
        <Text style={[styles.tag, { color: c.muted }]}>Every purchase pays you back.</Text>
        {SHOW.cardCount ? (
          <Text style={[styles.meta, { color: c.ink }]}>
            {act.length} CARD{act.length === 1 ? '' : 'S'} READY{tasks ? <Text style={{ color: c.warn }}>{`  ·  ${tasks} NEED${tasks === 1 ? 'S' : ''} SETUP`}</Text> : null}
          </Text>
        ) : null}
      </Hero>

      {!act.length ? (
        <View style={[styles.emptyBox, { paddingHorizontal: GUTTER }]}>
          <Text style={[styles.emptyH, { color: c.ink }]}>Add your first card</Text>
          <Text style={[styles.emptyP, { color: c.muted }]}>Lucro shows which card wins at every store. Add the cards you carry to get started.</Text>
          <View style={styles.emptyBtn}><Button title="Add a card" onPress={() => router.push('/add')} /></View>
        </View>
      ) : (
      <View style={{ paddingHorizontal: GUTTER }}>
        <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Icon name="search" color={c.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Where are you shopping?" placeholderTextColor={c.muted}
            style={[styles.searchInput, { color: c.ink }]} autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" />
        </View>

        {res ? (
          <>
            {res.st.length || res.ct.length ? (
              <List style={{ marginTop: 12 }}>
                {res.st.map((s, i) => <Row key={s.id} first={i === 0} icon={s.cat} title={s.name}
                  sub={catName(s.cat) + (s.id === 'costco' || s.id === 'costco_gas' ? ' · Visa only' : '')} onPress={() => openAnswer(s.cat, s.id)} />)}
                {res.ct.map((x, i) => <Row key={x.id} first={!res.st.length && i === 0} icon={x.id} title={x.label} sub="Category" onPress={() => openAnswer(x.id)} />)}
              </List>
            ) : <Text style={[styles.hint, { color: c.muted }]}>No store called “{q.trim()}” in the list.</Text>}
            {canRequest ? <List style={{ marginTop: 12 }}>
              <Row first icon="plus" title={`Request “${q.trim()}”`} sub="Small shop or local restaurant missing? Ask us to add it"
                onPress={() => { tap(); router.push({ pathname: '/report', params: { missing: q.trim() } }); }} />
            </List> : null}
            <SectionTitle>Local or not listed? Pick what it is</SectionTitle>
            <View style={styles.tiles}>{vis.map(x => <Tile key={x.id} width={third} icon={x.id} label={x.label} onPress={() => openAnswer(x.id)} />)}</View>
          </>
        ) : (
          <>
            <View style={styles.shortcuts} accessibilityLabel="Quick picks">
              {picks.map(f => (
                <Pressable key={f.c + (f.s || '')} onPress={() => { tap(); openAnswer(f.c, f.s); }} accessibilityRole="button" accessibilityLabel={f.label}
                  style={({ pressed }) => [styles.shortcut, { width: quarter, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
                  <View style={[styles.round, { backgroundColor: c.surface, borderColor: c.line }]}><Icon name={f.c} color={c.accent} size={26} /></View>
                  <Text style={[styles.roundLabel, { color: c.ink }]} numberOfLines={2}>{f.label}</Text>
                </Pressable>
              ))}
            </View>

            {SHOW.pickTiles ? <>
            <SectionTitle>Quick picks</SectionTitle>
            <View style={[styles.panel, { backgroundColor: c.surface }]}>
              {!state.favs.length ? <Text style={[styles.hint, { color: c.muted, marginTop: 0, marginBottom: 10 }]}>Where you shop most. Star any answer to pin it here.</Text> : null}
              <View style={styles.tiles}>
                {/* Up to 4: two across (like the old Popular panel); 5–6: three across, sized for the panel's padding */}
                {picks.map(f => <Tile key={f.c + (f.s || '')} wide={picks.length <= 4} width={picks.length <= 4 ? undefined : third - 8} icon={f.c} label={f.label} onPress={() => openAnswer(f.c, f.s)} />)}
              </View>
            </View>
            </> : null}

            {SHOW.recentChips && recents.length ? (
              <>
                <SectionTitle right={<Pressable hitSlop={12} onPress={() => { tap(); update(s => { s.recents = []; }); }}><Text style={[styles.link, { color: c.accent }]}>Clear</Text></Pressable>}>Recent</SectionTitle>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {recents.map(x => {
                    const st = x.s ? stores.find(s => s.id === x.s) : null;
                    return (
                      <Pressable key={x.c + (x.s || '')} onPress={() => openAnswer(x.c, x.s || undefined)}
                        style={[styles.chip, { backgroundColor: c.surface, borderColor: c.line }]}>
                        <Icon name={x.c} color={c.accent} size={18} />
                        <Text style={[styles.chipText, { color: c.ink }]}>{st ? st.name : catName(x.c)}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}

            <SectionTitle right={<Pressable hitSlop={12} onPress={() => { tap(); router.push('/categories'); }} accessibilityRole="button">
              <Text style={[styles.link, { color: c.accent }]}>See all</Text></Pressable>}>Your categories</SectionTitle>
            {mine.length ? <Text style={[styles.note, { color: c.muted }]}>Where the cards in your wallet earn more than on everything else.</Text> : null}
            {!mine.length ? (
              <View style={[styles.panel, { backgroundColor: c.surface, marginBottom: 20 }]}>
                <Text style={[styles.hint, { color: c.ink, marginTop: 0 }]}>Your cards earn {fmtRate(everyday)}% everywhere, so no category beats the rest.</Text>
                <Text style={[styles.hint, { color: c.muted }]}>Add a card with bonus categories to see where it pays more, or tap See all to look up any store.</Text>
              </View>
            ) : null}
            {(() => {
              const placed = new Set<string>();
              return CAT_GROUPS.map(([group, ids], i) => {
                const list = i === CAT_GROUPS.length - 1 ? listed.filter(x => !placed.has(x.id)) : listed.filter(x => ids.includes(x.id));
                list.forEach(x => placed.add(x.id));
                if (!list.length) return null;
                return (
                  <View key={group} style={{ marginBottom: 20 }}>
                    <Text style={[styles.group, { color: c.muted }]}>{group.toUpperCase()}</Text>
                    {!SHOW.catList ? <View style={styles.tiles}>{list.map(x => <Tile key={x.id} width={third} icon={x.id} label={x.label} onPress={() => openAnswer(x.id)} />)}</View> : <List grouped>
                      {list.map((x, j) => {
                        const best = rank(ctx, x)[0];
                        return <Row key={x.id} first={j === 0} icon={x.id} title={x.label} onPress={() => { tap(); openAnswer(x.id); }}
                          right={<View style={styles.best}>
                            {best ? <View style={{ alignItems: 'flex-end' }}>
                              <Text style={[styles.bestRate, { color: c.accent }]}>{fmtRate(best.rate)}%</Text>
                              <Text style={[styles.bestCard, { color: c.muted }]} numberOfLines={1}>{dn(ctx, best.w)}</Text>
                            </View> : null}
                            <Icon name="chevR" color={c.muted} size={18} />
                          </View>} />;
                      })}
                    </List>}
                  </View>
                );
              });
            })()}
          </>
        )}
        <Text style={[styles.foot, { color: c.muted }]}>
          {Object.keys(ctx.catalog.products).length} cards and {stores.length} stores in the catalog.{'\n'}Your cards stay on this phone.
        </Text>
      </View>
      )}
    </Animated.ScrollView>
    <TopFade y={y} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: GUTTER, paddingBottom: 18, overflow: 'hidden' },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44, marginBottom: 8, zIndex: 2 },
  peek: { position: 'absolute', right: -34, transform: [{ rotate: '-6deg' }] },
  greet: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, maxWidth: '72%' },
  tag: { fontFamily: fonts.body, fontSize: 15, marginTop: 2, maxWidth: '68%' },
  meta: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1, marginTop: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, minHeight: 52 },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 17, paddingVertical: 12 },
  hint: { fontFamily: fonts.body, fontSize: 14, marginTop: 12, marginHorizontal: 2 },
  note: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, marginTop: -4, marginBottom: 14, marginHorizontal: 2 },
  panel: { borderRadius: 22, padding: 12 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, marginBottom: 4, rowGap: 14 },
  shortcut: { alignItems: 'center', gap: 6 },
  round: { width: 60, height: 60, borderRadius: 30, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  roundLabel: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17, textAlign: 'center', paddingHorizontal: 2 },
  best: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '50%' },
  bestRate: { fontFamily: fonts.bold, fontSize: 16 },
  bestCard: { fontFamily: fonts.body, fontSize: 12.5, marginTop: 1 },
  link: { fontFamily: fonts.semibold, fontSize: 15 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, minHeight: 44 },
  chipText: { fontFamily: fonts.semibold, fontSize: 14 },
  group: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, marginBottom: 10, marginHorizontal: 2 },
  emptyBox: { flex: 1, justifyContent: 'center', gap: 10, paddingBottom: 96 }, // no cards: centred in the space below the header, clear of the tab bar
  emptyBtn: { alignSelf: 'center', minWidth: 180 },
  emptyH: { fontFamily: fonts.display, fontSize: 22, textAlign: 'center' },
  emptyP: { fontFamily: fonts.body, fontSize: 15, textAlign: 'center', marginBottom: 8 },
  foot: { fontFamily: fonts.body, fontSize: 12, textAlign: 'center', marginTop: 16, lineHeight: 18 },
});
