"""
Build public/data/films.json from a Letterboxd export. Offline, stdlib only.

    python3 scripts/build_data.py                      # uses data/letterboxd/watched.csv
    python3 scripts/build_data.py path/to/watched.csv

Joins each row of the export (Date, Name, Year, Letterboxd URI) to
data/film_metadata.json by Letterboxd URI, then attaches continent/region
from scripts/geo.py. Films with no metadata yet are listed under
`unmatched` in the output and printed here -- run scripts/enrich.py to look
them up, or add them to data/film_metadata.json by hand.
"""

import csv
import json
import sys
from datetime import date
from pathlib import Path

from geo import load_countries, region_continents

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CSV = ROOT / "data" / "letterboxd" / "watched.csv"
META_PATH = ROOT / "data" / "film_metadata.json"
SUGGESTIONS_PATH = ROOT / "data" / "suggestions.json"
OUT_PATH = ROOT / "public" / "data" / "films.json"
# full cache, so the in-browser CSV upload can match films beyond watched.csv
META_OUT_PATH = ROOT / "public" / "data" / "metadata.json"

CONTINENT_ORDER = ["North America", "South America", "Europe", "Africa", "Asia", "Oceania", "Antarctica"]


def read_watched(path: Path) -> list[dict]:
    with path.open(newline="", encoding="utf-8") as f:
        return [r for r in csv.DictReader(f) if r.get("Letterboxd URI")]


def main() -> None:
    csv_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_CSV
    watched = read_watched(csv_path)
    meta = json.loads(META_PATH.read_text())["films"]
    countries = load_countries()
    reg_cont = region_continents(countries)

    films, unmatched, unknown_iso = [], [], set()
    for row in watched:
        uri = row["Letterboxd URI"].strip()
        m = meta.get(uri)
        if not m or not m.get("countries"):
            unmatched.append({"uri": uri, "title": row["Name"], "year": int(row["Year"]) if row["Year"] else None})
            continue
        for iso in m["countries"]:
            if iso not in countries:
                unknown_iso.add(iso)
        films.append({
            "uri": uri,
            "title": row["Name"],
            "year": int(row["Year"]) if row["Year"] else None,
            "watched": row["Date"],
            "countries": [c for c in m["countries"] if c in countries],
            "director": m.get("director"),
            "language": m.get("language"),
            "source": m.get("source"),
        })

    suggestions = json.loads(SUGGESTIONS_PATH.read_text())["suggestions"] if SUGGESTIONS_PATH.exists() else {}
    bad = sorted(k for k in suggestions if k not in countries)
    if bad:
        print(f"Suggestions for unknown country codes ignored: {bad}")
    suggestions = {k: v for k, v in suggestions.items() if k in countries}

    regions = sorted(reg_cont.items(), key=lambda kv: (CONTINENT_ORDER.index(kv[1]), kv[0]))
    out = {
        "generated": date.today().isoformat(),
        "sourceFile": csv_path.name,
        "films": films,
        "unmatched": unmatched,
        "countries": countries,
        "continents": [c for c in CONTINENT_ORDER],
        "regions": [{"name": r, "continent": c} for r, c in regions],
        "suggestions": suggestions,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    META_OUT_PATH.write_text(json.dumps({"films": meta}, ensure_ascii=False, separators=(",", ":")))

    print(f"{len(films)} films written to {OUT_PATH.relative_to(ROOT)}")
    if unmatched:
        print(f"{len(unmatched)} films have no country yet (run scripts/enrich.py):")
        for u in unmatched:
            print(f"  - {u['title']} ({u['year']})  {u['uri']}")
    if unknown_iso:
        print(f"Unknown country codes ignored: {sorted(unknown_iso)}")


if __name__ == "__main__":
    main()
