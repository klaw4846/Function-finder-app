import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ErrorText, Section } from '../../components/FormControls';
import { PersonRow } from '../../components/PersonRow';
import {
  acceptFriendRequest,
  FriendLists,
  getFriendLists,
  onFriendsChanged,
  removeFriendship,
  searchPeople,
  sendFriendRequest,
} from '../../data/friendService';
import { useAuth } from '../../hooks/useAuth';
import { radius } from '../../theme';
import { Profile } from '../../types';
import { createThemedStyles, useTheme } from '../../hooks/useTheme';
import { WEB_TAB_BAR_SPACE } from '../../web/webSupport';

const SEARCH_DELAY_MS = 300;

export default function FriendsScreen() {
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const { colors } = useTheme();
  const styles = useStyles();
  const myId = auth.session?.user.id;

  const [lists, setLists] = useState<FriendLists | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ query: string; people: Profile[] } | null>(null);
  // Which person's button is working, so it can show a spinner.
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!myId) return;
    getFriendLists(myId)
      .then((next) => {
        setLists(next);
        setLoadError(null);
      })
      .catch(() => setLoadError("Couldn't load your friends. Check your connection and try again."));
  }, [myId]);

  // Reload when the tab opens (someone may have accepted a request) and after changes made in the app.
  useFocusEffect(load);
  useEffect(() => onFriendsChanged(load), [load]);

  // Search as you type, after a short pause.
  const trimmed = query.trim();
  useEffect(() => {
    if (!myId || trimmed.replace(/^@/, '').length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      searchPeople(trimmed, myId)
        .then((people) => active && setResults({ query: trimmed, people }))
        .catch(() => active && setResults({ query: trimmed, people: [] }));
    }, SEARCH_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [trimmed, myId]);

  const run = async (personId: string, action: () => Promise<void>, failure: string) => {
    setBusyId(personId);
    try {
      await action();
    } catch {
      Alert.alert(failure, 'Check your connection and try again.');
    } finally {
      setBusyId(null);
    }
  };

  const confirmUnfriend = (person: Profile) =>
    Alert.alert(`Remove ${person.displayName || 'this friend'}?`, "You'll stop seeing which events each other is going to.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => run(person.id, () => removeFriendship(person.id, myId!), "Couldn't remove friend"),
      },
    ]);

  const header = (
    <Text style={[styles.title, Platform.OS !== 'ios' && { paddingTop: insets.top + WEB_TAB_BAR_SPACE }]}>Friends</Text>
  );

  if (!auth.enabled || !auth.session) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        {header}
        <Text style={styles.body}>
          Sign in to add friends and see which events they&apos;re going to.
        </Text>
        {auth.enabled && (
          <Button title="Sign in or create account" onPress={() => router.push('/sign-in')} />
        )}
      </ScrollView>
    );
  }

  const relation = (personId: string): 'friend' | 'incoming' | 'outgoing' | null => {
    if (lists?.friends.some((p) => p.id === personId)) return 'friend';
    if (lists?.incoming.some((p) => p.id === personId)) return 'incoming';
    if (lists?.outgoing.some((p) => p.id === personId)) return 'outgoing';
    return null;
  };

  const actionsFor = (person: Profile) => {
    if (busyId === person.id) return <ActivityIndicator color={colors.primary} />;
    switch (relation(person.id)) {
      case 'friend':
        return <SmallButton title="Friends" variant="plain" onPress={() => confirmUnfriend(person)} />;
      case 'incoming':
        return (
          <SmallButton
            title="Accept"
            onPress={() => run(person.id, () => acceptFriendRequest(person.id, myId!), "Couldn't accept request")}
          />
        );
      case 'outgoing':
        return (
          <SmallButton
            title="Requested"
            variant="plain"
            onPress={() => run(person.id, () => removeFriendship(person.id, myId!), "Couldn't cancel request")}
          />
        );
      default:
        return (
          <SmallButton
            title="Add"
            onPress={() => run(person.id, () => sendFriendRequest(person.id), "Couldn't send request")}
          />
        );
    }
  };

  const searching = trimmed.replace(/^@/, '').length >= 2;
  const shownResults = results?.query === trimmed ? results.people : null;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {header}

      <View style={styles.searchBox}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search names or @usernames"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search for people"
        />
      </View>

      {searching ? (
        <Section
          title="Results"
          footer="Searches names and the Instagram, TikTok, X, Facebook and Snapchat usernames people added to their profiles."
        >
          {shownResults === null ? (
            <ActivityIndicator style={styles.loading} color={colors.primary} />
          ) : shownResults.length === 0 ? (
            <Text style={styles.empty}>No one found. Try their name or a social media username.</Text>
          ) : (
            shownResults.map((person) => (
              <PersonRow key={person.id} profile={person}>
                {actionsFor(person)}
              </PersonRow>
            ))
          )}
        </Section>
      ) : (
        <>
          {loadError && <ErrorText>{loadError}</ErrorText>}
          {!lists && !loadError && <ActivityIndicator style={styles.loading} color={colors.primary} />}

          {lists && lists.incoming.length > 0 && (
            <Section title="Friend requests">
              {lists.incoming.map((person) => (
                <PersonRow key={person.id} profile={person}>
                  {busyId === person.id ? (
                    <ActivityIndicator color={colors.primary} />
                  ) : (
                    <View style={styles.actions}>
                      <SmallButton
                        title="Accept"
                        onPress={() => run(person.id, () => acceptFriendRequest(person.id, myId!), "Couldn't accept request")}
                      />
                      <SmallButton
                        title="Decline"
                        variant="plain"
                        onPress={() => run(person.id, () => removeFriendship(person.id, myId!), "Couldn't decline request")}
                      />
                    </View>
                  )}
                </PersonRow>
              ))}
            </Section>
          )}

          {lists && (
            <Section
              title={`Friends${lists.friends.length ? ` (${lists.friends.length})` : ''}`}
              footer="Friends can see which events you're going to, and you can see theirs."
            >
              {lists.friends.length === 0 ? (
                <Text style={styles.empty}>
                  No friends yet. Search above to find people by name or social media username.
                </Text>
              ) : (
                lists.friends.map((person) => (
                  <PersonRow key={person.id} profile={person}>
                    {actionsFor(person)}
                  </PersonRow>
                ))
              )}
            </Section>
          )}

          {lists && lists.outgoing.length > 0 && (
            <Section title="Sent requests" footer="Tap Requested to cancel a request.">
              {lists.outgoing.map((person) => (
                <PersonRow key={person.id} profile={person}>
                  {actionsFor(person)}
                </PersonRow>
              ))}
            </Section>
          )}

          {auth.profile && Object.keys(auth.profile.links).length === 0 && (
            <Section footer="Friends can find you by your Instagram, TikTok or other usernames once you add them.">
              <Pressable style={styles.tipRow} onPress={() => router.push('/edit-profile')} accessibilityRole="button">
                <Text style={styles.tipText}>Add your social media so friends can find you</Text>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            </Section>
          )}
        </>
      )}
    </ScrollView>
  );
}

function SmallButton({ title, onPress, variant = 'filled' }: { title: string; onPress: () => void; variant?: 'filled' | 'plain' }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const filled = variant === 'filled';
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.smallButton,
        filled ? { backgroundColor: colors.primary } : { backgroundColor: colors.border },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.smallButtonText, { color: filled ? colors.onPrimary : colors.text }]}>{title}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors) => ({
  content: {
    padding: 16,
    gap: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.text,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  searchBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 18,
  },
  searchInput: {
    height: 46,
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  loading: {
    paddingVertical: 24,
  },
  empty: {
    padding: 16,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  smallButton: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  smallButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.7,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 50,
  },
  tipText: {
    flex: 1,
    fontSize: 16,
    color: colors.primary,
    fontWeight: '600',
  },
  chevron: {
    fontSize: 24,
    color: colors.textMuted,
  },
}));
