/* Data & Privacy, pushed inside the Profile sheet (back arrow, or swipe right), grouped like Profile: backup and restore, how Lucro keeps your data, the privacy policy,
   and Erase all data on its own at the bottom. */
import { router } from 'expo-router';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { isoToDate, shortDate } from '@/core/dates';
import { fresh, useApp } from '@/store/app';
import { exportBackup, importBackup } from '@/store/backup';
import { openSite } from '@/ui/links';
import { Footnote, GroupLabel, List, Row, SheetBar, tap } from '@/ui/parts';
import { GUTTER, useColors } from '@/ui/theme';
import { toast } from '@/ui/toast';

export default function Privacy() {
  const c = useColors(), backedUp = useApp(s => s.state.backedUp), replace = useApp(s => s.replace);

  const restore = async () => {
    try { const n = await importBackup(); if (n != null) { router.dismissAll(); toast(`Restored ${n} card${n === 1 ? '' : 's'}`); } }
    catch (e) { Alert.alert('Could not restore', e instanceof Error ? e.message : String(e)); }
  };
  /* Erasing ends onboarding, so the app goes back to the welcome screen on its own (Stack.Protected in _layout) */
  const erase = () => Alert.alert('Erase all data?', 'This deletes your cards, picks, favorites and settings from this phone. Save a backup first if you might want them back.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Erase', style: 'destructive', onPress: () => replace(fresh()) },
  ]);

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.wrap} stickyHeaderIndices={[0]}>
      <SheetBar onBack={() => router.back()} title="Data & Privacy" />

      <GroupLabel>Backup</GroupLabel>
      <List grouped>
        <Row first icon="download" title="Save a backup file" onPress={() => { tap(); exportBackup().catch(() => {}); }}
          sub={backedUp ? `Last backup ${shortDate(isoToDate(backedUp))}` : 'No backup yet. Save one to iCloud Drive, Google Drive or Files.'} />
        <Row icon="restore" title="Restore from a backup" sub="Works with backups from the Lucro web app too" onPress={() => { tap(); restore(); }} />
      </List>
      <Footnote>Your cards are stored only on this phone, so a backup is the only way to move them to a new phone or get them back.</Footnote>

      <GroupLabel>Privacy</GroupLabel>
      <List grouped>
        <Row first icon="lock" title="Privacy Policy" onPress={() => { tap(); openSite('privacy'); }} />
      </List>
      <Footnote>Lucro has no accounts and never asks for card numbers or bank logins. Your wallet stays on this phone. We only get your email if you tick Email me back when you send feedback, and we use it only to reply.</Footnote>

      <List grouped style={{ marginTop: 28 }}>
        <Row first icon="trash" title="Erase all data" onPress={erase} right={<View />} danger />
      </List>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: GUTTER, paddingBottom: 48 },
});
