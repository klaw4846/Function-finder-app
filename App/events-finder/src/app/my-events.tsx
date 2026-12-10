import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { EventCard } from '../components/EventCard';
import { Button, ErrorText } from '../components/FormControls';
import { getMyEvents, onEventsChanged } from '../data/eventService';
import { useAuth } from '../hooks/useAuth';
import { Event } from '../types';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

export default function MyEventsScreen() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const styles = useStyles();
  const userId = session?.user.id;
  const [events, setEvents] = useState<Event[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      setEvents(await getMyEvents(userId));
      setError(null);
    } catch {
      setError("Couldn't load your events. Check your connection and try again.");
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    const reload = () => {
      if (active) load();
    };
    reload();
    const unsubscribe = onEventsChanged(reload);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [load]);

  if (!session) return <Redirect href={{ pathname: '/sign-in', params: { next: '/my-events' } }} />;

  if (events === null && !error) return <ActivityIndicator style={styles.loading} color={colors.primary} />;

  const now = new Date().toISOString();

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      data={events ?? []}
      keyExtractor={(event) => event.id}
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={
        <View style={styles.header}>
          {error && <ErrorText>{error}</ErrorText>}
          <Button title="Create an event" onPress={() => router.push('/create-event')} />
        </View>
      }
      ListEmptyComponent={error ? undefined : <Text style={styles.empty}>You haven&apos;t posted any events yet.</Text>}
      renderItem={({ item }) => (
        <View style={item.endTime < now && styles.past}>
          {item.endTime < now && <Text style={styles.pastLabel}>Ended</Text>}
          <EventCard
            compact
            event={item}
            onPress={() => router.push({ pathname: '/event/[id]', params: { id: item.id } })}
          />
        </View>
      )}
    />
  );
}

const useStyles = createThemedStyles((colors) => ({
  loading: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  header: {
    gap: 12,
    paddingBottom: 16,
  },
  separator: {
    height: 10,
  },
  empty: {
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 15,
    paddingVertical: 24,
  },
  past: {
    opacity: 0.6,
  },
  pastLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    marginBottom: 4,
  },
}));
