-- CineMundo tables in Supabase. Anyone can read them; only the project owner
-- can change them. `cinemundo` must also be in the API's Exposed schemas.

create schema cinemundo;

create table cinemundo.countries (
  iso3 text primary key check (iso3 ~ '^[A-Z]{3}$'),
  name text not null,
  iso2 text,
  map_id text,
  continent text,
  region text,
  m49_region text
);
create table cinemundo.films (
  uri text primary key,
  title text not null,
  year int,
  watched date not null,
  director text,
  language text,
  source text,
  diary_order int not null -- row order in the Letterboxd export
);
create table cinemundo.film_countries (
  film_uri text not null references cinemundo.films(uri) on delete cascade,
  position smallint not null check (position >= 1), -- 1 is the main country
  iso3 text not null references cinemundo.countries(iso3),
  primary key (film_uri, position),
  unique (film_uri, iso3)
);
create index on cinemundo.film_countries (iso3);
create table cinemundo.suggestions (
  iso3 text not null references cinemundo.countries(iso3),
  position smallint not null default 1 check (position >= 1), -- display order
  title text not null,
  year int not null,
  director text not null,
  note text not null,
  primary key (iso3, position)
);

alter table cinemundo.countries enable row level security;
alter table cinemundo.films enable row level security;
alter table cinemundo.film_countries enable row level security;
alter table cinemundo.suggestions enable row level security;
create policy "Anyone can read" on cinemundo.countries for select to anon, authenticated using (true);
create policy "Anyone can read" on cinemundo.films for select to anon, authenticated using (true);
create policy "Anyone can read" on cinemundo.film_countries for select to anon, authenticated using (true);
create policy "Anyone can read" on cinemundo.suggestions for select to anon, authenticated using (true);

grant usage on schema cinemundo to anon, authenticated;
grant select on all tables in schema cinemundo to anon, authenticated;
