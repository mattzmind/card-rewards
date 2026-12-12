/* Welcome: plays once, right after onboarding. The cards just added drop into a fanned stack (same fan as the
   onboarding intro), then "Welcome to Lucro". About 1.6s, then it fades away. Tap anywhere to skip.
   Reduce Motion: no movement, just a fade in and out. Shown only while state.welcome is set (onboarding sets it),
   so returning users and restored backups never see it. */
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing, ReduceMotion, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue,
} from 'react-native-reanimated';

import { activeWallet } from '@/core/engine';
import { myName, useApp, useCtx } from '@/store/app';

import { CardArt } from './card-art';
import { fonts } from './theme';

const INK = '#0B1412';
const HOLD = 1300, OUT = 350;
const drop = Easing.bezier(0.2, 1.25, 0.4, 1), ease = Easing.bezier(0.25, 0.1, 0.25, 1);
const FAN = { x: [-62, 62, 0], y: [22, 22, 0], r: [-12, 12, 0] }; // left, right, front

export function WelcomeOverlay() {
  const show = useApp(s => !!s.state.welcome);
  return show ? <Welcome onDone={() => useApp.getState().update(s => { delete s.welcome; })} /> : null;
}

function Welcome({ onDone }: { onDone: () => void }) {
  const still = useReducedMotion(), ctx = useCtx(), name = myName(ctx.state);
  /* Up to three cards; with fewer, the front card is the first one so it lands in the middle */
  const cards = activeWallet(ctx).slice(0, 3).map(w => w.product);
  const slots = cards.length === 3 ? [0, 1, 2] : cards.length === 2 ? [0, 2] : [2];
  const s0 = useStep(0, still), s1 = useStep(still ? 0 : 120, still), s2 = useStep(still ? 0 : 240, still);
  const text = useStep(still ? 0 : 420, still), out = useSharedValue(0);
  const steps = [s0, s1, s2];

  const leave = (delay: number) => {
    out.set(withDelay(delay, withTiming(1, { duration: OUT, easing: ease, reduceMotion: ReduceMotion.Never }, done => { if (done) runOnJS(onDone)(); }), ReduceMotion.Never));
  };
  useEffect(() => { leave(HOLD); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const wrap = useAnimatedStyle(() => ({ opacity: still ? Math.min(1, s0.get()) * (1 - out.get()) : 1 - out.get() }));
  const textStyle = useAnimatedStyle(() => ({ opacity: text.get(), transform: [{ translateY: still ? 0 : (1 - text.get()) * 12 }] }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.wrap, wrap]}>
      <Pressable style={styles.fill} onPress={() => leave(0)} accessibilityRole="button"
        accessibilityLabel={`Welcome to Lucro${name ? `, ${name}` : ''}. Tap to continue.`}>
        {cards.length ? (
          <View style={styles.fan}>
            {cards.map((p, i) => <FanCard key={p + i} product={p} slot={slots[i]} v={steps[i]} still={still} />)}
          </View>
        ) : null}
        <Animated.View style={[styles.copy, textStyle]}>
          <Text style={styles.h}>{name ? `Welcome to Lucro, ${name}` : 'Welcome to Lucro'}</Text>
          <Text style={styles.p}>{cards.length ? 'Your wallet is ready. Every purchase pays you back.' : 'Add your cards any time to see which one pays most.'}</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/* 0 → 1 after `delay` ms; with Reduce Motion a short plain fade (the cards don't move, see FanCard) */
function useStep(delay: number, still: boolean) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.set(withDelay(delay, withTiming(1, { duration: still ? 250 : 520, easing: still ? ease : drop, reduceMotion: ReduceMotion.Never }), ReduceMotion.Never));
  }, [v, delay, still]);
  return v;
}

function FanCard({ product, slot, v, still }: { product: string; slot: number; v: SharedValue<number>; still: boolean }) {
  const style = useAnimatedStyle(() => {
    const t = still ? 1 : v.get();
    return {
      opacity: still ? 1 : Math.min(1, t * 1.6),
      transform: [{ translateX: FAN.x[slot] }, { translateY: FAN.y[slot] - (1 - t) * 320 }, { rotate: `${FAN.r[slot] * t}deg` }],
    };
  });
  return <Animated.View style={[styles.card, { zIndex: slot === 2 ? 3 : slot }, style]}><CardArt product={product} width={196} plain /></Animated.View>;
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: INK, zIndex: 150 },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  fan: { height: 190, alignSelf: 'stretch', alignItems: 'center', marginBottom: 36 },
  card: { position: 'absolute', top: 12 },
  copy: { alignItems: 'center', gap: 10 },
  h: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.8, color: '#fff', textAlign: 'center' },
  p: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: 'rgba(255,255,255,0.72)', textAlign: 'center' },
});
