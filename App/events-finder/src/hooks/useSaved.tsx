import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Event } from '../types';

// Saved events live on this device only (no account needed). On phones AsyncStorage is a small
// on-device database; in a web browser it uses localStorage.
const STORAGE_KEY = 'saved-events';

type SavedState = {
  /** Saved events, soonest first. */
  saved: Event[];
  isSaved: (id: string) => boolean;
  /** Saves the event, or un-saves it if it was already saved. */
  toggleSaved: (event: Event) => void;
  /** A saved copy of the event, for when it's no longer in the map's results. */
  getSaved: (id: string) => Event | undefined;
};

const SavedContext = createContext<SavedState | null>(null);

export function SavedEventsProvider({ children }: PropsWithChildren) {
  const [saved, setSaved] = useState<Event[]>([]);

  // Load what was saved last time the app was open.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((json) => {
        if (json) setSaved(JSON.parse(json));
      })
      .catch(() => {});
  }, []);

  const toggleSaved = useCallback((event: Event) => {
    setSaved((current) => {
      const next = current.some((e) => e.id === event.id)
        ? current.filter((e) => e.id !== event.id)
        : [...current, event].sort((a, b) => a.startTime.localeCompare(b.startTime));
      // We store a full copy of each event, so the list still works after the app restarts.
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<SavedState>(() => {
    const byId = new Map(saved.map((e) => [e.id, e]));
    return {
      saved,
      isSaved: (id) => byId.has(id),
      toggleSaved,
      getSaved: (id) => byId.get(id),
    };
  }, [saved, toggleSaved]);

  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>;
}

export function useSaved(): SavedState {
  const value = useContext(SavedContext);
  if (!value) throw new Error('useSaved must be used inside SavedEventsProvider');
  return value;
}
