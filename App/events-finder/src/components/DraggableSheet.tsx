import { ReactNode, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { radius } from '../theme';
import { createThemedStyles } from '../hooks/useTheme';

export type SheetSnap = 'collapsed' | 'half' | 'expanded';

/** How much of the sheet shows when collapsed: the handle and the header. */
export const COLLAPSED_HEIGHT = 92;

const SPRING = { damping: 24, stiffness: 220, mass: 0.8 };

type Props = {
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  /** Distance from the top of the area the sheet may reach when fully expanded. */
  topLimit: number;
  /** Space taken by the tab bar at the bottom. The sheet runs underneath it, but stays tall enough to show above it. */
  bottomInset: number;
  /** Dragging and tapping the header moves the sheet. */
  header: ReactNode;
  /** Receives how much of the sheet is off screen or under the tab bar, so lists can pad their end and stay reachable. */
  children: (hiddenHeight: number) => ReactNode;
};

/**
 * A sheet over the map that snaps between collapsed, half and expanded.
 * Place it in a full-size container; it lays itself out within that container.
 */
export function DraggableSheet({ snap, onSnapChange, topLimit, bottomInset, header, children }: Props) {
  const styles = useStyles();
  const [areaHeight, setAreaHeight] = useState(0);

  const offsets = useMemo(
    () => ({
      expanded: topLimit,
      half: Math.max(topLimit, areaHeight * 0.5),
      collapsed: Math.max(topLimit, areaHeight - bottomInset - COLLAPSED_HEIGHT),
    }),
    [topLimit, bottomInset, areaHeight],
  );

  const translateY = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const target = useSharedValue(-1);

  // Follow snap changes from outside (and the first layout) unless a drag already sent the sheet there.
  useEffect(() => {
    if (!areaHeight) return;
    const offset = offsets[snap];
    if (target.get() === offset) return;
    translateY.set(target.get() === -1 ? offset : withSpring(offset, SPRING));
    target.set(offset);
  }, [snap, offsets, areaHeight, translateY, target]);

  const toggle = () => onSnapChange(snap === 'collapsed' ? 'half' : 'collapsed');

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    onBegin: () => {
      'worklet';
      dragStart.set(translateY.get());
    },
    onUpdate: (e) => {
      'worklet';
      translateY.set(Math.min(offsets.collapsed, Math.max(offsets.expanded, dragStart.get() + e.translationY)));
    },
    onDeactivate: (e) => {
      'worklet';
      // Aim where the flick was heading, not just where the finger let go.
      const projected = translateY.get() + e.velocityY * 0.15;
      const snaps: SheetSnap[] = ['expanded', 'half', 'collapsed'];
      let next: SheetSnap = 'half';
      for (const s of snaps) {
        if (Math.abs(offsets[s] - projected) < Math.abs(offsets[next] - projected)) next = s;
      }
      target.set(offsets[next]);
      translateY.set(withSpring(offsets[next], { ...SPRING, velocity: e.velocityY }));
      scheduleOnRN(onSnapChange, next);
    },
  });

  const tap = useTapGesture({
    onDeactivate: (e) => {
      'worklet';
      if (!e.canceled) scheduleOnRN(toggle);
    },
  });

  const headerGesture = useExclusiveGestures(pan, tap);

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.get() }] }));

  return (
    <View
      style={styles.area}
      pointerEvents="box-none"
      onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}
    >
      {areaHeight > 0 && (
        <Animated.View style={[styles.sheet, { height: areaHeight - topLimit }, sheetStyle]}>
          <GestureDetector gesture={headerGesture}>
            <View
              accessible
              accessibilityRole="button"
              accessibilityHint={snap === 'collapsed' ? 'Shows the event list' : 'Hides the event list'}
              onAccessibilityTap={toggle}
            >
              <View style={styles.handle} />
              {header}
            </View>
          </GestureDetector>
          {children(offsets[snap] - offsets.expanded + bottomInset)}
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  area: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  sheet: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg + 6,
    borderTopRightRadius: radius.lg + 6,
    borderCurve: 'continuous',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    boxShadow: '0 -8px 24px rgba(0, 0, 0, 0.25)',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.border,
    marginTop: 8,
  },
}));
