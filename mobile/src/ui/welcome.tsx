/* Hand-off from onboarding to Earn, played once. Onboarding grows a lime circle out of "Start earning" until it fills
   the screen (GrowFill), then finishes onboarding and sets state.welcome. This overlay picks up on the same full lime:
   a check pops in, then the lime zooms toward you and fades, opening onto the Earn tab underneath.
   Reduce Motion: no growing or zooming, just a short fade. Shown only while state.welcome is set, so returning users
   and restored backups never see it. */
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing, ReduceMotion, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming,
} from 'react-native-reanimated';

import { myName, useApp, useCtx } from '@/store/app';

import { Icon } from './icon';
import { fonts } from './theme';

const LIME = '#A3E635', INK = '#0B1412';
export const GROW_MS = 560;
const TEXT_DELAY = 280, HOLD_MS = 2200, OUT_MS = 600; // check pops, then the words, then a pause to read before it opens
const ease = Easing.bezier(0.25, 0.1, 0.25, 1), grow = Easing.bezier(0.4, 0, 0.2, 1);

export function WelcomeOverlay() {
  const show = useApp(s => !!s.state.welcome);
  return show ? <HandOff onDone={() => useApp.getState().update(s => { delete s.welcome; })} /> : null;
}

function HandOff({ onDone }: { onDone: () => void }) {
  const still = useReducedMotion(), name = myName(useCtx().state);
  const pop = useSharedValue(still ? 1 : 0), txt = useSharedValue(still ? 1 : 0), out = useSharedValue(0);
  useEffect(() => {
    const opt = { reduceMotion: ReduceMotion.Never };
    if (!still) {
      pop.set(withSpring(1, { damping: 11, stiffness: 160, ...opt }));
      txt.set(withDelay(TEXT_DELAY, withTiming(1, { duration: 400, easing: ease, ...opt }), ReduceMotion.Never));
    }
    out.set(withDelay(still ? 1600 : HOLD_MS, withTiming(1, { duration: still ? 300 : OUT_MS, easing: ease, ...opt }, done => { if (done) runOnJS(onDone)(); }), ReduceMotion.Never));
  }, [still, pop, txt, out, onDone]);

  const wrap = useAnimatedStyle(() => ({ opacity: 1 - out.get(), transform: [{ scale: still ? 1 : 1 + out.get() * 0.35 }] }));
  const mark = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.get() * 1.5), transform: [{ scale: 0.4 + pop.get() * 0.6 }] }));
  const words = useAnimatedStyle(() => ({ opacity: txt.get(), transform: [{ translateY: (1 - txt.get()) * 14 }] }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.wrap, wrap]} pointerEvents="none" accessibilityLiveRegion="polite">
      <Animated.View style={[styles.check, mark]}><Icon name="check" color={LIME} size={56} strokeWidth={3} /></Animated.View>
      <Animated.Text style={[styles.h, words]}>{name ? `Let’s earn, ${name}!` : 'Let’s earn!'}</Animated.Text>
    </Animated.View>
  );
}

/* Lime circle growing from a point (the button's centre) until it covers the screen; calls onFull when it does */
export function GrowFill({ x, y, onFull }: { x: number; y: number; onFull: () => void }) {
  const win = useWindowDimensions(), still = useReducedMotion();
  const r = Math.hypot(Math.max(x, win.width - x), Math.max(y, win.height - y)) + 8;
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: still ? 200 : GROW_MS, easing: grow, reduceMotion: ReduceMotion.Never }));
    const id = setTimeout(onFull, (still ? 200 : GROW_MS) + 20); // JS timer, not the animation callback, so it also fires in tests
    return () => clearTimeout(id);
  }, [t, still, onFull]);
  const style = useAnimatedStyle(() => (still ? { opacity: t.get() } : { transform: [{ scale: Math.max(0.01, t.get()) }] }));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="auto">
      <Animated.View style={[{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: LIME }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: LIME, zIndex: 150, alignItems: 'center', justifyContent: 'center', gap: 22 },
  check: { width: 112, height: 112, borderRadius: 56, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  h: { fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.8, color: INK, textAlign: 'center', paddingHorizontal: 32 },
});
