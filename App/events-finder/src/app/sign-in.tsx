import { Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text } from 'react-native';
import { Button, ErrorText, TextField } from '../components/FormControls';
import { useAuth } from '../hooks/useAuth';
import { createThemedStyles } from '../hooks/useTheme';

const MIN_PASSWORD_LENGTH = 6;

export default function SignInScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const auth = useAuth();
  const styles = useStyles();
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const signingUp = mode === 'sign-up';

  const finish = () => {
    if (next) router.replace(next as Href);
    else router.back();
  };

  const submit = async () => {
    setError(null);
    setNotice(null);
    if (!email.includes('@')) return setError('Enter your email address.');
    if (password.length < MIN_PASSWORD_LENGTH) {
      return setError(`Your password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
    }
    if (signingUp && !name.trim()) return setError('Enter the name people will see on your events.');

    setBusy(true);
    try {
      if (signingUp) {
        const { needsEmailConfirmation } = await auth.signUp(email, password, name);
        if (needsEmailConfirmation) {
          setMode('sign-in');
          setNotice(`We sent a confirmation link to ${email.trim()}. Open it, then come back and sign in.`);
          return;
        }
      } else {
        await auth.signIn(email, password);
      }
      finish();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.heading}>{signingUp ? 'Create your account' : 'Welcome back'}</Text>
        <Text style={styles.body}>
          {signingUp
            ? 'An account lets you post events and share your social media.'
            : 'Sign in to post events and manage your profile.'}
        </Text>

        {signingUp && (
          <TextField
            label="Your name"
            hint="Shown as the host on events you post."
            value={name}
            onChangeText={setName}
            autoComplete="name"
            textContentType="name"
            maxLength={60}
          />
        )}
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <TextField
          label="Password"
          hint={signingUp ? `At least ${MIN_PASSWORD_LENGTH} characters.` : undefined}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={signingUp ? 'new-password' : 'current-password'}
          textContentType={signingUp ? 'newPassword' : 'password'}
          onSubmitEditing={submit}
          returnKeyType="go"
        />

        {error && <ErrorText>{error}</ErrorText>}
        {notice && <Text style={styles.notice}>{notice}</Text>}

        <Button title={signingUp ? 'Create account' : 'Sign in'} busy={busy} onPress={submit} />
        <Pressable
          onPress={() => {
            setMode(signingUp ? 'sign-in' : 'sign-up');
            setError(null);
          }}
          accessibilityRole="button"
          style={styles.switch}
        >
          <Text style={styles.switchText}>
            {signingUp ? 'Already have an account? Sign in' : 'New here? Create an account'}
          </Text>
        </Pressable>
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
    padding: 20,
    gap: 16,
  },
  heading: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.text,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.textMuted,
    marginTop: -8,
  },
  notice: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 12,
  },
  switch: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  switchText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.primary,
  },
}));
