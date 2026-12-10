import { FlatList, Text, View } from 'react-native';
import { Coords, Event, Profile } from '../types';
import { goingSummary } from '../utils/format';
import { distanceKm, formatDistance } from '../utils/geo';
import { EventCard } from './EventCard';
import { createThemedStyles } from '../hooks/useTheme';

type Props = {
  events: Event[];
  center: Coords | null;
  onSelect: (event: Event) => void;
  emptyMessage: string;
  /** Extra space after the last event, for when part of the list sits off screen. */
  bottomInset?: number;
  /** People going to each event, among you and your friends. */
  going?: Map<string, Profile[]>;
  myId?: string;
};

export function EventList({ events, center, onSelect, emptyMessage, bottomInset = 0, going, myId }: Props) {
  const styles = useStyles();
  return (
    <FlatList
      data={events}
      keyExtractor={(event) => event.id}
      contentContainerStyle={[styles.content, { paddingBottom: 16 + bottomInset }]}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListEmptyComponent={<Text style={styles.empty}>{emptyMessage}</Text>}
      renderItem={({ item }) => (
        <EventCard
          compact
          event={item}
          distance={center ? formatDistance(distanceKm(center, item)) : undefined}
          onPress={() => onSelect(item)}
          going={goingSummary(going?.get(item.id) ?? [], myId)}
        />
      )}
    />
  );
}

const useStyles = createThemedStyles((colors) => ({
  content: {
    padding: 16,
    paddingTop: 8,
  },
  separator: {
    height: 8,
  },
  empty: {
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 15,
    paddingVertical: 24,
  },
}));
