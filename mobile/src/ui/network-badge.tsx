/* The card network's logo on a small white badge (like the marks at a checkout), so Visa's blue and Discover's black
   stay readable in dark mode. Store cards and unknown networks fall back to the text label. */
import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { netLabel } from '@/core/engine';

import { NETWORK_LOGOS } from './network-logos';
import { fonts, useColors } from './theme';

const H = 24, W = 38, PAD = 4;

export function NetworkBadge({ network }: { network?: string }) {
  const c = useColors(), logo = network ? NETWORK_LOGOS[network] : undefined;
  if (!logo) return <Text style={[styles.text, { color: c.ink, borderColor: c.line }]}>{netLabel(network).toUpperCase()}</Text>;
  /* Fit inside the badge, keeping the logo's own proportions. Amex's mark is a full blue square, so it fills the height. */
  const full = network === 'amex', maxW = W - PAD * 2, maxH = full ? H : H - PAD * 2;
  const h = Math.min(maxH, maxW / logo.ratio), w = h * logo.ratio;
  return (
    <View style={[styles.badge, { borderColor: c.line }]} accessible accessibilityLabel={netLabel(network)}>
      <SvgXml xml={logo.xml} width={w} height={h} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { width: W, height: H, borderRadius: 5, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  text: { fontFamily: fonts.bold, fontSize: 12.5, letterSpacing: 0.6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
});
