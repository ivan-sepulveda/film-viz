"""
Write data/supabase.sql, which makes the CineMundo tables in Supabase match
public/data/films.json. Offline, stdlib only.

    python3 scripts/build_sql.py

Paste the file into the Supabase SQL editor and run it. It is one
transaction, so a mistake leaves the tables as they were.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IN_PATH = ROOT / "public" / "data" / "films.json"
OUT_PATH = ROOT / "data" / "supabase.sql"


def rows(items: list[list]) -> str:
    """One JSON array per line, quoted for Postgres."""
    lines = ",\n".join(json.dumps(i, ensure_ascii=False, separators=(",", ":")) for i in items)
    return "$json$[" + lines + "]$json$::jsonb"


def main() -> None:
    data = json.loads(IN_PATH.read_text())
    countries = [[k, c["name"], c["iso2"], c["mapId"], c["continent"], c["region"], c["m49Region"]]
                 for k, c in data["countries"].items()]
    films = [[f["uri"], f["title"], f["year"], f["watched"], f["director"], f["language"], f["source"], f["countries"]]
             for f in data["films"]]
    suggestions = [[k, n, s["title"], s["year"], s["director"], s["note"]]
                   for k, picks in data["suggestions"].items() for n, s in enumerate(picks, 1)]

    OUT_PATH.write_text(f"""begin;

insert into cinemundo.countries (iso3, name, iso2, map_id, continent, region, m49_region)
select r->>0, r->>1, r->>2, r->>3, r->>4, r->>5, r->>6
from jsonb_array_elements({rows(countries)}) r
on conflict (iso3) do update set name = excluded.name, iso2 = excluded.iso2, map_id = excluded.map_id,
  continent = excluded.continent, region = excluded.region, m49_region = excluded.m49_region;

delete from cinemundo.films where true;
with src as (
  select r, n from jsonb_array_elements({rows(films)}) with ordinality t(r, n)
), added as (
  insert into cinemundo.films (uri, title, year, watched, director, language, source, diary_order)
  select r->>0, r->>1, (r->>2)::int, (r->>3)::date, r->>4, r->>5, r->>6, n from src
)
insert into cinemundo.film_countries (film_uri, position, iso3)
select r->>0, c.n, c.iso3 from src, jsonb_array_elements_text(r->7) with ordinality c(iso3, n);

delete from cinemundo.suggestions where true;
insert into cinemundo.suggestions (iso3, position, title, year, director, note)
select r->>0, (r->>1)::int, r->>2, (r->>3)::int, r->>4, r->>5
from jsonb_array_elements({rows(suggestions)}) r;

commit;
""")
    print(f"{len(films)} films, {len(countries)} countries and {len(suggestions)} suggestions written to {OUT_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
