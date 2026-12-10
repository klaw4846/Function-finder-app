import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, LongPressEvent, Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SafeAreaView } from 'react-native-screens/experimental';
import { CategoryFilter } from '../../components/CategoryFilter';
import { COLLAPSED_HEIGHT, DraggableSheet, SheetSnap } from '../../components/DraggableSheet';
import { EventCard } from '../../components/EventCard';
import { EventList } from '../../components/EventList';
import { EventPin } from '../../components/EventPin';
import { SearchBar } from '../../components/SearchBar';
import { getEventsNear, onEventsChanged } from '../../data/eventService';
import { useAuth } from '../../hooks/useAuth';
import { useGoing } from '../../hooks/useGoing';
import { useUserLocation } from '../../hooks/useUserLocation';
import { Category, Coords, Event } from '../../types';
import { goingSummary, isFreeEvent } from '../../utils/format';
import { distanceKm, formatDistance, PRIVATE_AREA_RADIUS_M } from '../../utils/geo';
import { radius, withAlpha } from '../../theme';
import { geocodeOnWeb, WEB_TAB_BAR_SPACE } from '../../web/webSupport';
import { createThemedStyles, useTheme } from '../../hooks/useTheme';

const SEARCH_RADIUS_KM = 8;
// The search-area circle shows briefly after the map moves to a new area, then fades out.
const CIRCLE_SHOW_MS = 1500;
const CIRCLE_FADE_STEP_MS = 40;
const UNITED_STATES: Region = { latitude: 39.8, longitude: -98.6, latitudeDelta: 40, longitudeDelta: 40 };

// Google Maps (Android) version of hiding the map's own place icons.
const HIDE_PLACES_ANDROID = [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }];

const regionAround = (coords: Coords): Region => ({ ...coords, latitudeDelta: 0.2, longitudeDelta: 0.2 });

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { scheme, colors } = useTheme();
  const styles = useStyles();
  const mapRef = useRef<MapView>(null);
  const location = useUserLocation();

  // A searched place takes priority; otherwise the map follows the user's own position.
  const [searched, setSearched] = useState<{ coords: Coords; label: string } | null>(null);
  const [loaded, setLoaded] = useState<{ center: Coords; events: Event[]; includesSamples: boolean } | null>(null);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [freeOnly, setFreeOnly] = useState(false);
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('half');
  // Bottom of the search bar and filters, so the expanded sheet stops just below them.
  const [overlayBottom, setOverlayBottom] = useState(0);
  // The tab bar's height, measured as the gap between the screen and its safe area.
  const [screenHeight, setScreenHeight] = useState(0);
  const [safeHeight, setSafeHeight] = useState(0);
  const bottomInset = screenHeight && safeHeight ? Math.max(0, screenHeight - safeHeight) : 0;
  // Bumped when someone posts or deletes an event, so the current area reloads.
  const [refreshCount, setRefreshCount] = useState(0);

  const center = searched?.coords ?? location.coords;
  const placeLabel = searched?.label ?? 'you';
  const loadingEvents = center !== null && loaded?.center !== center;

  // Restart the circle whenever the area changes, then step its opacity down to zero.
  const [circleCenter, setCircleCenter] = useState(center);
  const [circleOpacity, setCircleOpacity] = useState(center ? 1 : 0);
  if (center !== circleCenter) {
    setCircleCenter(center);
    setCircleOpacity(center ? 1 : 0);
  }
  useEffect(() => {
    if (circleOpacity <= 0) return;
    const timer = setTimeout(
      () => setCircleOpacity((o) => Math.max(0, Math.round((o - 0.1) * 10) / 10)),
      circleOpacity === 1 ? CIRCLE_SHOW_MS : CIRCLE_FADE_STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [circleOpacity, circleCenter]);

  useEffect(() => onEventsChanged(() => setRefreshCount((n) => n + 1)), []);

  // Whenever the area changes, move the map there.
  useEffect(() => {
    if (center) mapRef.current?.animateToRegion(regionAround(center), 600);
  }, [center]);

  // Load the area's events, and reload them after posts or deletes.
  useEffect(() => {
    if (!center) return;
    let cancelled = false;
    getEventsNear(center, SEARCH_RADIUS_KM)
      .then((result) => {
        if (cancelled) return;
        setLoaded({ center, events: result.events, includesSamples: result.includesSamples });
        if (result.ticketSitesFailed && result.postedFailed) setMessage("Couldn't load events. Check your connection.");
        else if (result.ticketSitesFailed) setMessage("Couldn't reach a ticket site, so some events may be missing.");
        else if (result.postedFailed) setMessage("Couldn't load events people posted. Showing the rest.");
      })
      .catch(() => {
        if (cancelled) return;
        setLoaded({ center, events: [], includesSamples: false });
        setMessage("Couldn't load events. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [center, refreshCount]);

  const visibleEvents = useMemo(
    () =>
      (loaded?.events ?? []).filter(
        (e) => (!category || e.category === category) && (!freeOnly || isFreeEvent(e.price)),
      ),
    [loaded, category, freeOnly],
  );
  const selected = visibleEvents.find((e) => e.id === selectedId);

  const myId = useAuth().session?.user.id;
  const eventIds = useMemo(() => (loaded?.events ?? []).map((e) => e.id), [loaded]);
  const going = useGoing(eventIds);

  const search = async (query: string) => {
    setSearching(true);
    setMessage(null);
    try {
      // Browsers don't have the phone's built-in place lookup, so the web version uses OpenStreetMap.
      const [match] = Platform.OS === 'web' ? [await geocodeOnWeb(query)] : await Location.geocodeAsync(query);
      if (match) {
        setSearched({ coords: { latitude: match.latitude, longitude: match.longitude }, label: query });
      } else {
        setMessage(`Couldn't find "${query}". Try a city name or zip code.`);
      }
    } catch {
      setMessage(
        Platform.OS === 'android' && location.status !== 'granted'
          ? 'Search on Android needs location access. Turn it on in Settings.'
          : "Couldn't search right now. Check your connection and try again.",
      );
    } finally {
      setSearching(false);
    }
  };

  // Press and hold anywhere on the map to look for events around that spot.
  const searchHere = async (e: LongPressEvent) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const coords = { latitude: e.nativeEvent.coordinate.latitude, longitude: e.nativeEvent.coordinate.longitude };
    setMessage(null);
    setSelectedId(null);
    setSearched({ coords, label: 'this spot' });
    setSheetSnap('half');

    // Name the area once we know it. Keeping the same coords means the events don't reload.
    try {
      const [place] = await Location.reverseGeocodeAsync(coords);
      const name = place?.city ?? place?.district ?? place?.subregion;
      if (name) setSearched((prev) => (prev?.coords === coords ? { coords, label: name } : prev));
    } catch {
      // "this spot" is fine when the name can't be looked up.
    }
  };

  const goToMyLocation = async () => {
    setMessage(null);
    setSearched(null);
    const coords = await location.locate();
    if (!coords) setMessage('Location is off. Turn it on in Settings, or search for a city above.');
  };

  // Tapping a pin tucks the list away to make room for the event's card; opening the list again clears it.
  const selectEvent = (id: string) => {
    setSelectedId(id);
    setSheetSnap('collapsed');
  };
  const changeSheetSnap = (snap: SheetSnap) => {
    setSheetSnap(snap);
    if (snap !== 'collapsed') setSelectedId(null);
  };

  const openEvent = (event: Event) => router.push({ pathname: '/event/[id]', params: { id: event.id } });
  const distanceTo = (event: Event) => (center ? formatDistance(distanceKm(center, event)) : undefined);

  let status = message;
  if (!status && !center) {
    if (location.status === 'loading') status = 'Finding your location…';
    else if (Platform.OS === 'web') status = 'Search for a city or zip code to see events there.';
    else status = 'Search for a city, or press and hold on the map to see events there.';
  }

  const eventCount = `${visibleEvents.length} ${visibleEvents.length === 1 ? 'event' : 'events'}`;

  return (
    <View style={styles.screen} onLayout={(e) => setScreenHeight(e.nativeEvent.layout.height)}>
      <SafeAreaView edges={{ bottom: true }} style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.fill} onLayout={(e) => setSafeHeight(e.nativeEvent.layout.height)} />
      </SafeAreaView>

      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={UNITED_STATES}
        showsUserLocation={location.status === 'granted'}
        userInterfaceStyle={scheme}
        // Hide the map's own shop and restaurant icons so the event pins stand out.
        showsPointsOfInterests={false}
        customMapStyle={HIDE_PLACES_ANDROID}
        onPress={(e) => e.nativeEvent.action !== 'marker-press' && setSelectedId(null)}
        onLongPress={searchHere}
      >
        {center && circleOpacity > 0 && (
          <Circle
            center={center}
            radius={SEARCH_RADIUS_KM * 1000}
            strokeColor={withAlpha(colors.primary, 0.5 * circleOpacity)}
            fillColor={withAlpha(colors.primary, 0.06 * circleOpacity)}
            strokeWidth={1.5}
          />
        )}
        {/* Private addresses show as an area, with the pin in roughly the middle. */}
        {visibleEvents
          .filter((event) => event.addressPrivate)
          .map((event) => (
            <Circle
              key={`area-${event.id}`}
              center={event}
              radius={PRIVATE_AREA_RADIUS_M}
              strokeColor={withAlpha(colors.categories[event.category], 0.5)}
              fillColor={withAlpha(colors.categories[event.category], 0.1)}
              strokeWidth={1}
            />
          ))}
        {visibleEvents.map((event) => (
          <EventPin
            key={event.id}
            event={event}
            selected={event.id === selectedId}
            onPress={() => selectEvent(event.id)}
          />
        ))}
      </MapView>

      <View
        style={[styles.topOverlay, { paddingTop: insets.top + 8 + WEB_TAB_BAR_SPACE }]}
        onLayout={(e) => setOverlayBottom(e.nativeEvent.layout.height)}
      >
        <SearchBar onSearch={search} onUseMyLocation={goToMyLocation} searching={searching} />
        <CategoryFilter
          selected={category}
          onSelect={setCategory}
          freeOnly={freeOnly}
          onToggleFree={() => setFreeOnly((v) => !v)}
        />
        {status && (
          <View style={styles.status}>
            <Text style={styles.statusText}>{status}</Text>
          </View>
        )}
      </View>

      {/* The sheet runs under the tab bar so the map doesn't peek out below the list. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {selected && (
          <View style={[styles.selectedCard, { bottom: bottomInset + COLLAPSED_HEIGHT + 12 }]}>
            <EventCard
              event={selected}
              distance={distanceTo(selected)}
              onPress={() => openEvent(selected)}
              going={goingSummary(going.get(selected.id) ?? [], myId)}
            />
          </View>
        )}
        <DraggableSheet
          snap={sheetSnap}
          onSnapChange={changeSheetSnap}
          topLimit={overlayBottom + 8}
          bottomInset={bottomInset}
          header={
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleRow}>
                <Text style={styles.sheetTitle}>
                  {loadingEvents ? 'Loading…' : center ? eventCount : 'Events'}
                </Text>
                {center && !loadingEvents && (
                  <Text style={styles.sheetSubtitle} numberOfLines={1}>
                    near {placeLabel}
                  </Text>
                )}
              </View>
              {loaded?.includesSamples && <Text style={styles.sampleTag}>Includes samples</Text>}
            </View>
          }
        >
          {(hiddenHeight) => (
            <EventList
              events={center ? visibleEvents : []}
              center={center}
              onSelect={openEvent}
              emptyMessage={center ? 'No events match these filters.' : 'Pick an area to see events.'}
              bottomInset={hiddenHeight}
              going={going}
              myId={myId}
            />
          )}
        </DraggableSheet>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    gap: 8,
    zIndex: 1,
  },
  status: {
    alignSelf: 'flex-start',
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statusText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  fill: {
    flex: 1,
  },
  selectedCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 1,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexShrink: 1,
  },
  sheetTitle: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
    color: colors.text,
  },
  sheetSubtitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textMuted,
    flexShrink: 1,
  },
  sampleTag: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accent,
    borderWidth: 1,
    borderColor: colors.accent,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
}));
