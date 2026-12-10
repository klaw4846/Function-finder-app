import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EventList } from '../../components/EventList';
import { useSaved } from '../../hooks/useSaved';
import { createThemedStyles } from '../../hooks/useTheme';
import { Event } from '../../types';
import { WEB_TAB_BAR_SPACE } from '../../web/webSupport';

/** The "Saved" tab: every event you tapped the heart on, soonest first. */
export default function SavedScreen() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { saved } = useSaved();

  const openEvent = (event: Event) => router.push({ pathname: '/event/[id]', params: { id: event.id } });

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 + WEB_TAB_BAR_SPACE }]}>
      <Text style={styles.title}>Saved</Text>
      <Text style={styles.subtitle}>
        {saved.length === 0
          ? 'Nothing saved yet.'
          : `${saved.length} ${saved.length === 1 ? 'event' : 'events'} saved on this device`}
      </Text>
      <EventList
        events={saved}
        center={null}
        onSelect={openEvent}
        emptyMessage="Open any event and tap ♡ Save to keep it here."
        bottomInset={insets.bottom}
      />
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  title: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.5,
    color: colors.text,
    paddingHorizontal: 16,
  },
  subtitle: {
    fontSize: 15,
    color: colors.textMuted,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
}));
