import { Host, Switch } from '@expo/ui';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Chip } from '../components/CategoryFilter';
import { DateTimeField } from '../components/DateTimeField';
import { FlyerPicker } from '../components/FlyerPicker';
import { Button, ErrorText, FieldRow, TextField } from '../components/FormControls';
import { createEvent, PickedImage } from '../data/eventService';
import { flyerScanEnabled, scanFlyer } from '../data/flyerScanService';
import { importEventFromLink, linkFromText } from '../data/importService';
import { useAuth } from '../hooks/useAuth';
import { categories, categoryLabels } from '../theme';
import { Category, Coords, Price } from '../types';
import { eventTimes, hasEnded, normalizeUrl, parsePrice } from '../utils/eventForm';
import { ImportedEvent } from '../utils/eventImport';
import { formatTimeRange } from '../utils/format';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

/** Details found by importing a link or scanning a flyer. */
type FoundEvent = ImportedEvent & { link?: string; flyer?: PickedImage; category?: Category; ageRestriction?: string };

/** Today at the given hour, used as the form's starting times. */
function todayAt(hour: number) {
  const date = new Date();
  date.setHours(hour, 0, 0, 0);
  return date;
}

export default function CreateEventScreen() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const styles = useStyles();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Category>('party');
  const [description, setDescription] = useState('');
  const [venueName, setVenueName] = useState('');
  const [address, setAddress] = useState('');
  const [day, setDay] = useState(() => todayAt(0));
  const [startTime, setStartTime] = useState(() => todayAt(20));
  const [endTime, setEndTime] = useState(() => todayAt(23));
  const [free, setFree] = useState(true);
  const [privateAddress, setPrivateAddress] = useState(false);
  const [priceFrom, setPriceFrom] = useState('');
  const [priceTo, setPriceTo] = useState('');
  const [ageRestriction, setAgeRestriction] = useState('');
  const [ticketUrl, setTicketUrl] = useState('');
  const [flyer, setFlyer] = useState<PickedImage | null>(null);
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return <Redirect href={{ pathname: '/sign-in', params: { next: '/create-event' } }} />;

  const { start, end } = eventTimes(day, startTime, endTime);

  // Fill the form from an imported link or a scanned flyer. Only fields that were found are changed.
  const fillForm = (found: FoundEvent, from: string) => {
    if (found.title) setTitle(found.title.slice(0, 100));
    if (found.category) setCategory(found.category);
    if (found.description) setDescription(found.description.slice(0, 2000));
    if (found.venueName) setVenueName(found.venueName.slice(0, 100));
    if (found.address) setAddress(found.address.slice(0, 200));
    if (found.start) {
      const startDay = new Date(found.start);
      startDay.setHours(0, 0, 0, 0);
      setDay(startDay);
      setStartTime(found.start);
      setEndTime(found.end ?? new Date(found.start.getTime() + 3 * 3_600_000));
    } else if (found.day) {
      setDay(found.day);
    }
    if (found.price === null) setFree(true);
    else if (found.price) {
      setFree(false);
      setPriceFrom(String(found.price.min));
      setPriceTo(found.price.max !== found.price.min ? String(found.price.max) : '');
    }
    if (found.ageRestriction) setAgeRestriction(found.ageRestriction.slice(0, 20));
    if (found.link && !ticketUrl.trim()) setTicketUrl(found.link);
    if (found.flyer) setFlyer(found.flyer);

    // Point out what still needs a look.
    const todo = [
      !found.start && 'set the start and end times',
      (!found.address || !/\d/.test(found.address)) && 'add the exact address so the pin lands in the right spot',
      !found.flyer && 'add a flyer if you have one',
    ].filter(Boolean);
    setImportNote(`Filled in from ${from}. Check everything before posting${todo.length ? `, and ${todo.join(', ')}` : ''}.`);
  };

  const runImport = async () => {
    setImportError(null);
    setImportNote(null);
    const link = linkFromText(importText);
    if (!link) return setImportError('Paste a link to an event page, like an Eventbrite, Posh or Partiful link.');

    setImporting(true);
    try {
      const found = await importEventFromLink(link);
      fillForm(found, found.siteName ?? 'the link');
    } catch (e) {
      setImportError(e instanceof Error ? e.message : "Couldn't import that link.");
    } finally {
      setImporting(false);
    }
  };

  // Pick a flyer or a screenshot of an event post, attach it as the flyer, and read its details.
  const runScan = async () => {
    setImportError(null);
    setImportNote(null);
    let picked: ImagePicker.ImagePickerAsset | undefined;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
      picked = result.canceled ? undefined : result.assets[0];
    } catch {
      return setImportError("Couldn't open your photos. Check that Events Finder can access them in Settings.");
    }
    if (!picked) return;

    const image = { uri: picked.uri, mimeType: picked.mimeType ?? 'image/jpeg' };
    setScanning(true);
    try {
      const found = await scanFlyer({ ...image, width: picked.width, height: picked.height });
      fillForm({ ...found, flyer: image }, 'the flyer');
    } catch (e) {
      // Keep the image as the flyer even when reading it fails.
      setFlyer(image);
      setImportError(e instanceof Error ? e.message : "Couldn't read that flyer.");
    } finally {
      setScanning(false);
    }
  };

  // The neighborhood shown in place of a private address, like "Sugar House, Salt Lake City".
  const areaNameFor = async (coords: Coords): Promise<string> => {
    try {
      const [place] = await Location.reverseGeocodeAsync(coords);
      const parts = [place?.district, place?.city ?? place?.subregion].filter((part): part is string => Boolean(part));
      return [...new Set(parts)].join(', ') || 'Private address';
    } catch {
      return 'Private address';
    }
  };

  const findAddress = async (): Promise<Coords | null> => {
    try {
      const [match] = await Location.geocodeAsync(address.trim());
      return match ? { latitude: match.latitude, longitude: match.longitude } : null;
    } catch {
      return null;
    }
  };

  const post = async () => {
    setError(null);
    if (!title.trim()) return setError('Give your event a name.');
    if (!venueName.trim()) return setError('Enter the name of the place, like "Lincoln Park" or "My house".');
    if (!address.trim()) return setError('Enter the address, so people can find it on the map.');
    if (hasEnded(end)) return setError('That time has already passed. Pick a later date or time.');

    let price: Price | null = null;
    if (!free) {
      const parsed = parsePrice(priceFrom, priceTo);
      if ('error' in parsed) return setError(parsed.error);
      price = parsed.price;
    }

    const link = normalizeUrl(ticketUrl);
    if (ticketUrl.trim() && !link) return setError('The ticket link should be a web address, like example.com/tickets.');

    setPosting(true);
    try {
      const coords = await findAddress();
      if (!coords) {
        setError(
          Platform.OS === 'android'
            ? "Couldn't find that address. Check it, and make sure location access is on for this app."
            : "Couldn't find that address. Check it and include the city, like \"410 Market St, Chicago\".",
        );
        return;
      }
      const event = await createEvent({
        privateAddress: privateAddress ? { areaName: await areaNameFor(coords) } : undefined,
        title: title.trim(),
        category,
        description: description.trim(),
        venueName: venueName.trim(),
        address: address.trim(),
        coords,
        start,
        end,
        price,
        ageRestriction: ageRestriction.trim() || undefined,
        ticketUrl: link ?? undefined,
        flyer: flyer ?? undefined,
      });
      router.dismiss();
      router.push({ pathname: '/event/[id]', params: { id: event.id } });
      Alert.alert('Event posted', 'People nearby can now see it on the map.');
    } catch (e) {
      setError(e instanceof Error ? `Couldn't post your event: ${e.message}` : "Couldn't post your event. Please try again.");
    } finally {
      setPosting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <TextField
            label="Import from a link (optional)"
            hint="Paste an Eventbrite, Posh or Partiful link and we'll fill in the details."
            value={importText}
            onChangeText={setImportText}
            placeholder="https://posh.vip/e/…"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            onSubmitEditing={runImport}
          />
          <Button title="Import" variant="secondary" busy={importing} disabled={!importText.trim() || scanning} onPress={runImport} />
          {flyerScanEnabled && (
            <>
              <Text style={styles.hint}>
                Saw it on Instagram, TikTok or in a group chat? Screenshot the flyer and scan it instead.
              </Text>
              <Button title="Scan a flyer or screenshot" variant="secondary" busy={scanning} disabled={importing} onPress={runScan} />
            </>
          )}
          {importNote && <Text style={styles.importNote}>{importNote}</Text>}
          {importError && <ErrorText>{importError}</ErrorText>}
        </View>

        <TextField label="Event name" value={title} onChangeText={setTitle} placeholder="Backyard birthday bash" maxLength={100} />

        <View style={styles.group}>
          <Text style={styles.label}>Category</Text>
          <View style={styles.chips}>
            {categories.map((c) => (
              <Chip
                key={c}
                label={categoryLabels[c]}
                active={category === c}
                color={colors.categories[c]}
                onPress={() => setCategory(c)}
              />
            ))}
          </View>
        </View>

        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder="What's happening, what to bring, who it's for…"
          multiline
          maxLength={2000}
        />

        <FlyerPicker value={flyer} onChange={setFlyer} />

        <TextField label="Place" value={venueName} onChangeText={setVenueName} placeholder="Lincoln Park" maxLength={100} />
        <TextField
          label="Address"
          hint="Include the city so it shows up in the right spot on the map."
          value={address}
          onChangeText={setAddress}
          placeholder="2045 N Lincoln Park W, Chicago"
          autoComplete="street-address"
          textContentType="fullStreetAddress"
          maxLength={200}
        />

        <View style={styles.card}>
          <FieldRow label="Private address">
            <Host matchContents>
              <Switch value={privateAddress} onValueChange={setPrivateAddress} />
            </Host>
          </FieldRow>
          <Text style={styles.hint}>
            {privateAddress
              ? 'The map shows only the general area and the neighborhood name. Your friends on the app see the exact address.'
              : 'Turn on for house parties, so strangers only see the general area.'}
          </Text>
        </View>

        <View style={styles.card}>
          <DateTimeField label="Date" mode="date" value={day} onChange={setDay} minimumDate={todayAt(0)} />
          <DateTimeField label="Starts" mode="time" value={startTime} onChange={setStartTime} />
          <DateTimeField label="Ends" mode="time" value={endTime} onChange={setEndTime} />
          <Text style={styles.hint}>{formatTimeRange(start.toISOString(), end.toISOString())}</Text>
        </View>

        <View style={styles.card}>
          <FieldRow label="Free event">
            <Host matchContents>
              <Switch value={free} onValueChange={setFree} />
            </Host>
          </FieldRow>
          {!free && (
            <View style={styles.priceRow}>
              <View style={styles.priceField}>
                <TextField label="Price" prefix="$" value={priceFrom} onChangeText={setPriceFrom} keyboardType="decimal-pad" placeholder="15" />
              </View>
              <View style={styles.priceField}>
                <TextField label="Up to (optional)" prefix="$" value={priceTo} onChangeText={setPriceTo} keyboardType="decimal-pad" placeholder="30" />
              </View>
            </View>
          )}
        </View>

        <TextField label="Age limit (optional)" value={ageRestriction} onChangeText={setAgeRestriction} placeholder="21+" maxLength={20} />
        <TextField
          label="Ticket or RSVP link (optional)"
          value={ticketUrl}
          onChangeText={setTicketUrl}
          placeholder="example.com/tickets"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={500}
        />

        <Text style={styles.hint}>
          Your event will be public. It shows your name and social links as the host.
        </Text>
        {error && <ErrorText>{error}</ErrorText>}
        <Button title="Post event" busy={posting} onPress={post} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = createThemedStyles((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 18,
  },
  group: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  priceRow: {
    flexDirection: 'row',
    gap: 12,
    paddingBottom: 8,
  },
  priceField: {
    flex: 1,
  },
  importNote: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.accent,
    fontWeight: '600',
    paddingBottom: 8,
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
    paddingBottom: 4,
  },
}));
