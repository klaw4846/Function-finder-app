import { Pressable, ScrollView, Text } from 'react-native';
import { categories, categoryLabels, radius, withAlpha } from '../theme';
import { Category } from '../types';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

type Props = {
  selected: Category | null;
  onSelect: (category: Category | null) => void;
  freeOnly: boolean;
  onToggleFree: () => void;
};

export function CategoryFilter({ selected, onSelect, freeOnly, onToggleFree }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <Chip
        label="All"
        active={selected === null}
        color={colors.primary}
        activeTextColor={colors.onPrimary}
        onPress={() => onSelect(null)}
      />
      {categories.map((category) => (
        <Chip
          key={category}
          label={categoryLabels[category]}
          active={selected === category}
          color={colors.categories[category]}
          onPress={() => onSelect(selected === category ? null : category)}
        />
      ))}
      <Chip label="Free only" active={freeOnly} color={colors.text} activeTextColor={colors.background} onPress={onToggleFree} />
    </ScrollView>
  );
}

type ChipProps = {
  label: string;
  active: boolean;
  color: string;
  /** Text color when selected; the theme's text-on-category color by default. */
  activeTextColor?: string;
  onPress: () => void;
};

export function Chip({ label, active, color, activeTextColor, onPress }: ChipProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active && { backgroundColor: color, borderColor: color, boxShadow: `0 0 12px ${withAlpha(color, 0.5)}` },
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && { color: activeTextColor ?? colors.onCategory }]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors) => ({
  row: {
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: {
    opacity: 0.7,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
}));
