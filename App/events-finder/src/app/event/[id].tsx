import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { Button } from '../../components/FormControls';
import { PersonRow } from '../../components/PersonRow';
import { SocialLinkButtons } from '../../components/SocialLinkButtons';
import { deleteEvent, getEventById, getPrivateDetails, PrivateDetails } from '../../data/eventService';
import { setGoing } from '../../data/friendService';
import { useAuth } from '../../hooks/useAuth';
import { useGoing } from '../../hooks/useGoing';
import { useSaved } from '../../hooks/useSaved';
import { categoryLabels, radius, withAlpha } from '../../theme';
import { Coords, Event, Profile } from '../../types';
import { PRIVATE_AREA_RADIUS_M } from '../../utils/geo';
import { formatDay, formatPrice, formatTimeRange } from '../../utils/format';
import { createThemedStyles, useTheme } from '../../hooks/useTheme';

function directionsUrl(event: Event, to: Coords) {
  const destination = `${to.latitude},${to.longitude}`;
  return Platform.OS === 'ios'
    ? `https://maps.apple.com/?daddr=${destination}&q=${encodeURIComponent(event.venueName)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
}

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { scheme, colors } = useTheme();
  const styles = useStyles();
  const { session } = useAuth();
  const [deleting, setDeleting] = useState(false);
  // Width ÷ height of the flyer once it loads, so posters show whole instead of cropped.
  const [flyerAspect, setFlyerAspect] = useState(4 / 5);
  const [savingGoing, setSavingGoing] = useState(false);
  // The real address of a private event, for its host and their friends.
  const [privateDetails, setPrivateDetails] = useState<PrivateDetails | null>(null);
  const saved = useSaved();
  // Saved events keep a copy on the device, so they still open after the app restarts.
  const event = getEventById(id) ?? saved.getSaved(id);
  const going = useGoing(event ? [event.id] : NO_EVENTS).get(event?.id ?? '') ?? NO_PEOPLE;
  const myId = session?.user.id;
  const isPrivate = event?.addressPrivate === true;

  useEffect(() => {
    if (!isPrivate || !myId) return;
    let active = true;
    getPrivateDetails(id)
      .then((details) => active && setPrivateDetails(details))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id, isPrivate, myId]);

  if (!event) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.body}>This event isn&apos;t available anymore. Go back and pick another one.</Text>
      </View>
    );
  }

  const category = {
    label: categoryLabels[event.category],
    color: colors.categories[event.category],
  };
  const isHost = event.hostId !== undefined && event.hostId === session?.user.id;

  // Private events show an area until the real spot is known.
  const exactSpot = privateDetails ? { latitude: privateDetails.latitude, longitude: privateDetails.longitude } : null;
  const hideSpot = isPrivate && !exactSpot;

  const imGoing = going.some((p) => p.id === myId);
  const isSaved = saved.isSaved(event.id);
  const friendsGoing = going.filter((p) => p.id !== myId);

  const toggleGoing = async () => {
    if (!myId) {
      router.push('/sign-in');
      return;
    }
    setSavingGoing(true);
    try {
      await setGoing(event.id, !imGoing, myId);
    } catch {
      Alert.alert("Couldn't save that", 'Check your connection and try again.');
    } finally {
      setSavingGoing(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert('Delete this event?', 'It will be removed from the map for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await deleteEvent(event.id);
            router.back();
          } catch {
            setDeleting(false);
            Alert.alert("Couldn't delete the event", 'Check your connection and try again.');
          }
        },
      },
    ]);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      {event.imageUrl && (
        <Image
          source={event.imageUrl}
          style={[styles.flyer, { aspectRatio: flyerAspect }]}
          contentFit="contain"
          transition={200}
          accessibilityLabel={`Flyer for ${event.title}`}
          onLoad={(e) => {
            const { width, height } = e.source;
            // Keep very tall or very wide images from taking over the page.
            if (width && height) setFlyerAspect(Math.min(1.8, Math.max(0.6, width / height)));
          }}
        />
      )}

      {/* The small map only exists in the phone app; on the web, "Get directions" still works. */}
      {Platform.OS !== 'web' && (
        <MapView
          // Re-centers once a private event's real spot loads.
          key={exactSpot ? 'exact' : 'area'}
          userInterfaceStyle={scheme}
          style={styles.map}
          initialRegion={{
            ...(exactSpot ?? event),
            latitudeDelta: hideSpot ? 0.03 : 0.01,
            longitudeDelta: hideSpot ? 0.03 : 0.01,
          }}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
        >
          {hideSpot ? (
            <Circle
              center={event}
              radius={PRIVATE_AREA_RADIUS_M}
              strokeColor={withAlpha(category.color, 0.8)}
              fillColor={withAlpha(category.color, 0.15)}
              strokeWidth={2}
            />
          ) : (
            <Marker coordinate={exactSpot ?? event} pinColor={category.color} />
          )}
        </MapView>
      )}

      <View style={styles.section}>
        <View style={styles.tags}>
          <Text style={[styles.category, { color: category.color }]}>{category.label.toUpperCase()}</Text>
          {event.source === 'sample' && <Text style={styles.sampleTag}>Sample event</Text>}
          {event.source === 'ticketmaster' && <Text style={styles.sampleTag}>From Ticketmaster</Text>}
          {event.source === 'seatgeek' && <Text style={styles.sampleTag}>From SeatGeek</Text>}
        </View>
        <Text style={styles.title}>{event.title}</Text>
        <Text style={styles.body}>{event.description}</Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={toggleGoing}
          disabled={savingGoing}
          accessibilityRole="button"
          accessibilityState={{ selected: imGoing, busy: savingGoing }}
          style={({ pressed }) => [
            styles.goingButton,
            styles.actionGrow,
            imGoing
              ? { backgroundColor: category.color, borderColor: category.color }
              : { borderColor: category.color },
            pressed && styles.pressed,
          ]}
        >
          {savingGoing ? (
            <ActivityIndicator color={imGoing ? colors.onCategory : category.color} />
          ) : (
            <>
              <MaterialCommunityIcons
                name={imGoing ? 'check-circle' : 'hand-wave'}
                size={20}
                color={imGoing ? colors.onCategory : category.color}
              />
              <Text style={[styles.goingText, { color: imGoing ? colors.onCategory : category.color }]}>
                {imGoing ? "You're going" : "I'm going"}
              </Text>
            </>
          )}
        </Pressable>
        <Pressable
          onPress={() => saved.toggleSaved(event)}
          accessibilityRole="button"
          accessibilityLabel={isSaved ? 'Remove from saved' : 'Save event'}
          accessibilityState={{ selected: isSaved }}
          style={({ pressed }) => [
            styles.goingButton,
            styles.saveButton,
            isSaved && { backgroundColor: withAlpha(category.color, 0.16) },
            { borderColor: category.color },
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons name={isSaved ? 'heart' : 'heart-outline'} size={20} color={category.color} />
          <Text style={[styles.goingText, { color: category.color }]}>{isSaved ? 'Saved' : 'Save'}</Text>
        </Pressable>
      </View>

      {friendsGoing.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.subheading}>Friends going</Text>
          <View style={styles.people}>
            {friendsGoing.map((person) => (
              <PersonRow key={person.id} profile={person} />
            ))}
          </View>
        </View>
      )}

      <View style={styles.details}>
        <Detail
          label="When"
          value={`${formatDay(event.startTime)}\n${formatTimeRange(event.startTime, event.endTime)}`}
        />
        <Detail
          label="Where"
          value={
            privateDetails
              ? `${event.venueName}\n${privateDetails.address}`
              : isPrivate
                ? `${event.venueName}\nNear ${event.address}`
                : `${event.venueName}\n${event.address}`
          }
        />
        {isPrivate && (
          <Detail
            label="Address"
            value={
              privateDetails
                ? 'Private: only the host and their friends can see it.'
                : "Private. The host's friends on the app can see the exact address."
            }
          />
        )}
        <Detail label="Cost" value={formatPrice(event.price)} />
        {event.ageRestriction && <Detail label="Ages" value={event.ageRestriction} />}
        {event.organizer && <Detail label="Hosted by" value={event.organizer} />}
      </View>

      {event.hostLinks && Object.keys(event.hostLinks).length > 0 && (
        <View style={styles.section}>
          <Text style={styles.subheading}>Find the host</Text>
          <SocialLinkButtons links={event.hostLinks} />
        </View>
      )}

      {!hideSpot && (
        <Pressable
          style={styles.primaryButton}
          onPress={() => Linking.openURL(directionsUrl(event, exactSpot ?? event))}
        >
          <Text style={styles.primaryButtonText}>Get directions</Text>
        </Pressable>
      )}
      {event.ticketUrl && (
        <Pressable style={styles.secondaryButton} onPress={() => Linking.openURL(event.ticketUrl!)}>
          <Text style={styles.secondaryButtonText}>Get tickets</Text>
        </Pressable>
      )}
      {isHost && <Button title="Delete event" variant="danger" busy={deleting} onPress={confirmDelete} />}
    </ScrollView>
  );
}

const NO_EVENTS: string[] = [];
const NO_PEOPLE: Profile[] = [];

function Detail({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  content: {
    padding: 16,
    gap: 16,
  },
  notFound: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  flyer: {
    width: '100%',
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  goingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 50,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1.5,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionGrow: {
    flex: 1,
  },
  saveButton: {
    paddingHorizontal: 18,
  },
  goingText: {
    fontSize: 16,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.7,
  },
  people: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  map: {
    height: 170,
    borderRadius: 14,
  },
  section: {
    gap: 6,
  },
  tags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sampleTag: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  subheading: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  category: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.text,
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
    color: colors.text,
  },
  details: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingHorizontal: 16,
  },
  detailRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailLabel: {
    width: 90,
    fontSize: 15,
    color: colors.textMuted,
  },
  detailValue: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    color: colors.text,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '700',
  },
}));
