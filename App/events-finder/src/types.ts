export type Category = 'party' | 'music' | 'food' | 'sports' | 'arts' | 'other';

export type Price = {
  min: number;
  max: number;
  currency: string;
};

/** Where an event came from. */
export type EventSource = 'sample' | 'posted' | 'ticketmaster' | 'seatgeek';

export type Event = {
  id: string;
  source: EventSource;
  title: string;
  category: Category;
  description: string;
  venueName: string;
  address: string;
  latitude: number;
  longitude: number;
  startTime: string; // ISO 8601
  endTime: string; // ISO 8601
  /** null means free; left out when the price isn't known (common for ticket-site events). */
  price?: Price | null;
  ageRestriction?: string;
  organizer?: string;
  ticketUrl?: string;
  /** Flyer or poster for the event, when there is one. */
  imageUrl?: string;
  /**
   * Hides the exact address (house parties): the event's location is a nearby spot and `address`
   * names the neighborhood. The host and their friends can load the real address.
   */
  addressPrivate?: boolean;
  /** Set for events people posted in the app. */
  hostId?: string;
  hostLinks?: SocialLinks;
};

export type SocialPlatform = 'instagram' | 'tiktok' | 'x' | 'facebook' | 'snapchat';

/** Usernames on each platform, without the "@". */
export type SocialLinks = Partial<Record<SocialPlatform, string>>;

export type Profile = {
  id: string;
  displayName: string;
  links: SocialLinks;
};

export type Coords = {
  latitude: number;
  longitude: number;
};
