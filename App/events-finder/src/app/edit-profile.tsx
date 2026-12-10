import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { Button, ErrorText, TextField } from '../components/FormControls';
import { useAuth } from '../hooks/useAuth';
import { Profile, SocialLinks } from '../types';
import { normalizeUsername, socialPlatformOrder, socialPlatforms } from '../utils/social';
import { createThemedStyles, useTheme } from '../hooks/useTheme';

type AuthSave = ReturnType<typeof useAuth>['saveProfile'];

export default function EditProfileScreen() {
  const auth = useAuth();
  const { colors } = useTheme();
  const styles = useStyles();
  if (!auth.session) return <Redirect href={{ pathname: '/sign-in', params: { next: '/edit-profile' } }} />;
  // Wait for the saved profile, so the form never starts empty and wipes it on save.
  if (!auth.profile) return <ActivityIndicator style={styles.loading} color={colors.primary} />;
  return <ProfileForm profile={auth.profile} save={auth.saveProfile} />;
}

function ProfileForm({ profile, save: saveProfile }: { profile: Profile; save: AuthSave }) {
  const styles = useStyles();
  const [name, setName] = useState(profile.displayName);
  const [links, setLinks] = useState<SocialLinks>(profile.links);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const cleaned: SocialLinks = {};
    for (const platform of socialPlatformOrder) {
      const typed = links[platform]?.trim();
      if (!typed) continue;
      const username = normalizeUsername(typed);
      if (!username) {
        return setError(`That ${socialPlatforms[platform].label} username doesn't look right. Enter just the username, like @yourname.`);
      }
      cleaned[platform] = username;
    }

    setSaving(true);
    try {
      await saveProfile({ displayName: name, links: cleaned });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label="Your name"
          hint="Shown as the host on events you post."
          value={name}
          onChangeText={setName}
          autoComplete="name"
          maxLength={60}
        />

        <Text style={styles.heading}>Social media</Text>
        <Text style={styles.hint}>Enter your username or paste a link to your profile. Leave a field empty to hide it.</Text>
        {socialPlatformOrder.map((platform) => (
          <TextField
            key={platform}
            label={socialPlatforms[platform].label}
            prefix="@"
            placeholder="username"
            value={links[platform] ?? ''}
            onChangeText={(text) => setLinks((current) => ({ ...current, [platform]: text }))}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={100}
          />
        ))}

        {error && <ErrorText>{error}</ErrorText>}
        <Button title="Save" busy={saving} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = createThemedStyles((colors) => ({
  loading: {
    flex: 1,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    marginTop: 8,
  },
  hint: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
    marginTop: -10,
  },
}));
