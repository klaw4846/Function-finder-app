import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Marker } from 'react-native-maps';
import { categoryIcons, categoryLabels, radius, withAlpha } from '../theme';
import { Event } from '../types';
import { formatPinPrice, isFreeEvent } from '../utils/format';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

type Props = {
  event: Event;
  selected: boolean;
  onPress: () => void;
};

/**
 * A small circle on the map with the category's icon, styled like Apple Maps markers.
 * Paid events get a "$" badge; the selected pin grows and glows.
 */
export function EventPin({ event, selected, onPress }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const color = colors.categories[event.category];
  const isFree = isFreeEvent(event.price);

  // Android draws markers as snapshots, so let it redraw briefly after the pin changes, then stop for performance.
  const [tracksChanges, setTracksChanges] = useState(true);
  const look = `${selected}-${color}`;
  const [lastLook, setLastLook] = useState(look);
  if (look !== lastLook) {
    setLastLook(look);
    setTracksChanges(true);
  }
  useEffect(() => {
    if (!tracksChanges) return;
    const timer = setTimeout(() => setTracksChanges(false), 500);
    return () => clearTimeout(timer);
  }, [tracksChanges]);

  return (
    <Marker
      coordinate={event}
      onPress={onPress}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 10 : 1}
      tracksViewChanges={tracksChanges}
      accessibilityLabel={`${event.title}, ${categoryLabels[event.category]}, ${formatPinPrice(event.price)}`}
    >
      <View style={[styles.wrapper, selected && styles.selected]}>
        <View
          style={[
            styles.circle,
            { backgroundColor: color },
            selected && { boxShadow: `0 0 12px ${withAlpha(color, 0.8)}, 0 2px 6px rgba(0, 0, 0, 0.35)` },
          ]}
        >
          <MaterialCommunityIcons name={categoryIcons[event.category]} size={16} color={colors.onCategory} />
        </View>
        {!isFree && (
          <View style={styles.priceBadge}>
            <Text style={[styles.priceBadgeText, { color }]}>$</Text>
          </View>
        )}
      </View>
    </Marker>
  );
}

const useStyles = createThemedStyles((colors) => ({
  wrapper: {
    // Room for the shadow and the "$" badge, which would otherwise be clipped on Android.
    padding: 6,
  },
  selected: {
    transform: [{ scale: 1.35 }],
  },
  circle: {
    width: 30,
    height: 30,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.pinRing,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.35)',
  },
  priceBadge: {
    position: 'absolute',
    top: 2,
    right: 1,
    width: 15,
    height: 15,
    borderRadius: radius.full,
    backgroundColor: colors.pinRing,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.3)',
  },
  priceBadgeText: {
    fontSize: 10,
    fontWeight: '900',
  },
}));
