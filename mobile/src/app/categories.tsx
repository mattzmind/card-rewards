/* All categories (Earn > "See all"): every category A to Z as one plain list, no grouping. Tap one for its answer. */
import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { visibleCats } from '@/core/engine';
import { useCtx } from '@/store/app';
import { List, Row, SheetBar, tap } from '@/ui/parts';
import { GUTTER, useColors } from '@/ui/theme';

export default function Categories() {
  const c = useColors(), ctx = useCtx();
  const cats = [...visibleCats(ctx)].sort((a, b) => a.label.localeCompare(b.label));
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.wrap} stickyHeaderIndices={[0]}>
      <SheetBar onClose={() => router.back()} title="All categories" />
      <List grouped style={{ marginTop: 8 }}>
        {cats.map((x, i) => (
          <Row key={x.id} first={i === 0} icon={x.id} title={x.label}
            onPress={() => { tap(); router.push({ pathname: '/answer', params: { c: x.id } }); }} />
        ))}
      </List>
    </ScrollView>
  );
}

const styles = StyleSheet.create({ wrap: { paddingHorizontal: GUTTER, paddingBottom: 48 } });
