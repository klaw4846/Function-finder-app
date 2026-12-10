import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, Text } from 'react-native';
import { FieldRow } from './FormControls';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

type Props = {
  label: string;
  mode: 'date' | 'time';
  value: Date;
  onChange: (date: Date) => void;
  minimumDate?: Date;
};

const dateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

/**
 * A labeled date or time picker. iOS shows the compact native picker in place;
 * Android shows the value as a button that opens the native picker dialog.
 */
export function DateTimeField({ label, mode, value, onChange, minimumDate }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);

  if (Platform.OS === 'ios') {
    return (
      <FieldRow label={label}>
        <DateTimePicker
          value={value}
          mode={mode}
          display="compact"
          minimumDate={minimumDate}
          accentColor={colors.primary}
          onValueChange={(_event, date) => onChange(date)}
        />
      </FieldRow>
    );
  }

  return (
    <FieldRow label={label}>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${(mode === 'date' ? dateFormat : timeFormat).format(value)}`}
        style={styles.value}
      >
        <Text style={styles.valueText}>{(mode === 'date' ? dateFormat : timeFormat).format(value)}</Text>
      </Pressable>
      {open && (
        <DateTimePicker
          value={value}
          mode={mode}
          minimumDate={minimumDate}
          accentColor={colors.primary}
          onValueChange={(_event, date) => {
            setOpen(false);
            onChange(date);
          }}
          onDismiss={() => setOpen(false)}
        />
      )}
    </FieldRow>
  );
}

const useStyles = createThemedStyles((colors) => ({
  value: {
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  valueText: {
    fontSize: 16,
    color: colors.text,
  },
}));
