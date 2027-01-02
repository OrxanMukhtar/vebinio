-- Paste into the Neon SQL editor once. Safe to run again.
create table if not exists booking_requests (
  id uuid primary key,
  site text not null,
  unit text not null,
  arrival date not null,
  departure date not null check (departure > arrival),
  guests int not null,
  name text not null,
  email text not null,
  phone text not null,
  note text not null default '',
  total int not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  ip_hash text not null,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  decided_at timestamptz
);
create index if not exists booking_requests_ip on booking_requests (ip_hash, created_at);
create index if not exists booking_requests_unsent on booking_requests (site, created_at) where notified_at is null;

-- One row per booked night. The primary key is what makes double booking impossible.
create table if not exists booked_nights (
  site text not null,
  unit text not null,
  night date not null,
  request_id uuid references booking_requests (id) on delete cascade,
  primary key (site, unit, night)
);

-- Messages from the sales page.
create table if not exists inquiries (
  id uuid primary key,
  name text not null,
  email text not null,
  listing text not null default '',
  message text not null default '',
  source text not null,
  ip_hash text not null,
  created_at timestamptz not null default now(),
  notified_at timestamptz
);
create index if not exists inquiries_ip on inquiries (ip_hash, created_at);

-- Daily totals per ad. Nothing about the visitor is kept.
create table if not exists page_events (
  day date not null,
  event text not null,
  source text not null,
  n int not null,
  primary key (day, event, source)
);
