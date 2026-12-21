/* Bank picker used by onboarding and Add cards: the 8 banks with the most cards as tiles (the bank's logo, or initials in
   its colour), the rest behind "More banks and stores". A lime badge counts the cards already picked from each bank,
   so picks made under one bank stay visible after switching to another. */
import { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { brandOf, productOf } from '@/core/engine';
import type { Ctx } from '@/core/engine';

import { BANK_LOGOS } from './bank-logos';
import { Icon } from './icon';
import { tap } from './parts';
import { GUTTER, fonts, useColors } from './theme';

/* Banks that have cards, most cards first (ties A–Z) */
export function banksBySize(ctx: Ctx) {
  const n: Record<string, number> = {};
  Object.values(ctx.catalog.products).forEach(p => { n[p.brand] = (n[p.brand] || 0) + 1; });
  return Object.keys(n).sort((a, z) => n[z] - n[a] || brandOf(ctx, a).name.localeCompare(brandOf(ctx, z).name));
}

export function BankTiles({ ctx, bank, onPick, picked }: { ctx: Ctx; bank: string; onPick: (k: string) => void; picked: string[] }) {
  const c = useColors(), win = useWindowDimensions();
  const banks = useMemo(() => banksBySize(ctx), [ctx]);
  const tiles = banks.slice(0, 8), others = banks.slice(8).sort((a, z) => brandOf(ctx, a).name.localeCompare(brandOf(ctx, z).name));
  const [more, setMore] = useState(() => others.includes(bank));
  const count = (k: string) => picked.filter(id => productOf(ctx, id)?.brand === k).length;
  const tileW = Math.floor((win.width - GUTTER * 2 - 8 * 3) / 4);
  const pick = (k: string) => { tap(); onPick(k); };

  return (
    <View>
      <View style={styles.banks}>
        {tiles.map(k => {
          const b = brandOf(ctx, k), on = k === bank, n = count(k);
          return (
            <Pressable key={k} onPress={() => pick(k)} accessibilityRole="button" accessibilityState={{ selected: on }}
              accessibilityLabel={`${b.name}${n ? `, ${n} picked` : ''}`}
              style={({ pressed }) => [styles.bank, { width: tileW, backgroundColor: c.surface, borderColor: on ? c.ink : c.line, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
              {BANK_LOGOS[k] ? <Image source={BANK_LOGOS[k]} style={[styles.logo, { borderColor: c.line }]} accessibilityIgnoresInvertColors />
                : <View style={[styles.mono, { backgroundColor: b.colors[0] }]}><Text style={styles.monoT}>{b.mono || b.short.slice(0, 2).toUpperCase()}</Text></View>}
              <Text style={[styles.bankT, { color: c.ink }]} numberOfLines={2}>{b.short}</Text>
              {n ? <View style={[styles.badge, { backgroundColor: c.hl }]}><Text style={[styles.badgeT, { color: c.hlInk }]}>{n}</Text></View> : null}
            </Pressable>
          );
        })}
      </View>
      {others.length ? (
        <>
          <Pressable onPress={() => { tap(); setMore(m => !m); }} style={styles.moreRow} accessibilityRole="button" accessibilityState={{ expanded: more }}>
            <Text style={[styles.moreT, { color: c.accent }]}>{more ? 'Fewer banks' : `More banks and stores (${others.length})`}</Text>
            <View style={more ? { transform: [{ rotate: '180deg' }] } : undefined}><Icon name="chevD" color={c.accent} size={18} /></View>
          </Pressable>
          {more ? (
            <View style={styles.chips}>
              {others.map(k => {
                const b = brandOf(ctx, k), on = k === bank, n = count(k);
                return (
                  <Pressable key={k} onPress={() => pick(k)} accessibilityState={{ selected: on }} accessibilityLabel={`${b.name}${n ? `, ${n} picked` : ''}`}
                    style={[styles.chip, BANK_LOGOS[k] ? styles.chipLogo : null, on ? { backgroundColor: c.ink } : { backgroundColor: c.surface, borderColor: c.line, borderWidth: StyleSheet.hairlineWidth }]}>
                    {BANK_LOGOS[k] ? <Image source={BANK_LOGOS[k]} style={styles.chipImg} accessibilityIgnoresInvertColors /> : null}
                    <Text style={[styles.chipT, { color: on ? c.bg : c.ink }]}>{b.short}{n ? ` · ${n}` : ''}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  bank: { minHeight: 88, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 4 },
  logo: { width: 36, height: 36, borderRadius: 9, borderWidth: StyleSheet.hairlineWidth },
  mono: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  monoT: { fontFamily: fonts.display, fontSize: 13, color: '#fff' },
  bankT: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  badge: { position: 'absolute', top: 4, right: 4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontFamily: fonts.bold, fontSize: 12 },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, marginTop: 4 },
  moreT: { fontFamily: fonts.semibold, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  chip: { minHeight: 44, borderRadius: 999, paddingHorizontal: 14, justifyContent: 'center' },
  chipLogo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8 },
  chipImg: { width: 26, height: 26, borderRadius: 6 },
  chipT: { fontFamily: fonts.semibold, fontSize: 14 },
});
