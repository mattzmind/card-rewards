/* Wallet settings, pushed inside the Profile sheet: what each card in the Wallet tab shows, and the Tip banner.
   Every switch is on until turned off (a missing key means on). */
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Switch } from 'react-native';

import type { Profile } from '@/core/types';
import { useApp } from '@/store/app';
import { GroupLabel, List, Row, SheetBar, tap } from '@/ui/parts';
import { GUTTER, useColors } from '@/ui/theme';

type Key = 'showPills' | 'showNetwork' | 'showLast4' | 'showTips';
const CARD: { k: Key; icon: string; title: string; sub: string }[] = [
  { k: 'showPills', icon: 'tag', title: 'Reward rates', sub: 'The % pills on each card. Answers always show rates.' },
  { k: 'showNetwork', icon: 'pay', title: 'Network logo', sub: 'Visa, Mastercard, Amex or Discover' },
  { k: 'showLast4', icon: 'lock', title: 'Last 4 digits', sub: 'When you’ve added them to a card' },
];
const LIST: typeof CARD = [{ k: 'showTips', icon: 'trophy', title: 'Tips', sub: 'A card worth using, above your wallet' }];

export default function WalletSettings() {
  const c = useColors(), pr = useApp(s => s.state.profile), update = useApp(s => s.update);
  const sw = (x: (typeof CARD)[number], first: boolean) => (
    <Row key={x.k} first={first} icon={x.icon} title={x.title} sub={x.sub}
      right={<Switch value={(pr as Profile)[x.k] !== false} onValueChange={v => { tap(); update(s => { s.profile[x.k] = v; }); }}
        trackColor={{ true: '#16a34a' }} accessibilityLabel={x.title} />} />
  );
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.wrap} stickyHeaderIndices={[0]}>
      <SheetBar onBack={() => router.back()} title="Wallet" />
      <GroupLabel>On each card</GroupLabel>
      <List grouped>{CARD.map((x, i) => sw(x, i === 0))}</List>
      <GroupLabel>Wallet tab</GroupLabel>
      <List grouped>{LIST.map((x, i) => sw(x, i === 0))}</List>
    </ScrollView>
  );
}

const styles = StyleSheet.create({ wrap: { paddingHorizontal: GUTTER, paddingBottom: 48 } });
