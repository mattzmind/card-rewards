/* Small shared building blocks: section heading, list row, category tile, primary button,
   sheet top bar with a close (X) button, last-4 digits field. */
import * as Haptics from 'expo-haptics';
import { type ReactNode, createContext, useContext, useState } from 'react';
import { InputAccessoryView, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextStyle, type ViewStyle } from 'react-native';

import { Icon } from './icon';
import { GUTTER, fonts, useColors } from './theme';

export const tap = () => Haptics.selectionAsync().catch(() => {});

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.secHead}>
      <Text style={[styles.secTitle, { color: c.ink }]}>{children}</Text>
      {right}
    </View>
  );
}

/* flat: no box, just the rows and their dividers, for a page that is one plain surface.
   grouped: settings style (Profile, Data & Privacy, Notification settings): a rounded card on the page background,
   plain icons, and dividers that start under the titles. Pair it with GroupLabel above and Footnote below.
   Rows inside either show a plain icon instead of one in a tinted square. */
type ListKind = 'box' | 'flat' | 'grouped';
const ListKindCtx = createContext<ListKind>('box');
export function List({ children, style, flat = false, grouped = false }: { children: ReactNode; style?: ViewStyle; flat?: boolean; grouped?: boolean }) {
  const c = useColors(), kind: ListKind = grouped ? 'grouped' : flat ? 'flat' : 'box';
  return (
    <ListKindCtx.Provider value={kind}>
      <View style={[kind === 'box' ? [styles.list, { backgroundColor: c.surface, borderColor: c.line }] : kind === 'grouped' ? [styles.group, { backgroundColor: c.surface }] : null, style]}>{children}</View>
    </ListKindCtx.Provider>
  );
}
/* Small muted label above a grouped list ("Your data", "Appearance") */
export function GroupLabel({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[styles.groupLabel, { color: c.muted }]} accessibilityRole="header">{children}</Text>;
}
/* Small muted note under a grouped list */
export function Footnote({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[styles.footnote, { color: c.muted }]}>{children}</Text>;
}

/* Icon at the start of a settings row: no background, one color, one size, same width so titles line up */
export function RowIcon({ name, danger }: { name: string; danger?: boolean }) {
  const c = useColors();
  return <View style={styles.rowIcPlain}><Icon name={name} color={danger ? c.danger : c.ink} size={22} /></View>;
}

export function Row({ icon, title, sub, right, onPress, first, left, danger }:
  { icon?: string; title: string; sub?: string; right?: ReactNode; onPress?: () => void; first?: boolean; left?: ReactNode; danger?: boolean }) {
  const c = useColors(), kind = useContext(ListKindCtx), grouped = kind === 'grouped';
  return (
    <Pressable onPress={onPress} disabled={!onPress}
      style={[styles.row, grouped && styles.rowGrouped, !first && !grouped && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
      {!first && grouped ? <View style={[styles.inset, { left: icon || left ? 56 : 16, backgroundColor: c.line }]} /> : null}
      {left ?? (!icon ? null : kind !== 'box' ? <RowIcon name={icon} danger={danger} />
        : <View style={[styles.rowIc, { backgroundColor: c.surface2 }]}><Icon name={icon} color={danger ? c.danger : c.accent} /></View>)}
      <View style={styles.rowMain}>
        <Text style={[styles.rowTitle, grouped && styles.rowTitleGrouped, { color: danger ? c.danger : c.ink }]} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={[styles.rowSub, { color: c.muted }]} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevR" color={c.muted} size={18} /> : null)}
    </Pressable>
  );
}

/* width: a fixed size (Favorites stay one third wide even when there are only one or two) */
export function Tile({ icon, label, onPress, wide, width }: { icon: string; label: string; onPress: () => void; wide?: boolean; width?: number }) {
  const c = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [styles.tile, wide && styles.tileWide, width != null && { width, flexBasis: width, flexGrow: 0 }, { backgroundColor: c.surface, borderColor: c.line, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <Icon name={icon} color={c.accent} size={wide ? 26 : 24} />
      {/* One long word (Entertainment) shrinks a little to stay whole instead of breaking mid-word */}
      <Text style={[styles.tileLabel, { color: c.ink }]} numberOfLines={/s/.test(label) ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
    </Pressable>
  );
}

export function Button({ title, onPress, disabled, kind = 'primary' }:
  { title: string; onPress: () => void; disabled?: boolean; kind?: 'primary' | 'ghost' | 'lime' }) {
  const c = useColors();
  const bg = kind === 'primary' ? c.primary : kind === 'lime' ? c.hl : 'transparent';
  const fg = kind === 'primary' ? c.onPrimary : kind === 'lime' ? c.hlInk : c.muted;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled}
      style={({ pressed }) => [styles.btn, { backgroundColor: bg, opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed && kind !== 'ghost' ? 0.97 : 1 }] }]}>
      <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

/* Round X used at the top right of every slide-up sheet */
export function CloseButton({ onPress, label = 'Close' }: { onPress: () => void; label?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.round, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Icon name="x" color={c.ink} size={20} />
    </Pressable>
  );
}

/* Top of a sheet: optional left content (e.g. a Back link) or a centered title, X on the right. Put it as the FIRST
   child of the sheet's root ScrollView with stickyHeaderIndices={[0]}: it stays pinned while the content scrolls under it.
   Keep the ScrollView as the sheet's root. iOS form sheets don't give a wrapper View a height, so a
   View > [bar, ScrollView] layout either overlaps the bar or collapses the ScrollView to nothing. */
/* onBack (instead of onClose): a page pushed inside a sheet (Profile > Data & Privacy) gets a round back arrow on
   the left and no X; swiping right also goes back. */
export function SheetBar({ onClose, onBack, left, bg, title }: { onClose?: () => void; onBack?: () => void; left?: ReactNode; bg?: string; title?: string }) {
  const c = useColors();
  return (
    <View style={[styles.bar, { backgroundColor: bg || c.bg }]}>
      {title ? <Text style={[styles.barTitle, { color: c.ink }]} accessibilityRole="header" numberOfLines={1} pointerEvents="none">{title}</Text> : null}
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        {onBack ? (
          <Pressable onPress={() => { tap(); onBack(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back"
            style={[styles.round, { backgroundColor: c.surface, borderColor: c.line }]}>
            <Icon name="chevL" color={c.ink} size={20} />
          </Pressable>
        ) : left}
      </View>
      {onClose ? <CloseButton onPress={onClose} /> : <View style={{ width: 44, height: 44 }} />}
    </View>
  );
}

/* Last 4 digits: digits only, standard iOS field behavior. The system clear button (circled ✕ while editing)
   erases it in one tap, and a Done bar sits above the number pad, which has no return key of its own. */
export const last4Ok = (v: string) => v.length === 0 || v.length === 4;
let doneBarSeq = 0;
/* iOS's standard Done bar above the keyboard: a field opts in with inputAccessoryViewID={id}. Return keeps its own job
   (new line in a multi-line field), Done just closes the keyboard. Android has its own Back key, so nothing is drawn there. */
export function useDoneBar(): [string | undefined, ReactNode] {
  const c = useColors();
  const [id] = useState(() => `done-${++doneBarSeq}`);
  if (Platform.OS !== 'ios') return [undefined, null];
  return [id, (
    <InputAccessoryView nativeID={id} key={id}>
      <View style={[styles.doneBar, { backgroundColor: c.surface2, borderTopColor: c.line }]}>
        <Pressable onPress={() => Keyboard.dismiss()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Done" style={styles.doneBtn}>
          <Text style={[styles.doneText, { color: c.accent }]}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  )];
}

export function Last4Input({ value, onChangeText, style }: { value: string; onChangeText: (v: string) => void; style?: TextStyle | TextStyle[] }) {
  const c = useColors();
  const [barId, doneBar] = useDoneBar();
  return (
    <View>
      <TextInput value={value} onChangeText={v => onChangeText(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4}
        placeholder="0000" placeholderTextColor={c.muted + '99'} accessibilityLabel="Last 4 digits" returnKeyType="done" clearButtonMode="while-editing"
        inputAccessoryViewID={barId} style={[style, !value && styles.last4Empty]} />
      {doneBar}
    </View>
  );
}

const styles = StyleSheet.create({
  doneBar: { flexDirection: 'row', justifyContent: 'flex-end', borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  doneBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  doneText: { fontFamily: fonts.semibold, fontSize: 17 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: -GUTTER, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 12, marginHorizontal: 2 },
  secTitle: { fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.3 },
  barTitle: { position: 'absolute', left: 76, right: 76, top: 12, lineHeight: 44, textAlign: 'center', fontFamily: fonts.display, fontSize: 18 }, // level with the X
  list: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  group: { borderRadius: 22, overflow: 'hidden' },
  groupLabel: { fontFamily: fonts.medium, fontSize: 15, marginTop: 26, marginBottom: 8, marginHorizontal: 16 },
  footnote: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, marginTop: 8, marginHorizontal: 16 },
  rowGrouped: { paddingHorizontal: 16, minHeight: 58 },
  rowTitleGrouped: { fontFamily: fonts.medium, fontSize: 16.5 },
  inset: { position: 'absolute', top: 0, right: 16, height: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14, minHeight: 56 },
  rowIc: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  /* Placeholders use the field's font, so an empty field drops to regular weight: "0000" stays soft, typed digits stay bold */
  last4Empty: { fontFamily: fonts.body },
  rowIcPlain:{ width: 26, alignItems: 'center', justifyContent: 'center' },
  rowMain: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 16 },
  rowSub: { fontFamily: fonts.body, fontSize: 13 },
  tile: { flexBasis: '31%', flexGrow: 1, minHeight: 88, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 6 },
  tileWide: { flexBasis: '46%', flexDirection: 'row', gap: 12, minHeight: 80 },
  tileLabel: { fontFamily: fonts.semibold, fontSize: 14, textAlign: 'center' },
  btn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnText: { fontFamily: fonts.bold, fontSize: 16 },
});
