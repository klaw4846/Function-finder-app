import { supabase } from '../lib/supabase';
import { Profile, SocialLinks } from '../types';
import { socialPlatformOrder } from '../utils/social';

export type ProfileRow = {
  id: string;
  display_name: string | null;
} & Partial<Record<keyof SocialLinks, string | null>>;

export const PROFILE_COLUMNS = 'id, display_name, instagram, tiktok, x, facebook, snapchat';

export function linksFromRow(row: Omit<ProfileRow, 'id'>): SocialLinks {
  const links: SocialLinks = {};
  for (const platform of socialPlatformOrder) {
    const username = row[platform];
    if (username) links[platform] = username;
  }
  return links;
}

export function profileFromRow(row: ProfileRow): Profile {
  return { id: row.id, displayName: row.display_name ?? '', links: linksFromRow(row) };
}

export async function getProfile(userId: string): Promise<Profile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle();
  if (error) throw error;
  return data ? profileFromRow(data) : null;
}

export async function updateProfile(userId: string, changes: { displayName: string; links: SocialLinks }) {
  if (!supabase) throw new Error('Accounts are not set up.');
  const row: Omit<ProfileRow, 'id'> & { updated_at: string } = {
    display_name: changes.displayName.trim() || null,
    updated_at: new Date().toISOString(),
  };
  for (const platform of socialPlatformOrder) row[platform] = changes.links[platform] || null;

  const { data, error } = await supabase.from('profiles').update(row).eq('id', userId).select(PROFILE_COLUMNS).single();
  if (error) throw error;
  return profileFromRow(data);
}
