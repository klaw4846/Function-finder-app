# Events Finder

A React Native (Expo) app that shows parties and events near you on a map, with a short description, cost, and start/end times for each one.

The map shows events people post in the app, plus made-up sample events placed around whatever area you're looking at, so the map always has something on it.

## Try it on the web

Live site: https://klaw4846.github.io/Function-finder-app/

The web version is built and published to GitHub Pages by `.github/workflows/deploy-pages.yml` on every push to `main`. The map only appears in the phone app; on the web, events show as a list.

## Run it

1. Install the **Expo Go** app on your phone (App Store / Google Play).
2. In this folder, run:
   ```
   npm start
   ```
3. Scan the QR code. On iPhone, use the Camera app; on Android, scan it from inside Expo Go. Your phone and computer need to be on the same Wi-Fi.

## Features

- Map centered on your location, with one pin per event, colored by category
- Search any city or zip code
- Filter by category (Party, Music, Food & Drink, Sports, Arts, Other) or show free events only
- Tap a pin for a summary card, or tap any event for full details: description, date, time, venue, cost, age limit, host
- "Get directions" opens Apple Maps (iPhone) or Google Maps (Android)
- **Settings tab:** optionally sign in or create an account (email + password)
- **Create an event** that appears on everyone's map, and manage it from **My events**
- **Social media links** (Instagram, TikTok, X, Facebook, Snapchat) on your profile, shown on the events you host
- **Saved events:** tap ♡ Save on any event to keep it in the **Saved** tab (stored on your device)

## Set up accounts (Supabase)

Accounts and posted events are stored in a free [Supabase](https://supabase.com) project. Without it, the app still runs but only shows sample events.

1. Create a project at supabase.com.
2. Open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, and press **Run**.
3. Copy `.env.example` to `.env.local` and fill in the **Project URL** and **anon public key** from **Project Settings → API**.
4. Restart `npm start`.

By default Supabase asks new users to confirm their email. To skip that while testing, turn off **Authentication → Sign In / Providers → Email → Confirm email**.

## Project layout

```
src/
  app/                  screens (Expo Router: every file is a screen)
    _layout.tsx         navigation stack
    (tabs)/_layout.tsx  Map and Settings tabs
    (tabs)/index.tsx    map + search + filters + list
    (tabs)/settings.tsx account, your events, social links
    event/[id].tsx      event details
    sign-in.tsx         sign in / create account
    create-event.tsx    post an event
    my-events.tsx       events you've posted
    edit-profile.tsx    name + social links
  components/           SearchBar, CategoryFilter, EventCard, EventList, form controls
  data/
    sampleEvents.ts     the made-up events
    eventService.ts     where the app gets events from (samples + Supabase)
    profileService.ts   profiles and social links
  hooks/                useUserLocation, useAuth (sign-in state)
  lib/supabase.ts       Supabase connection
  utils/                distance, formatting, social links, form parsing
  types.ts              Event, Profile and SocialLinks types
supabase/schema.sql     database tables and access rules
```

## Connecting real events later

All event data comes through `getEventsNear(center, radiusKm)` in `src/data/eventService.ts`. To add another source (for example, the free Ticketmaster Discovery API), change that function to fetch from the API and convert each result into an `Event` (see `src/types.ts`). The screens don't need to change.

## Checks

```
npm test            # unit tests
npm run typecheck   # TypeScript
npx expo lint       # lint
```
