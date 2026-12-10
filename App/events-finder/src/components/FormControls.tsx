import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

type FieldProps = TextInputProps & { label: string; hint?: string; prefix?: string };

/** A labeled text input. */
export function TextField({ label, hint, prefix, style, ...inputProps }: FieldProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        {prefix && <Text style={styles.prefix}>{prefix}</Text>}
        <TextInput
          style={[styles.input, inputProps.multiline && styles.multiline, style]}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={label}
          {...inputProps}
        />
      </View>
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

/** A label with any control next to it, e.g. a date picker. */
export function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.fieldRow}>
      <Text style={styles.rowLabel}>{label}</Text>
      {children}
    </View>
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  busy?: boolean;
  disabled?: boolean;
};

export function Button({ title, onPress, variant = 'primary', busy, disabled }: ButtonProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const primary = variant === 'primary';
  const tint = variant === 'danger' ? colors.danger : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy || disabled, busy }}
      style={({ pressed }) => [
        styles.button,
        primary ? { backgroundColor: tint } : { borderColor: tint, borderWidth: 1.5 },
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? colors.onPrimary : tint} />
      ) : (
        <Text style={[styles.buttonText, { color: primary ? colors.onPrimary : tint }]}>{title}</Text>
      )}
    </Pressable>
  );
}

/** A tappable row inside a grouped Settings section. */
export function SettingsRow({
  title,
  detail,
  onPress,
  tint,
}: {
  title: string;
  detail?: string;
  onPress: () => void;
  tint?: string;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.settingsRow, pressed && styles.rowPressed]}
    >
      <Text style={[styles.settingsTitle, tint ? { color: tint } : null]}>{title}</Text>
      {detail && (
        <Text style={styles.settingsDetail} numberOfLines={1}>
          {detail}
        </Text>
      )}
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

export function Section({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      {title && <Text style={styles.sectionTitle}>{title.toUpperCase()}</Text>}
      <View style={styles.sectionBody}>{children}</View>
      {footer && <Text style={styles.sectionFooter}>{footer}</Text>}
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <Text style={styles.error} accessibilityRole="alert">
      {children}
    </Text>
  );
}

const useStyles = createThemedStyles((colors) => ({
  field: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  prefix: {
    fontSize: 16,
    color: colors.textMuted,
    paddingLeft: 12,
  },
  input: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  multiline: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  hint: {
    fontSize: 13,
    color: colors.textMuted,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 46,
    gap: 12,
  },
  rowLabel: {
    fontSize: 16,
    color: colors.text,
  },
  button: {
    minHeight: 50,
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  dimmed: {
    opacity: 0.6,
  },
  section: {
    gap: 6,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: colors.textMuted,
    paddingHorizontal: 4,
  },
  sectionBody: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    overflow: 'hidden',
  },
  sectionFooter: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
    paddingHorizontal: 4,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: 16,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPressed: {
    backgroundColor: colors.border,
  },
  settingsTitle: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
  },
  settingsDetail: {
    flexShrink: 1,
    fontSize: 15,
    color: colors.textMuted,
  },
  chevron: {
    fontSize: 24,
    color: colors.textMuted,
  },
  error: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.danger,
  },
}));
