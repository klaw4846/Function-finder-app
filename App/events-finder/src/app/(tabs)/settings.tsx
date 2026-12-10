import { SegmentedControl } from '@expo/ui/community/segmented-control';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Section, SettingsRow } from '../../components/FormControls';
import { SocialLinkButtons } from '../../components/SocialLinkButtons';
import { seatgeekEnabled } from '../../data/seatgeekService';
import { ticketmasterEnabled } from '../../data/ticketmasterService';
import { useAuth } from '../../hooks/useAuth';
import { filledLinks } from '../../utils/social';
import { createThemedStyles, ThemePreference, useTheme } from '../../hooks/useTheme';
import { WEB_TAB_BAR_SPACE } from '../../web/webSupport';

const appearanceOptions: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const { colors, preference, setPreference } = useTheme();
  const styles = useStyles();
  const [signingOut, setSigningOut] = useState(false);
  const signedIn = auth.session !== null;
  const linkCount = filledLinks(auth.profile?.links).length;

  // Posting needs an account, so send signed-out people to sign in first.
  const requireAccount = (next: '/create-event' | '/my-events' | '/edit-profile') =>
    router.push(signedIn ? next : { pathname: '/sign-in', params: { next } });

  const signOut = () =>
    Alert.alert('Sign out?', 'You can still browse events without an account.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          await auth.signOut();
          setSigningOut(false);
        },
      },
    ]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, Platform.OS !== 'ios' && { paddingTop: insets.top + 16 + WEB_TAB_BAR_SPACE }]}
    >
      <Text style={styles.title}>Settings</Text>

      {!auth.enabled ? (
        <Section
          title="Account"
          footer="Accounts aren't connected yet. Add your Supabase project details to .env.local (see the README) and restart the app."
        >
          <View style={styles.cardBody}>
            <Text style={styles.body}>Signing in, posting events and social links will appear here once accounts are set up.</Text>
          </View>
        </Section>
      ) : auth.loading ? (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      ) : (
        <>
          <Section
            title="Account"
            footer={signedIn ? undefined : 'Signing in is optional. You can browse events without an account.'}
          >
            {signedIn ? (
              <>
                <View style={styles.cardBody}>
                  <Text style={styles.name}>{auth.profile?.displayName || 'No name yet'}</Text>
                  <Text style={styles.email}>{auth.session?.user.email}</Text>
                </View>
                <SettingsRow title="Edit profile" onPress={() => router.push('/edit-profile')} />
              </>
            ) : (
              <View style={styles.cardBody}>
                <Text style={styles.body}>Sign in to post your own events and share your social media.</Text>
                <Button title="Sign in or create account" onPress={() => router.push('/sign-in')} />
              </View>
            )}
          </Section>

          <Section
            title="Your events"
            footer="Events you post show up on the map for everyone nearby, along with your name and social links."
          >
            <SettingsRow title="Create an event" tint={colors.primary} onPress={() => requireAccount('/create-event')} />
            <SettingsRow title="My events" onPress={() => requireAccount('/my-events')} />
          </Section>

          <Section
            title="Social media"
            footer="People who open your events can tap these to find you."
          >
            {signedIn && linkCount > 0 && (
              <View style={styles.cardBody}>
                <SocialLinkButtons links={auth.profile?.links} />
              </View>
            )}
            <SettingsRow
              title={linkCount > 0 ? 'Edit social links' : 'Link social media accounts'}
              detail={linkCount > 0 ? `${linkCount} linked` : 'Instagram, TikTok, X…'}
              onPress={() => requireAccount('/edit-profile')}
            />
          </Section>

          {signedIn && <Button title="Sign out" variant="danger" busy={signingOut} onPress={signOut} />}
        </>
      )}

      <Section
        title="Appearance"
        footer={preference === 'system' ? "Matches your phone's light or dark mode setting." : undefined}
      >
        <View style={styles.cardBody}>
          <SegmentedControl
            values={appearanceOptions.map((option) => option.label)}
            selectedIndex={appearanceOptions.findIndex((option) => option.value === preference)}
            onChange={(e) => setPreference(appearanceOptions[e.nativeEvent.selectedSegmentIndex].value)}
            accessibilityLabel="Appearance"
            style={styles.segmented}
          />
        </View>
      </Section>

      <Text style={styles.about}>
        {ticketmasterEnabled || seatgeekEnabled
          ? `Event listings from ${[ticketmasterEnabled && 'Ticketmaster', seatgeekEnabled && 'SeatGeek'].filter(Boolean).join(' and ')}, plus events people post in the app.`
          : 'The map also shows made-up sample events, to show how the app works.'}
      </Text>
    </ScrollView>
  );
}

const useStyles = createThemedStyles((colors) => ({
  content: {
    padding: 16,
    gap: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.text,
  },
  loading: {
    paddingVertical: 32,
  },
  cardBody: {
    padding: 16,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  name: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  email: {
    fontSize: 15,
    color: colors.textMuted,
    marginTop: -8,
  },
  segmented: {
    height: 32,
  },
  about: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
  },
}));
