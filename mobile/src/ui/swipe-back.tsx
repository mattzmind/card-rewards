/* Swipe right to go back, for "pages" that live inside one screen (a bank's card list inside Add cards), so they
   feel like a pushed screen: the page follows your finger and slides away past a third of the width or on a flick;
   otherwise it springs back. Vertical scrolling wins as soon as the finger moves up or down. */
import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

export function SwipeBack({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  const { width } = useWindowDimensions(), x = useSharedValue(0);
  const pan = Gesture.Pan()
    .activeOffsetX(18).failOffsetY([-14, 14]) // rightward only, and give way to vertical scrolling
    .onUpdate(e => { x.value = Math.max(0, e.translationX); })
    .onEnd(e => {
      if (e.translationX > width / 3 || e.velocityX > 700) x.value = withTiming(width, { duration: 180 }, done => { if (done) runOnJS(onBack)(); });
      else x.value = withSpring(0, { damping: 22, stiffness: 260 });
    });
  const style = useAnimatedStyle(() => ({ flex: 1, transform: [{ translateX: x.value }] }));
  return <GestureDetector gesture={pan}><Animated.View style={style}>{children}</Animated.View></GestureDetector>;
}
