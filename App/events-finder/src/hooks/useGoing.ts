import { useEffect, useMemo, useState } from 'react';
import { getGoing, onFriendsChanged } from '../data/friendService';
import { Profile } from '../types';
import { useAuth } from './useAuth';

/**
 * Who's going to each of these events, among you and your friends.
 * Empty when signed out. Refreshes after anyone changes "going" or friends in the app.
 */
export function useGoing(eventIds: string[]): Map<string, Profile[]> {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [loaded, setLoaded] = useState<{ key: string; going: Map<string, Profile[]> } | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  // One string, so a new array with the same events doesn't trigger a reload.
  const key = useMemo(() => [...eventIds].sort().join('|'), [eventIds]);

  useEffect(() => onFriendsChanged(() => setRefreshCount((n) => n + 1)), []);

  useEffect(() => {
    if (!userId || !key) return;
    let active = true;
    getGoing(key.split('|'))
      .then((going) => active && setLoaded({ key: `${userId}:${key}`, going }))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId, key, refreshCount]);

  // Ignore results for a different set of events or a different account.
  return loaded && loaded.key === `${userId}:${key}` ? loaded.going : EMPTY;
}

const EMPTY = new Map<string, Profile[]>();

