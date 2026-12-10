import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Pressable, Text, View } from 'react-native';
import { PickedImage } from '../data/eventService';
import { radius } from '../theme';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

type Props = {
  value: PickedImage | null;
  onChange: (image: PickedImage | null) => void;
};

/** Lets a host pick a flyer or poster from their photos, with a preview once picked. */
export function FlyerPicker({ value, onChange }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();

  const pick = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        // Below 1, iOS also converts HEIC photos to JPEG, and the upload stays small.
        quality: 0.8,
      });
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      onChange({ uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' });
    } catch {
      Alert.alert("Couldn't open your photos", 'Check that Events Finder can access your photos in Settings.');
    }
  };

  if (!value) {
    return (
      <View style={styles.field}>
        <Text style={styles.label}>Flyer or poster (optional)</Text>
        <Pressable
          style={({ pressed }) => [styles.empty, pressed && styles.pressed]}
          onPress={pick}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="image-plus" size={28} color={colors.primary} />
          <Text style={styles.emptyText}>Add a flyer or poster</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>Flyer or poster (optional)</Text>
      <Image source={value.uri} style={styles.preview} contentFit="contain" accessibilityLabel="Selected flyer" />
      <View style={styles.actions}>
        <Pressable onPress={pick} hitSlop={8} accessibilityRole="button">
          <Text style={styles.action}>Change</Text>
        </Pressable>
        <Pressable onPress={() => onChange(null)} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.action, { color: colors.danger }]}>Remove</Text>
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  field: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 24,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  emptyText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  preview: {
    width: '100%',
    height: 260,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  actions: {
    flexDirection: 'row',
    gap: 24,
  },
  action: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primary,
  },
}));
