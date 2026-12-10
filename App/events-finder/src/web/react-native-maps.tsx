/**
 * Web stand-in for react-native-maps, which only runs on iOS and Android.
 * metro.config.js swaps this file in for web builds. The map area shows a
 * short note, and the markers and circles drawn on it are simply skipped,
 * so the event list, filters and details all still work in a browser.
 */
import { forwardRef, PropsWithChildren, useImperativeHandle } from 'react';
import { StyleSheet, Text, View, ViewStyle, StyleProp } from 'react-native';

export type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
export type LongPressEvent = { nativeEvent: { coordinate: { latitude: number; longitude: number } } };

type MapProps = PropsWithChildren<{ style?: StyleProp<ViewStyle>; [key: string]: any }>;

const MapView = forwardRef<{ animateToRegion: (region: Region, ms?: number) => void }, MapProps>(
  function MapView({ style }, ref) {
    // The map screen calls this to move the map; there's nothing to move on the web.
    useImperativeHandle(ref, () => ({ animateToRegion: () => {} }));
    return (
      <View style={[style, styles.placeholder]}>
        <Text style={styles.text}>🗺️ The map is in the phone app. Events are listed below.</Text>
      </View>
    );
  },
);
// Lets `useRef<MapView>` keep working as a type in the screens that use the map.
// eslint-disable-next-line @typescript-eslint/no-redeclare
type MapView = { animateToRegion: (region: Region, ms?: number) => void };

export const Marker = (_props: PropsWithChildren<Record<string, unknown>>) => null;
export const Circle = (_props: Record<string, unknown>) => null;
export default MapView;

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: '#dfe7ef',
    alignItems: 'center',
    // Sits between the search bar at the top and the event list sliding up from the bottom.
    paddingTop: 260,
    paddingHorizontal: 24,
  },
  text: { color: '#4a5562', fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
