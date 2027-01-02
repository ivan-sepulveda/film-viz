# CineMundo

A dark, interactive globe of every film in my Letterboxd diary, grouped by
where each film comes from: by **country**, **continent**, or **region**
(Middle East, Southeast Asia, West Africa…). The empty parts of the map are
the point. They're the gaps in what I've watched.

## Quick start

```bash
npm install
npm run data     # watched.csv -> public/data/films.json
npm run dev      # opens under /cinemundo/
```

## Putting it online

The live copy is part of the [portfolio](https://github.com/ivan-sepulveda/portfolio)
site, at `/cinemundo/`. Every push to `main` builds the app and updates that
folder (`.github/workflows/publish.yml`). The workflow signs in with a deploy
key for the portfolio repo, stored here as the `PORTFOLIO_DEPLOY_KEY` secret.

## How the data works

```
data/letterboxd/watched.csv      Letterboxd export (Settings → Import & Export)
        │
        ▼  joined on Letterboxd URI
data/film_metadata.json          production countries (primary first), director, language
        │
        ▼  scripts/geo.py: UN M49 → continent / region
public/data/films.json           the app's saved copy
        │
        ▼  npm run sql
Supabase, schema `cinemundo`     what the app loads first
```

The app reads the films, countries and suggestions from Supabase. If Supabase
doesn't answer within 4 seconds, it uses `films.json` instead.

- **Countries per film** live in `data/film_metadata.json`. The first country
  in each list is the film's main country. The rest are co-producers. The
  sidebar toggle switches between counting a film only for its main country
  or for every co-producing country.
- **New films**: export again from Letterboxd, replace `watched.csv`, then run

  ```bash
  npm run enrich   # looks up missing films on Wikidata (free, no key)
  npm run data
  npm run sql      # writes data/supabase.sql
  ```

  Then paste `data/supabase.sql` into the Supabase SQL editor and run it. The
  tables are defined in `data/schema.sql`.

  Fix a bad match by editing its row in `film_metadata.json` and setting
  `"source": "curated"` so enrich never overwrites it.
- **Regions** come from the UN M49 table (`data/reference/m49_regions.json`,
  from [when-where](https://github.com/ivan-sepulveda/when-where)). The
  region names are made more readable ("Western Asia" → "Middle East"). Iran
  is counted in the Middle East, Georgia, Armenia and Azerbaijan are grouped
  as the Caucasus, and Cyprus goes in Southern Europe. All of these overrides
  are listed in `scripts/geo.py`.
- **Suggested films**: `data/suggestions.json` holds a list of films per
  country. A country's detail panel shows its list, in order, below any films
  watched from there. A continent or region shows the lists of all its
  countries. Films already in the diary are left out. Edit or add
  entries by hand, then run `npm run data`.
- **Festival lists**: `public/data/festival-lists.json` holds the Lists tab,
  one list per festival and decade, plus named lists such as Scorsese's
  foreign film recommendations, which have a `name` instead. It is edited by hand and isn't in
  Supabase. Each film has its release `year`, its `festivalYear`, and the
  `prize` it won. Where a festival had no main prize yet, `prize` says how the
  film was shown and the list's `note` explains it. An optional
  `letterboxd` links straight to that Letterboxd page instead of a search.
- **Upload in the browser**: the ⇪ CSV button loads any `watched.csv` and
  matches it against the metadata cache. Films that aren't in the cache yet
  are reported as unmatched.

## Stack

Vite + React + TypeScript, [globe.gl](https://github.com/vasturiano/globe.gl)
(three.js), Natural Earth borders via `world-atlas`. The data scripts use the
Python standard library only.
