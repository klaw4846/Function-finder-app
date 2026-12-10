import { Linking, Pressable, Text, View } from 'react-native';
import { SocialLinks } from '../types';
import { filledLinks, socialPlatforms } from '../utils/social';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

/** A row of buttons that open someone's social media profiles. Renders nothing if there are none. */
export function SocialLinkButtons({ links }: { links: SocialLinks | undefined }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const filled = filledLinks(links);
  if (filled.length === 0) return null;

  return (
    <View style={styles.row}>
      {filled.map(({ platform, username }) => {
        const info = socialPlatforms[platform];
        const color = info.color ?? colors.text;
        return (
          <Pressable
            key={platform}
            onPress={() => Linking.openURL(info.profileUrl(username))}
            accessibilityRole="link"
            accessibilityLabel={`${info.label}: @${username}`}
            style={({ pressed }) => [styles.chip, { borderColor: color }, pressed && styles.pressed]}
          >
            <Text style={[styles.platform, { color }]}>{info.label}</Text>
            <Text style={styles.username} numberOfLines={1}>
              @{username}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  platform: {
    fontSize: 14,
    fontWeight: '700',
  },
  username: {
    flexShrink: 1,
    fontSize: 14,
    color: colors.text,
  },
}));
