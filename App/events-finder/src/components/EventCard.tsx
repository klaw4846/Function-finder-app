import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { categoryLabels, radius, withAlpha } from '../theme';
import { Event } from '../types';
import { formatDateBadge, formatPrice, formatTimeRange } from '../utils/format';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

type Props = {
  event: Event;
  distance?: string;
  onPress: () => void;
  /** List rows are flat; the card for a selected map pin floats with a glow and shows the description. */
  compact?: boolean;
  /** Who's going among you and your friends, like "Sam & Alex". */
  going?: string | null;
};

/** Summary of one event. Used for the selected pin and for each row of the list. */
export function EventCard({ event, distance, onPress, compact, going }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const color = colors.categories[event.category];
  const badge = formatDateBadge(event.startTime);
  const price = formatPrice(event.price);
  const isFree = price === 'Free';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        compact ? styles.compact : [styles.floating, { borderColor: color, boxShadow: `0 6px 24px ${withAlpha(color, 0.35)}` }],
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityHint="Opens event details"
    >
      {event.imageUrl ? (
        // With a flyer, show it in place of the calendar badge, with the date over its bottom edge.
        <View style={styles.thumb}>
          <Image source={event.imageUrl} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
          <View
            style={[styles.thumbDate, { backgroundColor: badge.isToday ? color : withAlpha(colors.background, 0.85) }]}
            accessibilityLabel={badge.isToday ? 'Today' : `${badge.label} ${badge.month} ${badge.day}`}
          >
            <Text style={[styles.thumbDateText, { color: badge.isToday ? colors.onCategory : colors.text }]}>
              {badge.isToday ? badge.label : `${badge.label} ${badge.day}`}
            </Text>
          </View>
        </View>
      ) : (
        <View
          style={[styles.badge, { backgroundColor: badge.isToday ? color : withAlpha(color, 0.16) }]}
          accessibilityLabel={badge.isToday ? 'Today' : `${badge.label} ${badge.month} ${badge.day}`}
        >
          <Text style={[styles.badgeLabel, { color: badge.isToday ? colors.onCategory : color }]}>{badge.label}</Text>
          <Text style={[styles.badgeDay, { color: badge.isToday ? colors.onCategory : colors.text }]}>{badge.day}</Text>
          {!badge.isToday && <Text style={styles.badgeMonth}>{badge.month}</Text>}
        </View>
      )}

      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text style={[styles.category, { color }]}>{categoryLabels[event.category].toUpperCase()}</Text>
          <Text
            style={[
              styles.price,
              isFree ? { color: colors.onCategory, backgroundColor: colors.categories.sports } : styles.pricePaid,
            ]}
          >
            {price}
          </Text>
        </View>
        <Text style={styles.title} numberOfLines={compact ? 1 : 2}>
          {event.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {formatTimeRange(event.startTime, event.endTime)}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {distance ? `${distance} · ` : ''}
          {event.venueName}
          {event.addressPrivate ? ' · Private address' : ''}
        </Text>
        {going && (
          <View style={styles.goingRow}>
            <MaterialCommunityIcons name="account-group" size={14} color={colors.accent} />
            <Text style={styles.going} numberOfLines={1}>
              {going} going
            </Text>
          </View>
        )}
        {!compact && (
          <Text style={styles.description} numberOfLines={2}>
            {event.description}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors) => ({
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  compact: {
    backgroundColor: colors.surface,
  },
  floating: {
    backgroundColor: colors.elevated,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  badge: {
    width: 56,
    alignSelf: 'flex-start',
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  badgeLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  badgeDay: {
    fontSize: 24,
    fontWeight: '900',
    lineHeight: 28,
  },
  badgeMonth: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
  },
  thumb: {
    width: 64,
    height: 84,
    alignSelf: 'flex-start',
    borderRadius: radius.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.border,
    justifyContent: 'flex-end',
  },
  thumbDate: {
    paddingVertical: 3,
    alignItems: 'center',
  },
  thumbDateText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  category: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  price: {
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  pricePaid: {
    color: colors.text,
    backgroundColor: colors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.text,
  },
  meta: {
    fontSize: 13,
    color: colors.textMuted,
  },
  goingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  going: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: colors.accent,
  },
  description: {
    fontSize: 13,
    color: colors.text,
    marginTop: 6,
    lineHeight: 18,
  },
}));
