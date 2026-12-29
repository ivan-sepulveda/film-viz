"""
Look up production countries for films that aren't in data/film_metadata.json
yet, using Wikidata (free, no API key).

    python3 scripts/enrich.py                  # fill gaps for data/letterboxd/watched.csv
    python3 scripts/enrich.py other.csv
    python3 scripts/enrich.py --refresh        # re-query every film, overwriting wikidata rows
    python3 scripts/enrich.py --dry-run        # print matches, write nothing

How a match is made: Wikidata full-text search on the title, keep results
that are films (instance of a subclass of Q11424) released within a year of
the Letterboxd year, prefer an exact title match and exact year. Country =
"country of origin" (P495), mapped to ISO alpha-3 via P298. Rows marked
`"source": "curated"` are never overwritten -- edit by hand to correct a
bad match, and mark it curated so it sticks.

Wikidata's P495 ordering isn't meaningful, so for multi-country films the
primary country may be wrong; reorder by hand if it matters.
"""

import argparse
import csv
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CSV = ROOT / "data" / "letterboxd" / "watched.csv"
META_PATH = ROOT / "data" / "film_metadata.json"
ENDPOINT = "https://query.wikidata.org/sparql"
USER_AGENT = "cinemundo/0.1 (https://github.com/ivan-sepulveda/film-viz)"

QUERY = """
SELECT ?item ?itemLabel ?date ?iso ?directorLabel ?langLabel WHERE {
  SERVICE wikibase:mwapi {
    bd:serviceParam wikibase:api "EntitySearch";
                    wikibase:endpoint "www.wikidata.org";
                    mwapi:search %(title)s;
                    mwapi:language "en".
    ?item wikibase:apiOutputItem mwapi:item.
  }
  ?item wdt:P31 ?type. ?type wdt:P279* wd:Q11424.
  ?item wdt:P577 ?date.
  FILTER(YEAR(?date) >= %(lo)d && YEAR(?date) <= %(hi)d)
  OPTIONAL { ?item wdt:P495 ?c. ?c wdt:P298 ?iso. }
  OPTIONAL { ?item wdt:P57 ?director. }
  OPTIONAL { ?item wdt:P364 ?lang. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
"""


def sparql(query: str) -> list[dict]:
    url = ENDPOINT + "?" + urllib.parse.urlencode({"query": query, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.load(resp)["results"]["bindings"]


def lookup(title: str, year: int | None) -> dict | None:
    lo, hi = (year - 1, year + 1) if year else (1880, 2100)
    rows = sparql(QUERY % {"title": json.dumps(title), "lo": lo, "hi": hi})
    items: dict[str, dict] = {}
    for r in rows:
        qid = r["item"]["value"].rsplit("/", 1)[-1]
        it = items.setdefault(qid, {"qid": qid, "label": r.get("itemLabel", {}).get("value", ""),
                                    "years": set(), "countries": [], "directors": [], "langs": []})
        it["years"].add(int(r["date"]["value"][:4]))
        for key, field in (("iso", "countries"), ("directorLabel", "directors"), ("langLabel", "langs")):
            v = r.get(key, {}).get("value")
            if v and v not in it[field]:
                it[field].append(v)
    if not items:
        return None

    def score(it):
        return ((it["label"].casefold() == title.casefold()) * 2 + (year in it["years"]), bool(it["countries"]))

    best = max(items.values(), key=score)
    return {
        "title": title, "year": year, "countries": best["countries"],
        "director": ", ".join(best["directors"]) or None,
        "language": ", ".join(best["langs"]) or None,
        "source": "wikidata", "wikidata": best["qid"],
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("csv", nargs="?", default=str(DEFAULT_CSV))
    ap.add_argument("--refresh", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    store = json.loads(META_PATH.read_text())
    films = store["films"]
    with open(args.csv, newline="", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r.get("Letterboxd URI")]

    todo = [r for r in rows if (r["Letterboxd URI"] not in films)
            or (args.refresh and films[r["Letterboxd URI"]].get("source") != "curated")]
    print(f"{len(todo)} of {len(rows)} films need a lookup")

    for r in todo:
        uri, title = r["Letterboxd URI"], r["Name"]
        year = int(r["Year"]) if r["Year"] else None
        try:
            hit = lookup(title, year)
        except Exception as e:  # network / rate limit: keep going, report
            print(f"  ! {title} ({year}): {e}")
            continue
        if hit and hit["countries"]:
            print(f"  + {title} ({year}) -> {', '.join(hit['countries'])}  [{hit['wikidata']}]")
            films[uri] = hit
        else:
            print(f"  ? {title} ({year}): no match, add it by hand")
        time.sleep(1)  # be polite to the public endpoint

    if not args.dry_run:
        META_PATH.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n")
        print(f"saved {META_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
