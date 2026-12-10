import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { radius } from '../theme';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

type Props = {
  onSearch: (query: string) => void;
  onUseMyLocation: () => void;
  searching: boolean;
};

export function SearchBar({ onSearch, onUseMyLocation, searching }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [query, setQuery] = useState('');

  const submit = () => {
    if (query.trim()) onSearch(query.trim());
  };

  return (
    <View style={styles.row}>
      <TextInput
        style={styles.input}
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={submit}
        placeholder="Search a city or zip code"
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        autoCorrect={false}
      />
      {searching ? (
        <ActivityIndicator style={styles.button} color={colors.accent} />
      ) : (
        <Pressable
          style={styles.button}
          onPress={onUseMyLocation}
          accessibilityLabel="Use my location"
          hitSlop={8}
        >
          <Text style={styles.buttonText}>◎</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.elevated,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 18,
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.3)',
  },
  input: {
    flex: 1,
    height: 48,
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  button: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 22,
    color: colors.accent,
  },
}));
