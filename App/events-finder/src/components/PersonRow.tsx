import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { categories, radius } from '../theme';
import { Profile } from '../types';
import { filledLinks, socialPlatforms } from '../utils/social';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

/** Initials in a colored circle. The color comes from the person's id, so it stays the same everywhere. */
export function Avatar({ profile, size = 40 }: { profile: Profile; size?: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const hash = [...profile.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const color = colors.categories[categories[hash % categories.length]];
  const initials =
    profile.displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join('') || '?';
  return (
    <View style={[styles.avatar, { width: size, height: size, backgroundColor: color }]}>
      <Text style={[styles.initials, { fontSize: size * 0.4 }]}>{initials}</Text>
    </View>
  );
}

type Props = {
  profile: Profile;
  /** Overrides the name, e.g. "You". */
  name?: string;
  /** Buttons on the right. */
  children?: ReactNode;
};

/** A person with their avatar, name, and first social handle, so you can tell people with the same name apart. */
export function PersonRow({ profile, name, children }: Props) {
  const styles = useStyles();
  const [firstLink] = filledLinks(profile.links);
  return (
    <View style={styles.row}>
      <Avatar profile={profile} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {name ?? (profile.displayName || 'No name')}
        </Text>
        {firstLink && (
          <Text style={styles.handle} numberOfLines={1}>
            @{firstLink.username} · {socialPlatforms[firstLink.platform].label}
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  avatar: {
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontWeight: '800',
    color: colors.onCategory,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  handle: {
    fontSize: 13,
    color: colors.textMuted,
  },
}));
