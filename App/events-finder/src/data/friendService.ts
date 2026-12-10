import { supabase } from '../lib/supabase';
import { Profile } from '../types';
import { socialPlatformOrder } from '../utils/social';
import { PROFILE_COLUMNS, profileFromRow, ProfileRow } from './profileService';

// Friends and "going" are stored in Supabase (see supabase/schema.sql).
// The database only lets people see who's going if it's themselves or an accepted friend.

const changeListeners = new Set<() => void>();

/** Screens subscribe here so they refresh after friend requests or "going" changes. */
export function onFriendsChanged(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

const notifyChanged = () => changeListeners.forEach((listener) => listener());

function requireClient() {
  if (!supabase) throw new Error('Accounts are not set up.');
  return supabase;
}

export type FriendLists = {
  friends: Profile[];
  /** Requests other people sent you. */
  incoming: Profile[];
  /** Requests you sent that haven't been accepted yet. */
  outgoing: Profile[];
};

type FriendshipRow = {
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted';
  requester: ProfileRow | null;
  addressee: ProfileRow | null;
};

const byName = (a: Profile, b: Profile) => a.displayName.localeCompare(b.displayName);

export async function getFriendLists(myId: string): Promise<FriendLists> {
  const client = requireClient();
  const { data, error } = await client
    .from('friendships')
    .select(
      `requester_id, addressee_id, status,
       requester:profiles!friendships_requester_id_fkey(${PROFILE_COLUMNS}),
       addressee:profiles!friendships_addressee_id_fkey(${PROFILE_COLUMNS})`,
    );
  if (error) throw error;

  const lists: FriendLists = { friends: [], incoming: [], outgoing: [] };
  for (const row of data as unknown as FriendshipRow[]) {
    const iAsked = row.requester_id === myId;
    const other = iAsked ? row.addressee : row.requester;
    if (!other) continue;
    const profile = profileFromRow(other);
    if (row.status === 'accepted') lists.friends.push(profile);
    else (iAsked ? lists.outgoing : lists.incoming).push(profile);
  }
  lists.friends.sort(byName);
  lists.incoming.sort(byName);
  lists.outgoing.sort(byName);
  return lists;
}

/**
 * Finds people by name or by any social media username on their profile,
 * so "@sam.parties" finds whoever linked that Instagram.
 */
export async function searchPeople(query: string, myId: string): Promise<Profile[]> {
  const client = requireClient();
  // Characters that would break the search filter, plus a leading "@".
  const term = query.trim().replace(/^@/, '').replace(/[,()%*\\"]/g, '');
  if (term.length < 2) return [];
  const pattern = `%${term}%`;
  const filters = ['display_name', ...socialPlatformOrder].map((column) => `${column}.ilike.${pattern}`).join(',');
  const { data, error } = await client
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .or(filters)
    .neq('id', myId)
    .limit(20);
  if (error) throw error;
  return (data as ProfileRow[]).map(profileFromRow).sort(byName);
}

export async function sendFriendRequest(userId: string) {
  const { error } = await requireClient().from('friendships').insert({ addressee_id: userId });
  if (error) throw error;
  notifyChanged();
}

export async function acceptFriendRequest(fromUserId: string, myId: string) {
  const { error } = await requireClient()
    .from('friendships')
    .update({ status: 'accepted' })
    .eq('requester_id', fromUserId)
    .eq('addressee_id', myId);
  if (error) throw error;
  notifyChanged();
}

/** Unfriends, declines a request, or cancels one you sent. */
export async function removeFriendship(userId: string, myId: string) {
  const { error } = await requireClient()
    .from('friendships')
    .delete()
    .or(
      `and(requester_id.eq.${myId},addressee_id.eq.${userId}),and(requester_id.eq.${userId},addressee_id.eq.${myId})`,
    );
  if (error) throw error;
  notifyChanged();
}

/** For each event, the people going that you're allowed to see: you and your friends. */
export async function getGoing(eventIds: string[]): Promise<Map<string, Profile[]>> {
  const going = new Map<string, Profile[]>();
  if (!supabase || eventIds.length === 0) return going;
  const { data, error } = await supabase
    .from('event_going')
    .select(`event_id, user:profiles(${PROFILE_COLUMNS})`)
    .in('event_id', eventIds);
  if (error) throw error;
  for (const row of data as unknown as { event_id: string; user: ProfileRow | null }[]) {
    if (!row.user) continue;
    const list = going.get(row.event_id) ?? [];
    list.push(profileFromRow(row.user));
    going.set(row.event_id, list);
  }
  return going;
}

export async function setGoing(eventId: string, isGoing: boolean, myId: string) {
  const client = requireClient();
  const { error } = isGoing
    ? await client.from('event_going').upsert({ event_id: eventId }, { ignoreDuplicates: true })
    : await client.from('event_going').delete().eq('event_id', eventId).eq('user_id', myId);
  if (error) throw error;
  notifyChanged();
}
