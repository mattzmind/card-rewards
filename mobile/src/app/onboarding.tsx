/* First run: intro → your name → your cards → a cheat sheet from their own wallet → animated hand-off to Earn. */
import * as Haptics from 'expo-haptics';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, {
  FadeIn, FadeInRight, FadeOutLeft, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cardMatches, groupCards, nameInBank } from '@/core/card-search';
import { POPULAR_CATS } from '@/core/cats';
import { iso, makeClock } from '@/core/dates';
import { brandOf, dn, fmtRate, productOf, rank } from '@/core/engine';
import type { Product } from '@/core/types';
import { earnCats } from '@/core/wallet';
import { newCard, useApp, useCtx } from '@/store/app';
import { importBackup } from '@/store/backup';
import { enableReminders, usePermission, useRemindersOn } from '@/store/reminders';
import { BankTiles, banksBySize } from '@/ui/bank-tiles';
import { CardArt } from '@/ui/card-art';
import { Icon } from '@/ui/icon';
import { Button, List, Row, tap } from '@/ui/parts';
import { GUTTER, fonts, useColors } from '@/ui/theme';
import { GrowFill } from '@/ui/welcome';

const INK = '#0B1412', LIME = '#A3E635';
const pop = (id: string) => { const i = POPULAR_CATS.indexOf(id); return i < 0 ? 99 : i; }; // cheat sheet: popular categories first

export default function Onboarding() {
  const [step, setStep] = useState(1);
  return (
    <Animated.View key={step} entering={FadeInRight.duration(220)} exiting={FadeOutLeft.duration(120)} style={{ flex: 1 }}>
      {step === 1 ? <Welcome next={() => setStep(2)} />
        : step === 2 ? <NameStep back={() => setStep(1)} next={() => setStep(3)} />
        : <CardsAndDone back={() => setStep(2)} />}
    </Animated.View>
  );
}

/* Intro: three swipeable screens, header text at the top and a picture under it, a progress bar, Skip, then Get started */
const SLIDES = [
  { key: 'answer', title: 'The right card at every checkout.', body: 'Lucro knows the rewards on 100+ cards and picks the one that pays you most.' },
  { key: 'remind', title: 'Never miss a quarterly bonus.', body: 'A heads-up when it’s time to pick your categories or activate a 5% bonus.' },
  { key: 'private', title: 'Private by design.', body: 'Your cards stay on this phone. No bank logins, no card numbers, ever.' },
];
const FLOW = SLIDES.length + 3; // intro screens + name + cards + all set: one progress bar across the whole first run

function Welcome({ next }: { next: () => void }) {
  const insets = useSafeAreaInsets(), win = useWindowDimensions();
  const [width, setWidth] = useState(win.width || 390); // the pager's own width (measured), so each slide is exactly one page
  const ref = useRef<ScrollView>(null), [i, setI] = useState(0), last = i === SLIDES.length - 1;
  const restore = async () => {
    try { await importBackup(); } catch (e) { Alert.alert('Could not restore', e instanceof Error ? e.message : String(e)); }
  };
  const go = (n: number) => { ref.current?.scrollTo({ x: n * width, animated: true }); setI(n); };
  return (
    <View style={{ flex: 1, backgroundColor: INK }}>
      <View style={[styles.introTop, { paddingTop: insets.top + 10 }]}>
        <Text style={styles.word}>lucro</Text>
        {!last ? <Pressable onPress={() => { tap(); next(); }} hitSlop={10} style={styles.skip} accessibilityRole="button"><Text style={styles.skipText}>Skip</Text></Pressable> : null}
      </View>
      <View style={{ paddingHorizontal: GUTTER }}><Progress at={i + 1} dark /></View>
      <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ flex: 1 }}
        onLayout={e => { const w = Math.round(e.nativeEvent.layout.width); if (w && w !== width) setWidth(w); }}
        onMomentumScrollEnd={e => setI(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {SLIDES.map((s, n) => (
          /* The text always gets its full height; the picture shrinks into what's left (short screens, iPad's iPhone mode), and the slide scrolls rather than clip */
          <ScrollView key={s.key} style={{ width, flexShrink: 0 }} contentContainerStyle={styles.slide} showsVerticalScrollIndicator={false}>
            <Text style={styles.welcomeH} accessibilityRole="header">{s.title}</Text>
            <Text style={styles.welcomeP}>{s.body}</Text>
            <View style={styles.visual} pointerEvents="none"><Fit><SlideArt k={s.key} active={n === i} /></Fit></View>
          </ScrollView>
        ))}
      </ScrollView>
      <View style={{ paddingHorizontal: GUTTER, paddingBottom: insets.bottom + 8 }}>
        <Button kind="lime" title={last ? 'Get started' : 'Next'} onPress={() => (last ? next() : go(i + 1))} />
        <Pressable onPress={restore} style={styles.restore}>
          <Text style={styles.restoreText}>Have a backup? <Text style={{ color: '#fff', textDecorationLine: 'underline' }}>Restore it</Text></Text>
        </Pressable>
      </View>
    </View>
  );
}

/* Thin bar showing how far through the first run you are (at = 1…FLOW) */
function Progress({ at, dark }: { at: number; dark?: boolean }) {
  const c = useColors(), w = useSharedValue(at / FLOW);
  useEffect(() => { w.value = withTiming(at / FLOW, { duration: 300 }); }, [at, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={[styles.progress, { backgroundColor: dark ? 'rgba(255,255,255,0.14)' : c.line }]} accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: FLOW, now: at }} accessibilityLabel={`Step ${at} of ${FLOW}`}>
      <Animated.View style={[styles.progressFill, { backgroundColor: dark ? LIME : c.ink }, fill]} />
    </View>
  );
}

/* Demo for the first screen: three cards re-rank as the search moves Target → Groceries → Coffee, on a loop while the screen is showing.
   Sample rates for the picture only (the real answers come from the engine once you add cards). */
const DEMO_CARDS = [
  { id: 'chase_freedom_flex', name: 'Chase Freedom Flex' },
  { id: 'amex_blue_cash_preferred', name: 'Amex Blue Cash Preferred' },
  { id: 'usbank_cash_plus', name: 'U.S. Bank Cash+' },
];
const DEMO = [
  { q: 'Target', rates: [['5%', 'Department stores'], ['1%', 'Everything else'], ['1%', 'Everything else']] },
  { q: 'Groceries', rates: [['1%', 'Everything else'], ['6%', 'U.S. supermarkets'], ['2%', 'Grocery stores']] },
  { q: 'Coffee', rates: [['3%', 'Dining'], ['1%', 'Everything else'], ['5%', 'Your 5% pick']] },
] as const;
const ROW_H = 76, ROW_GAP = 8;

/* Loop: type the search a letter at a time → cards sort and the best one lights up → hold → delete the word while the cards
   drop back to their starting order with no answer → type the next search. Starts on the answer for Target. */
type Phase = 'typing' | 'shown' | 'deleting';
const TYPE_MS = 95, DELETE_MS = 45, HOLD_MS = 2000, PAUSE_MS = 350;

function DemoArt({ active }: { active: boolean }) {
  const [st, setSt] = useState<{ n: number; len: number; phase: Phase }>({ n: 0, len: DEMO[0].q.length, phase: 'shown' });
  useEffect(() => {
    if (!active) return;
    const word = DEMO[st.n].q;
    const step = (ms: number, to: Partial<typeof st>) => setTimeout(() => setSt(v => ({ ...v, ...to })), ms);
    const t = st.phase === 'typing'
      ? (st.len < word.length ? step(TYPE_MS, { len: st.len + 1 }) : step(PAUSE_MS, { phase: 'shown' }))
      : st.phase === 'shown' ? step(HOLD_MS, { phase: 'deleting' })
      : st.len > 0 ? step(DELETE_MS, { len: st.len - 1 })
      : step(PAUSE_MS, { n: (st.n + 1) % DEMO.length, phase: 'typing' });
    return () => clearTimeout(t);
  }, [active, st]);
  const d = DEMO[st.n], ranked = st.phase === 'shown';
  const order = ranked ? DEMO_CARDS.map((_, k) => k).sort((x, y) => parseFloat(d.rates[y][0]) - parseFloat(d.rates[x][0])) : DEMO_CARDS.map((_, k) => k);
  return (
    <View style={styles.mock}>
      <View style={styles.mockSearch} accessibilityLabel={`Search: ${d.q}`}>
        <Icon name="search" color="rgba(255,255,255,0.6)" size={18} />
        <Text style={styles.mockSearchT}>{d.q.slice(0, st.len)}</Text>
        {!ranked ? <View style={styles.caret} /> : null}
      </View>
      <View style={{ height: DEMO_CARDS.length * ROW_H + (DEMO_CARDS.length - 1) * ROW_GAP }}>
        {DEMO_CARDS.map((card, k) => {
          const pos = order.indexOf(k);
          return <DemoRow key={card.id} card={card} rate={d.rates[k][0]} why={d.rates[k][1]} pos={pos} best={ranked && pos === 0} ranked={ranked} />;
        })}
      </View>
    </View>
  );
}

function DemoRow({ card, rate, why, pos, best, ranked }: { card: { id: string; name: string }; rate: string; why: string; pos: number; best: boolean; ranked: boolean }) {
  const still = useReducedMotion();
  const y = useSharedValue(pos * (ROW_H + ROW_GAP)), glow = useSharedValue(best ? 1 : 0), shown = useSharedValue(ranked ? 1 : 0);
  useEffect(() => {
    const to = pos * (ROW_H + ROW_GAP);
    y.value = still ? to : withTiming(to, { duration: 420 });
    glow.value = withTiming(best ? 1 : 0, { duration: still ? 0 : 300 });
    shown.value = withTiming(ranked ? 1 : 0, { duration: still ? 0 : 250 });
  }, [pos, best, ranked, still, y, glow, shown]);
  const box = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
    borderColor: interpolateColor(glow.value, [0, 1], ['rgba(255,255,255,0)', LIME]),
    backgroundColor: interpolateColor(glow.value, [0, 1], ['rgba(255,255,255,0.05)', 'rgba(163,230,53,0.12)']),
  }));
  const info = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Animated.View style={[styles.demoRow, box]}>
      <CardArt product={card.id} width={52} plain />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.mockT} numberOfLines={1}>{card.name}</Text>
        <Animated.Text style={[styles.mockS, info]} numberOfLines={1}>{why}</Animated.Text>
      </View>
      <Animated.View style={[{ alignItems: 'flex-end' }, info]}>
        {best ? <Animated.View entering={FadeIn.duration(200)} style={styles.bestTag}><Text style={styles.bestT}>BEST</Text></Animated.View> : null}
        <Text style={[styles.mockRate, !best && { color: 'rgba(255,255,255,0.55)', fontSize: 18 }]}>{rate}</Text>
      </Animated.View>
    </Animated.View>
  );
}

/* Scales its child down (never up) to fit the box's height */
function Fit({ children }: { children: ReactNode }) {
  const [box, setBox] = useState(0), [kid, setKid] = useState(0);
  const scale = box && kid ? Math.min(1, box / kid) : 1;
  return (
    <View style={{ flex: 1, justifyContent: 'center' }} onLayout={e => setBox(e.nativeEvent.layout.height)}>
      <View style={{ transform: [{ scale }] }} onLayout={e => setKid(e.nativeEvent.layout.height)}>{children}</View>
    </View>
  );
}

/* Each slide's picture, drawn with the app's own pieces */
function SlideArt({ k, active }: { k: string; active: boolean }) {
  if (k === 'answer') return <DemoArt active={active} />;
  if (k === 'remind') return (
    <View style={[styles.mock, { gap: 10 }]}>
      {[['Choose your quarterly categories', 'US Bank Cash+ earns 1% until you pick. Tap to set them.', 'now'],
        ['Activate your quarterly bonus', 'Chase Freedom Flex: 5% at grocery stores is open.', '9:41']].map(([t, b, when], n) => (
        <View key={t} style={[styles.banner, n === 1 && { opacity: 0.7, transform: [{ scale: 0.96 }] }]}>
          <View style={styles.bannerIc}><Text style={styles.bannerL}>l</Text></View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={styles.bannerApp}>LUCRO</Text><Text style={styles.bannerApp}>{when}</Text></View>
            <Text style={styles.bannerT}>{t}</Text>
            <Text style={styles.bannerB}>{b}</Text>
          </View>
        </View>
      ))}
    </View>
  );
  return (
    <View style={[styles.mock, { alignItems: 'center', gap: 18 }]}>
      <View style={styles.lockIc}><Icon name="lock" color={INK} size={44} strokeWidth={2} /></View>
      <View style={styles.pills}>
        {['No bank logins', 'No card numbers', 'No account', 'Stays on your phone'].map(t => (
          <View key={t} style={styles.pill}><Icon name="check" color={LIME} size={14} strokeWidth={2.6} /><Text style={styles.pillT}>{t}</Text></View>
        ))}
      </View>
    </View>
  );
}

function Top({ back, step }: { back: () => void; step: number }) {
  const c = useColors();
  return (
    <View style={styles.top}>
      <Pressable onPress={() => { tap(); back(); }} accessibilityLabel="Back" style={[styles.round, { backgroundColor: c.surface, borderColor: c.line }]}>
        <Icon name="chevL" color={c.ink} size={20} />
      </Pressable>
      <View style={{ flex: 1, marginHorizontal: 16 }}><Progress at={SLIDES.length + step - 1} /></View>
      <View style={{ width: 44 }} />
    </View>
  );
}

function NameStep({ back, next }: { back: () => void; next: () => void }) {
  const c = useColors(), insets = useSafeAreaInsets(), update = useApp(s => s.update);
  const [name, setName] = useState(useApp.getState().state.profile.name || '');
  const save = () => {
    const v = name.trim().slice(0, 30); if (!v) return;
    update(s => { s.profile.name = v; if (s.people[0]) s.people[0].name = v; });
    next();
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flex: 1, paddingTop: insets.top + 12, paddingHorizontal: GUTTER }}>
        <Top back={back} step={2} />
        <Text style={[styles.h1, { color: c.ink }]}>What is your name?</Text>
        <Text style={[styles.p, { color: c.muted }]}>Just your first name, so Lucro feels like yours.</Text>
        <TextInput value={name} onChangeText={setName} placeholder="First name" placeholderTextColor={c.muted} autoFocus maxLength={30}
          autoComplete="given-name" textContentType="givenName" autoCapitalize="words" returnKeyType="next" onSubmitEditing={save}
          style={[styles.nameField, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]} />
      </View>
      <View style={[styles.barRow, { paddingBottom: insets.bottom + 8 }]}>
        <View style={{ minWidth: 84 }}><Button kind="ghost" title="Skip" onPress={next} /></View>
        <View style={{ flex: 1 }}><Button title="Continue" onPress={save} disabled={!name.trim()} /></View>
      </View>
    </KeyboardAvoidingView>
  );
}

function CardsAndDone({ back }: { back: () => void }) {
  const c = useColors(), insets = useSafeAreaInsets(), win = useWindowDimensions(), ctx = useCtx(), update = useApp(s => s.update);
  const [sel, setSel] = useState<string[]>([]), [q, setQ] = useState(''), [done, setDone] = useState(false);
  const name = (ctx.state.profile.name || '').trim().split(/\s+/)[0];
  const toggle = (id: string) => { tap(); setSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id])); };

  /* Bank first, then its cards. Picks live in `sel`, so they stay put while you switch banks or search. */
  const [bank, setBank] = useState(() => banksBySize(ctx)[0]);
  const groups = useMemo(() => groupCards(Object.entries(ctx.catalog.products).filter(([, p]) => p.brand === bank)), [ctx, bank]);
  const found = useMemo(() => (q.trim() ? Object.entries(ctx.catalog.products).filter(([id, p]) => cardMatches(ctx, id, p, q)).slice(0, 30) : []), [q, ctx]);

  /* Cheat sheet from the cards they picked, before anything is saved: every category one of them earns extra in,
     popular ones first, then by rate; up to 6. Plus a reminders card when a card has quarterly bonuses or picks. */
  const previewCtx = useMemo(() => ({ ...ctx, state: { ...ctx.state, wallet: sel.map(newCard) }, clock: makeClock() }), [ctx, sel]);
  const picks = earnCats(previewCtx).filter(cat => !cat.parent).map(cat => ({ cat, b: rank(previewCtx, cat)[0] })).filter(x => x.b) // no sub-categories (Costco gas under Gas)
    .sort((a, z) => pop(a.cat.id) - pop(z.cat.id) || z.b.rate - a.b.rate).slice(0, 6);
  const quarterly = sel.map(id => productOf(ctx, id)).find(p => p && (p.rotating || (p.choice || []).some(s => s.period === 'quarter')));
  /* Same setting as Profile → Notifications: read from the store, never a copy */
  const remindOn = useRemindersOn(), perm = usePermission(s => s.perm);
  const remind: 'off' | 'on' | 'blocked' = remindOn ? 'on' : perm === 'blocked' ? 'blocked' : 'off';
  const turnOn = async () => { tap(); await enableReminders(); };

  /* "Start earning": a lime circle grows out of the button to fill the screen, then onboarding ends and the
     hand-off overlay (ui/welcome) pops a check and opens onto Earn */
  const goAt = useRef({ x: win.width / 2, y: win.height - insets.bottom - 34 }), [grow, setGrow] = useState<{ x: number; y: number } | null>(null);
  const finish = () => {
    if (grow) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setGrow(goAt.current);
  };
  const commit = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    update(s => { s.wallet.push(...sel.map(newCard)); s.onboarded = true; s.welcome = true; s.profile.since = s.profile.since || iso(new Date()); });
  }, [update, sel]);

  if (done) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: GUTTER, paddingBottom: 24 }}>
          <Top back={() => setDone(false)} step={4} />
          <View style={[styles.doneIc, { backgroundColor: c.hl }]}><Icon name="check" color={c.hlInk} size={32} strokeWidth={2.4} /></View>
          <Text style={[styles.h1, { color: c.ink }]}>{name ? `You're all set, ${name}.` : "You're all set."}</Text>
          {picks.length ? (
            <>
              <Text style={[styles.p, { color: c.muted }]}>Your cheat sheet: the card to use for each.</Text>
              <List>{picks.map(({ cat, b }, i) => (
                <Row key={cat.id} first={i === 0} icon={cat.id} title={cat.label}
                  sub={dn(previewCtx, b.w) + (b.flags.includes('activate') ? ' · after you activate' : b.flags.includes('confirm') ? ' · once you pick' : '')}
                  right={<View style={styles.cheatRight}><CardArt product={b.w.product} width={44} plain /><Text style={[styles.rate, { color: c.rate }]}>{fmtRate(b.rate)}%</Text></View>} />
              ))}</List>
              <Text style={[styles.p, { color: c.muted, fontSize: 14 }]}>Anywhere else, search the store on Earn and Lucro picks the card.</Text>
            </>
          ) : sel.length ? <Text style={[styles.p, { color: c.muted }]}>Your cards earn the same everywhere. Search any store on Earn to see what each one pays.</Text>
            : <Text style={[styles.p, { color: c.muted }]}>Add your cards any time from the Wallet tab, and Lucro will pick the best one for every purchase.</Text>}
          {quarterly ? (
            <View style={[styles.remindCard, { backgroundColor: c.surface, borderColor: c.line }]}>
              <View style={[styles.remindIc, { backgroundColor: c.hl }]}><Icon name="bell" color={c.hlInk} size={22} /></View>
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={[styles.remindH, { color: c.ink }]}>Never miss a 5% quarter</Text>
                <Text style={[styles.remindP, { color: c.muted }]}>
                  {quarterly.short} {quarterly.rotating ? 'needs activating' : 'needs its categories picked'} each quarter. Lucro can remind you before the deadline.
                </Text>
                {remind === 'on' ? <View style={styles.savedRow}><Icon name="check" color={c.rate} size={18} strokeWidth={2.4} /><Text style={[styles.remindP, { color: c.rate }]}>Reminders on</Text></View>
                  : remind === 'blocked' ? <Text style={[styles.remindP, { color: c.muted }]}>Notifications are off for Lucro. You can turn them on later in Profile.</Text>
                  : <View style={{ alignSelf: 'flex-start' }}><Button kind="lime" title="Turn on reminders" onPress={turnOn} /></View>}
              </View>
            </View>
          ) : null}
        </ScrollView>
        <View onLayout={e => { const l = e.nativeEvent.layout; goAt.current = { x: l.x + l.width / 2, y: l.y + l.height / 2 }; }} // the screen fills the window, so this is the button centre on screen
          style={{ marginHorizontal: GUTTER, marginBottom: insets.bottom + 8 }}>
          <Button title={sel.length ? 'Start earning' : 'Explore Lucro'} onPress={finish} />
        </View>
        {grow ? <GrowFill x={grow.x} y={grow.y} onFull={commit} /> : null}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: GUTTER, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Top back={back} step={3} />
        <Text style={[styles.h1, { color: c.ink }]}>{name ? `Hi ${name}, which cards do you carry?` : 'Which cards do you carry?'}</Text>
        <Text style={[styles.p, { color: c.muted }]}>Pick a bank, then tap your cards. Your picks stay as you switch banks.</Text>
        <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Icon name="search" color={c.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Or search all cards" placeholderTextColor={c.muted} autoCorrect={false}
            style={[styles.searchInput, { color: c.ink }]} clearButtonMode="while-editing" />
        </View>

        {q.trim() ? (
          found.length ? <View style={[styles.cards, { backgroundColor: c.surface }]}>{found.map((e, i) => cardRow(e, i, true))}</View>
            : <Text style={[styles.p, { color: c.muted }]}>No cards match “{q}”.</Text>
        ) : (
          <>
            <BankTiles ctx={ctx} bank={bank} onPick={setBank} picked={sel} />
            <Text style={[styles.listH, { color: c.muted }]}>{brandOf(ctx, bank).name.toUpperCase()} CARDS</Text>
            {groups.map(([g, list]) => (
              <View key={g}>
                {groups.length > 1 ? <Text style={[styles.groupT, { color: c.muted }]}>{g}</Text> : null}
                <View style={[styles.cards, { backgroundColor: c.surface }]}>{list.map((e, i) => cardRow(e, i, false))}</View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: insets.bottom + 8, backgroundColor: c.bg, borderTopColor: c.line }]}>
        {sel.length ? (
          <Text style={[styles.pickedT, { color: c.muted }]} numberOfLines={1}>
            {sel.map(id => { const p = productOf(ctx, id); return p ? `${brandOf(ctx, p.brand).short} ${p.name}` : id; }).join(', ')}
          </Text>
        ) : null}
        <View style={styles.barRow}>
          <View style={{ minWidth: 84 }}><Button kind="ghost" title="Later" onPress={() => { setSel([]); setDone(true); }} /></View>
          <View style={{ flex: 1 }}><Button title={sel.length ? `Add ${sel.length} card${sel.length > 1 ? 's' : ''}` : 'Tap the cards you carry'} onPress={() => setDone(true)} disabled={!sel.length} /></View>
        </View>
      </View>
    </View>
  );

  /* One card: art, name and a round check. `withBank` for search results, which mix banks. */
  function cardRow([id, p]: [string, Product], i: number, withBank: boolean) {
    const on = sel.includes(id), full = `${brandOf(ctx, p.brand).name} ${p.name}`;
    return (
      <Pressable key={id} onPress={() => toggle(id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={full}
        style={({ pressed }) => [styles.cRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }, pressed && { backgroundColor: c.surface2 }]}>
        <CardArt product={id} width={52} plain />
        <Text style={[styles.cName, { color: c.ink }]} numberOfLines={2}>{withBank ? `${brandOf(ctx, p.brand).short} ${p.name}` : nameInBank(ctx, p)}</Text>
        <View style={[styles.tick, on ? { backgroundColor: c.primary, borderColor: c.primary } : { borderColor: c.muted }]}>
          {on ? <Icon name="check" color={c.onPrimary} size={15} strokeWidth={2.6} /> : null}
        </View>
      </Pressable>
    );
  }
}

const styles = StyleSheet.create({
  word: { fontFamily: fonts.displayHeavy, fontSize: 26, color: '#fff', letterSpacing: -0.8 },
  introTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: GUTTER, minHeight: 44 },
  skip: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { fontFamily: fonts.semibold, fontSize: 16, color: 'rgba(255,255,255,0.72)' },
  slide: { flexGrow: 1, paddingHorizontal: GUTTER, paddingTop: 24, paddingBottom: 16 },
  visual: { flex: 1, minHeight: 140, maxHeight: 340, marginTop: 28 },
  welcomeH: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: -1, color: '#fff', maxWidth: 330 },
  welcomeP: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: 'rgba(255,255,255,0.7)', marginTop: 12, maxWidth: 340 },
  progress: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 8 },
  progressFill: { height: 4, borderRadius: 2 },
  demoRow: { position: 'absolute', left: 0, right: 0, height: ROW_H, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5 },
  caret: { width: 2, height: 20, borderRadius: 1, backgroundColor: LIME, marginLeft: -8 },
  bestTag: { backgroundColor: LIME, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginBottom: 2 },
  bestT: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.6, color: INK },
  mock: { gap: 8 },
  mockSearch: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, borderRadius: 14, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.08)', marginBottom: 6 },
  mockSearchT: { fontFamily: fonts.medium, fontSize: 16, color: '#fff' },
  mockT: { fontFamily: fonts.semibold, fontSize: 15, color: '#fff' },
  mockS: { fontFamily: fonts.body, fontSize: 13, color: 'rgba(255,255,255,0.6)', marginTop: 1 },
  mockRate: { fontFamily: fonts.display, fontSize: 26, color: LIME },
  banner: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)' },
  bannerIc: { width: 38, height: 38, borderRadius: 9, backgroundColor: LIME, alignItems: 'center', justifyContent: 'center' },
  bannerL: { fontFamily: fonts.displayHeavy, fontSize: 22, color: INK, marginTop: -3 },
  bannerApp: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 0.4, color: 'rgba(255,255,255,0.55)' },
  bannerT: { fontFamily: fonts.semibold, fontSize: 15, color: '#fff', marginTop: 2 },
  bannerB: { fontFamily: fonts.body, fontSize: 14, color: 'rgba(255,255,255,0.75)', marginTop: 1 },
  lockIc: { width: 96, height: 96, borderRadius: 30, backgroundColor: LIME, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, maxWidth: 330 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: 'rgba(255,255,255,0.08)' },
  pillT: { fontFamily: fonts.medium, fontSize: 14, color: '#fff' },
  restore: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  restoreText: { fontFamily: fonts.body, fontSize: 15, color: 'rgba(255,255,255,0.72)' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: 18 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  h1: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.6 },
  p: { fontFamily: fonts.body, fontSize: 16, marginTop: 8, marginBottom: 18 },
  nameField: { fontFamily: fonts.semibold, fontSize: 22, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 16 },
  barRow: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingHorizontal: GUTTER, paddingTop: 10 },
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  pickedT: { fontFamily: fonts.medium, fontSize: 13, paddingHorizontal: GUTTER, paddingTop: 10 },
  listH: { fontFamily: fonts.semibold, fontSize: 13, letterSpacing: 0.8, marginTop: 18, marginBottom: 8 },
  groupT: { fontFamily: fonts.medium, fontSize: 13, marginTop: 6, marginBottom: 6 },
  cards: { borderRadius: 16, overflow: 'hidden', marginBottom: 8 },
  cRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 10, paddingHorizontal: 14 },
  cName: { flex: 1, fontFamily: fonts.medium, fontSize: 16 },
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, minHeight: 50 },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 16, paddingVertical: 12 },
  doneIc: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 18 },
  rate: { fontFamily: fonts.display, fontSize: 22, minWidth: 52, textAlign: 'right' },
  cheatRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  remindCard: { flexDirection: 'row', gap: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginTop: 18 },
  remindIc: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  remindH: { fontFamily: fonts.bold, fontSize: 16 },
  remindP: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
});
