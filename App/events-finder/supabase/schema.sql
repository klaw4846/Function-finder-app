-- Database setup for Events Finder.
-- Paste this whole file into Supabase → SQL Editor → New query, then press Run.
-- It's safe to run again: it only creates what doesn't exist yet.

-- Profiles: one row per account, holding the public name and social links.
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  instagram text check (char_length(instagram) <= 100),
  tiktok text check (char_length(tiktok) <= 100),
  x text check (char_length(x) <= 100),
  facebook text check (char_length(facebook) <= 100),
  snapchat text check (char_length(snapchat) <= 100),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Profiles are visible to everyone" on public.profiles;
create policy "Profiles are visible to everyone" on public.profiles
  for select using (true);

drop policy if exists "People can edit their own profile" on public.profiles;
create policy "People can edit their own profile" on public.profiles
  for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Create a profile automatically whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Events that people post from the app.
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  category text not null check (category in ('party', 'music', 'food', 'sports', 'arts', 'other')),
  description text not null default '' check (char_length(description) <= 2000),
  venue_name text not null check (char_length(venue_name) between 1 and 100),
  address text not null check (char_length(address) between 1 and 200),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  start_time timestamptz not null,
  end_time timestamptz not null,
  price_min numeric check (price_min >= 0), -- both null means free
  price_max numeric check (price_max >= price_min),
  age_restriction text check (char_length(age_restriction) <= 20),
  ticket_url text check (char_length(ticket_url) <= 500),
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

create index if not exists events_location_idx on public.events (latitude, longitude);
create index if not exists events_end_time_idx on public.events (end_time);
create index if not exists events_host_idx on public.events (host_id);

alter table public.events enable row level security;

drop policy if exists "Events are visible to everyone" on public.events;
create policy "Events are visible to everyone" on public.events
  for select using (true);

drop policy if exists "Signed-in people can post events" on public.events;
create policy "Signed-in people can post events" on public.events
  for insert to authenticated with check ((select auth.uid()) = host_id);

drop policy if exists "Hosts can edit their events" on public.events;
create policy "Hosts can edit their events" on public.events
  for update to authenticated
  using ((select auth.uid()) = host_id) with check ((select auth.uid()) = host_id);

drop policy if exists "Hosts can delete their events" on public.events;
create policy "Hosts can delete their events" on public.events
  for delete to authenticated using ((select auth.uid()) = host_id);

-- Flyers and posters for posted events.
alter table public.events add column if not exists image_url text check (char_length(image_url) <= 500);

-- Images live in a public "event-flyers" storage bucket, in a folder named after the uploader's account id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-flyers', 'event-flyers', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

drop policy if exists "Signed-in people can upload flyers to their folder" on storage.objects;
create policy "Signed-in people can upload flyers to their folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'event-flyers' and (storage.foldername(name))[1] = (select auth.uid()::text));

drop policy if exists "People can delete their own flyers" on storage.objects;
create policy "People can delete their own flyers" on storage.objects
  for delete to authenticated
  using (bucket_id = 'event-flyers' and (storage.foldername(name))[1] = (select auth.uid()::text));

-- Friends: one row per pair. It starts as a request and becomes a friendship when the other person accepts.
create table if not exists public.friendships (
  requester_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

-- Only one row per pair, whichever person asked first.
create unique index if not exists friendships_pair_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_addressee_idx on public.friendships (addressee_id);

alter table public.friendships enable row level security;

drop policy if exists "People can see their own friendships" on public.friendships;
create policy "People can see their own friendships" on public.friendships
  for select to authenticated using ((select auth.uid()) in (requester_id, addressee_id));

drop policy if exists "People can send friend requests" on public.friendships;
create policy "People can send friend requests" on public.friendships
  for insert to authenticated with check ((select auth.uid()) = requester_id and status = 'pending');

drop policy if exists "People can accept requests sent to them" on public.friendships;
create policy "People can accept requests sent to them" on public.friendships
  for update to authenticated
  using ((select auth.uid()) = addressee_id) with check ((select auth.uid()) = addressee_id and status = 'accepted');

drop policy if exists "Either person can remove a friendship" on public.friendships;
create policy "Either person can remove a friendship" on public.friendships
  for delete to authenticated using ((select auth.uid()) in (requester_id, addressee_id));

-- Accepting may only change the status, never who the friendship is between.
revoke update on public.friendships from authenticated;
grant update (status) on public.friendships to authenticated;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = a and f.addressee_id = b) or (f.requester_id = b and f.addressee_id = a))
  );
$$;

-- Who's going to which event. event_id is text so sample events work too.
-- Only you and your friends can see that you're going.
create table if not exists public.event_going (
  event_id text not null check (char_length(event_id) <= 200),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index if not exists event_going_user_idx on public.event_going (user_id);

alter table public.event_going enable row level security;

drop policy if exists "You and your friends can see who's going" on public.event_going;
create policy "You and your friends can see who's going" on public.event_going
  for select to authenticated
  using (user_id = (select auth.uid()) or public.are_friends((select auth.uid()), user_id));

drop policy if exists "People can mark themselves as going" on public.event_going;
create policy "People can mark themselves as going" on public.event_going
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "People can change their mind" on public.event_going;
create policy "People can change their mind" on public.event_going
  for delete to authenticated using (user_id = (select auth.uid()));

-- Private addresses (house parties). The public event row holds only a nearby spot and the
-- neighborhood name; the exact address lives here, readable only by the host and the host's friends.
alter table public.events add column if not exists address_private boolean not null default false;

create table if not exists public.event_private_details (
  event_id uuid primary key references public.events (id) on delete cascade,
  address text not null check (char_length(address) between 1 and 200),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180)
);

alter table public.event_private_details enable row level security;

drop policy if exists "Hosts and their friends can see private addresses" on public.event_private_details;
create policy "Hosts and their friends can see private addresses" on public.event_private_details
  for select to authenticated
  using (exists (
    select 1 from public.events e
    where e.id = event_id
      and (e.host_id = (select auth.uid()) or public.are_friends((select auth.uid()), e.host_id))
  ));

drop policy if exists "Hosts can add private addresses" on public.event_private_details;
create policy "Hosts can add private addresses" on public.event_private_details
  for insert to authenticated
  with check (exists (select 1 from public.events e where e.id = event_id and e.host_id = (select auth.uid())));

drop policy if exists "Hosts can change private addresses" on public.event_private_details;
create policy "Hosts can change private addresses" on public.event_private_details
  for update to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.host_id = (select auth.uid())))
  with check (exists (select 1 from public.events e where e.id = event_id and e.host_id = (select auth.uid())));

drop policy if exists "Hosts can remove private addresses" on public.event_private_details;
create policy "Hosts can remove private addresses" on public.event_private_details
  for delete to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.host_id = (select auth.uid())));
