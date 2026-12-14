/* Profile (sheet from the avatar), grouped like most apps' settings: an account card (name, member since, stats),
   Share Lucro on its own, then grouped lists (App: privacy, notifications, display; then Support) under small labels, and Appearance
   last as three preview tiles. The version and legal links sit under it as footer text. */
import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as StoreReview from 'expo-store-review';
import { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { isoToDate, shortDate } from '@/core/dates';
import { activeWallet, productOf } from '@/core/engine';
import { notifyOn } from '@/core/reminders';
import type { Profile as P } from '@/core/types';
import { useApp, useCtx } from '@/store/app';
import { Avatar } from '@/ui/header-buttons';
import { Icon } from '@/ui/icon';
import { SITE_URL, openSite } from '@/ui/links';
import { Footnote, GroupLabel, List, Row, SheetBar, tap } from '@/ui/parts';
import { GUTTER, fonts, useColors } from '@/ui/theme';
import { toast } from '@/ui/toast';

/* rate: turn on once Lucro is in the App Store and Google Play (and add ios.appStoreUrl to app.json) */
/* stats: the cards / favorites / annual fees numbers on the account card */
const SHOW = { rate: false, stats: false };
const STALE_DAYS = 30;

export default function Profile() {
  const c = useColors(), ctx = useCtx(), update = useApp(s => s.update);
  const pr = ctx.state.profile, nm = (pr.name || '').trim();
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState(nm);
  const since = pr.since ? isoToDate(pr.since).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '';
  const d = ctx.catalog.updated ? shortDate(isoToDate(ctx.catalog.updated)) : '';
  const cards = activeWallet(ctx);
  const fees = cards.reduce((a, w) => a + (+(productOf(ctx, w.product)?.fee || 0) || 0), 0);
  const backedUp = ctx.state.backedUp ? isoToDate(ctx.state.backedUp) : null;
  const stale = cards.length > 0 && (!backedUp || (ctx.clock.NOW.getTime() - backedUp.getTime()) / 864e5 > STALE_DAYS);
  const notify = pr.reminders ? (notifyOn(ctx, 'bonus') || notifyOn(ctx, 'picks') ? 'On' : 'Off') : pr.reminders === false ? 'Off in Settings' : 'Off';

  const saveName = () => {
    const old = pr.name, v = draft.trim().slice(0, 30);
    update(s => { s.profile.name = v; if (s.people[0]) s.people[0].name = v || 'Me'; });
    setEditing(false);
    toast(v ? `Hi, ${v.split(/\s+/)[0]}` : 'Name removed', () => update(s => { s.profile.name = old; if (s.people[0]) s.people[0].name = old || 'Me'; }));
  };
  const startEdit = () => { tap(); setDraft(nm); setEditing(true); };
  const setTheme = (t: P['theme']) => { tap(); update(s => { s.profile.theme = t; }); };
  const go = (to: Parameters<typeof router.push>[0]) => { tap(); router.push(to); };
  const rate = () => {
    tap();
    const url = StoreReview.storeUrl();
    if (url) Linking.openURL(Platform.OS === 'ios' ? `${url}?action=write-review` : url).catch(() => {});
    else StoreReview.requestReview().catch(() => {});
  };
  const share = () => { tap(); Share.share({ message: `Lucro tells you which credit card to use for every purchase. ${SITE_URL}` }).catch(() => {}); };
  const chev = (value?: string, dot?: boolean) => (
    <View style={styles.right}>
      {dot ? <View style={[styles.dot, { backgroundColor: c.warn }]} /> : null}
      {value ? <Text style={[styles.value, { color: c.muted }]}>{value}</Text> : null}
      <Icon name="chevR" color={c.muted} size={18} />
    </View>
  );

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets stickyHeaderIndices={[0]}>
      <SheetBar onClose={() => router.back()} title="Profile" />

      {/* Account card: who you are, then your wallet in three numbers */}
      <View style={[styles.account, { backgroundColor: c.surface }]}>
        {editing ? (
          <View style={styles.id}>
            <Avatar size={52} bg={c.surface2} />
            <TextInput value={draft} onChangeText={setDraft} placeholder="First name" placeholderTextColor={c.muted} autoFocus maxLength={30}
              autoComplete="given-name" textContentType="givenName" autoCapitalize="words" onSubmitEditing={saveName} returnKeyType="done"
              style={[styles.field, { color: c.ink, backgroundColor: c.bg, borderColor: c.line }]} />
            <Pressable onPress={saveName} accessibilityLabel="Save name" style={[styles.iconBtn, { backgroundColor: c.primary }]}><Icon name="check" color={c.onPrimary} size={18} /></Pressable>
            <Pressable onPress={() => setEditing(false)} accessibilityLabel="Cancel" style={styles.iconBtn}><Icon name="x" color={c.ink} size={18} /></Pressable>
          </View>
        ) : (
          <View style={styles.id}>
            <Avatar size={52} bg={c.surface2} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.name, { color: c.ink }]} numberOfLines={1}>{nm || 'Add your name'}</Text>
              <Text style={[styles.sub, { color: c.muted }]} numberOfLines={1}>{nm ? (since ? `Member since ${since}` : 'Tap to change your name') : 'Lucro will greet you by name'}</Text>
            </View>
            {/* Only the pencil edits; tapping the name does nothing */}
            <Pressable onPress={startEdit} hitSlop={10} accessibilityRole="button" accessibilityLabel={nm ? 'Edit name' : 'Add your name'}
              style={[styles.pencil, { backgroundColor: c.surface2 }]}><Icon name={nm ? 'edit' : 'plus'} color={c.muted} size={16} /></Pressable>
          </View>
        )}
        {SHOW.stats ? <View style={[styles.stats, { borderTopColor: c.line }]}>
          {([[String(cards.length), 'CARDS'], [String(ctx.state.favs.length), 'FAVORITES'], [`$${fees.toLocaleString('en-US')}`, 'ANNUAL FEES']] as const).map(([n, l], i) => (
            <View key={l} style={[styles.stat, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.line }]} accessible accessibilityLabel={`${n} ${l.toLowerCase()}`}>
              <Text style={[styles.statN, { color: c.ink }]}>{n}</Text><Text style={[styles.statL, { color: c.muted }]}>{l}</Text>
            </View>
          ))}
        </View> : null}
      </View>

      <Pressable onPress={share} accessibilityRole="button" style={[styles.share, { backgroundColor: c.surface }]}>
        <Icon name="share" color={c.accent} size={22} /><Text style={[styles.shareText, { color: c.accent }]}>Share Lucro</Text>
      </Pressable>

      <GroupLabel>App</GroupLabel>
      <List grouped>
        <Row first icon="lock" title="Data & Privacy" onPress={() => go('/profile/privacy')} right={chev(undefined, stale)}
          sub={backedUp ? `Last backup ${shortDate(backedUp)}` : 'No backup yet'} />
        <Row icon="bell" title="Notifications" onPress={() => go('/profile/notification-settings')} right={chev(notify)} />
        <Row icon="tag" title="Show reward rates on cards"
          right={<Switch value={pr.showPills !== false} onValueChange={v => { tap(); update(s => { s.profile.showPills = v; }); }}
            trackColor={{ true: '#16a34a' }} accessibilityLabel="Show reward rates on cards" />} />
      </List>
      <Footnote>The % pills on each card in your wallet. Answers always show rates.</Footnote>

      <GroupLabel>Support</GroupLabel>
      <List grouped>
        <Row first icon="help" title="Help & FAQ" onPress={() => { tap(); openSite('support'); }} />
        <Row icon="mail" title="Send feedback" sub="Ideas, problems, anything" onPress={() => go({ pathname: '/report', params: { general: '1' } })} />
        <Row icon="plus" title="Request a card" sub="Missing a card? We’ll add it" onPress={() => go({ pathname: '/report', params: { card: '' } })} />
        {SHOW.rate ? <Row icon="star" title="Rate Lucro" onPress={rate} /> : null}
      </List>

      <GroupLabel>Appearance</GroupLabel>
      <View style={[styles.themes, { backgroundColor: c.surface }]} accessibilityRole="radiogroup">
        {(['light', 'dark', 'system'] as const).map(t => <ThemeTile key={t} t={t} on={pr.theme === t} onPress={() => setTheme(t)} />)}
      </View>

      <View style={styles.foot}>
        <Text style={[styles.footText, { color: c.muted }]}>Lucro {Constants.expoConfig?.version || ''}</Text>
        <Text style={[styles.footText, { color: c.muted }]}>
          {Object.keys(ctx.catalog.products).length} cards and {(ctx.catalog.stores || []).length.toLocaleString('en-US')} stores{d ? `, updated ${d}` : ''}
        </Text>
        <View style={styles.legal}>
          <Pressable onPress={() => openSite('terms')} accessibilityRole="link" style={styles.link}><Text style={[styles.linkText, { color: c.muted }]}>Terms of Use</Text></Pressable>
          <Text style={[styles.footText, { color: c.muted }]}>·</Text>
          <Pressable onPress={() => openSite('privacy')} accessibilityRole="link" style={styles.link}><Text style={[styles.linkText, { color: c.muted }]}>Privacy Policy</Text></Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

/* A tiny preview of the app in that look: a card with two lines and a lime dot. System is split corner to corner. */
const LOOK = { light: { bg: '#f3f6f2', card: '#ffffff', line: '#c9d3c8' }, dark: { bg: '#0b1412', card: '#1b2723', line: '#3a4a44' } };
const SPLIT = '#8a958f'; // System's lines: readable on both halves
function ThemeTile({ t, on, onPress }: { t: P['theme']; on: boolean; onPress: () => void }) {
  const c = useColors(), [box, setBox] = useState({ w: 0, h: 0 });
  const base = t === 'dark' ? LOOK.dark : LOOK.light, label = t[0].toUpperCase() + t.slice(1);
  /* System: a dark square turned 45° and centred on the bottom-right corner, sized so its edge crosses the middle */
  const r = box.w / 2 + box.h / 2, side = r * Math.SQRT2;
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} style={styles.themeTile}>
      <View onLayout={e => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        style={[styles.preview, { backgroundColor: base.bg, borderColor: on ? c.accent : c.line, borderWidth: on ? 2 : StyleSheet.hairlineWidth }]}>
        {t === 'system' && box.w ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <View style={{ position: 'absolute', width: side, height: side, left: box.w - side / 2, top: box.h - side / 2, backgroundColor: LOOK.dark.bg, transform: [{ rotate: '45deg' }] }} />
          </View>
        ) : null}
        <View style={[styles.mini, { backgroundColor: t === 'system' ? 'transparent' : base.card, borderColor: t === 'system' ? SPLIT : 'transparent' }]}>
          <View style={[styles.miniLine, { width: '55%', backgroundColor: t === 'system' ? SPLIT : base.line }]} />
          <View style={[styles.miniLine, { width: '35%', backgroundColor: t === 'system' ? SPLIT : base.line }]} />
          <View style={styles.miniDot} />
        </View>
      </View>
      <Text style={[styles.themeLabel, { color: on ? c.accent : c.muted }, on && { fontFamily: fonts.semibold }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER, paddingBottom: 40 },
  account: { borderRadius: 22, marginTop: 8, overflow: 'hidden' },
  id: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 84 },
  name: { fontFamily: fonts.display, fontSize: 21 },
  sub: { fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
  pencil: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  field: { flex: 1, fontFamily: fonts.semibold, fontSize: 17, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', paddingVertical: 14, marginHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
  stat: { flex: 1, alignItems: 'center' },
  statN: { fontFamily: fonts.display, fontSize: 22 },
  statL: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.8, marginTop: 4 },
  share: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, paddingHorizontal: 18, minHeight: 58, marginTop: 14 },
  shareText: { fontFamily: fonts.medium, fontSize: 16.5 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  value: { fontFamily: fonts.body, fontSize: 15 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  themes: { flexDirection: 'row', gap: 10, borderRadius: 22, padding: 14 },
  themeTile: { flex: 1, alignItems: 'center', gap: 8 },
  preview: { alignSelf: 'stretch', height: 64, borderRadius: 14, overflow: 'hidden' },
  mini: { position: 'absolute', top: 8, left: 8, right: 8, bottom: 8, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, padding: 7, gap: 4 }, // a later layer, so it sits above System's dark half
  miniLine: { height: 3, borderRadius: 2 },
  miniDot: { position: 'absolute', right: 7, bottom: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: '#a3e635' },
  themeLabel: { fontFamily: fonts.medium, fontSize: 14 },
  foot: { alignItems: 'center', marginTop: 28, gap: 2 },
  footText: { fontFamily: fonts.body, fontSize: 13, textAlign: 'center' },
  legal: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  linkText: { fontFamily: fonts.medium, fontSize: 13, textDecorationLine: 'underline' },
});
