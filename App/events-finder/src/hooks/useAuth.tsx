import type { Session } from '@supabase/supabase-js';
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getProfile, updateProfile } from '../data/profileService';
import { supabase } from '../lib/supabase';
import { Profile, SocialLinks } from '../types';

type SignUpResult = { needsEmailConfirmation: boolean };

type AuthState = {
  /** False when no Supabase project is configured; the account features are hidden then. */
  enabled: boolean;
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  saveProfile: (changes: { displayName: string; links: SocialLinks }) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(supabase !== null);
  const userId = session?.user.id;

  useEffect(() => {
    if (!supabase) return;
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .finally(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    getProfile(userId)
      .then((result) => active && setProfile(result))
      .catch(() => active && setProfile(null));
    return () => {
      active = false;
      setProfile(null);
    };
  }, [userId]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Accounts are not set up.');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName: string) => {
    if (!supabase) throw new Error('Accounts are not set up.');
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: displayName.trim() } },
    });
    if (error) throw error;
    // When "Confirm email" is on in Supabase, there's no session until the link is clicked.
    return { needsEmailConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
  }, []);

  const saveProfile = useCallback(
    async (changes: { displayName: string; links: SocialLinks }) => {
      if (!userId) throw new Error('Sign in to edit your profile.');
      setProfile(await updateProfile(userId, changes));
    },
    [userId],
  );

  const value = useMemo(
    () => ({ enabled: supabase !== null, loading, session, profile, signIn, signUp, signOut, saveProfile }),
    [loading, session, profile, signIn, signUp, signOut, saveProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>.');
  return auth;
}
