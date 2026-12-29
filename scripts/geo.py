"""
Country -> continent / region lookup for CineMundo.

Built on the UN M49 table in data/reference/m49_regions.json (copied from
ivan-sepulveda/when-where, see build_m49_regions.py there). M49 puts every
country in exactly one bucket, so counts never double up.

Three tiers come out of here:

  continent   7   Africa, Asia, Europe, North America, South America,
                  Oceania, Antarctica. Americas are split using M49's own
                  footnote: North America = Northern America + Caribbean +
                  Central America.
  region     ~20  M49's `detailed_region` renamed to everyday labels
                  ("Western Asia" -> "Middle East", "South-eastern Asia" ->
                  "Southeast Asia"), with a few overrides listed below.
  m49        22   the untouched M49 detailed_region, kept for reference.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
M49_PATH = ROOT / "data" / "reference" / "m49_regions.json"

REGION_RENAMES = {
    "Northern Africa": "North Africa",
    "Eastern Africa": "East Africa",
    "Middle Africa": "Central Africa",
    "Southern Africa": "Southern Africa",
    "Western Africa": "West Africa",
    "Caribbean": "Caribbean",
    "Central America": "Central America",
    "South America": "South America",
    "Northern America": "US & Canada",
    "Central Asia": "Central Asia",
    "Eastern Asia": "East Asia",
    "South-eastern Asia": "Southeast Asia",
    "Southern Asia": "South Asia",
    "Western Asia": "Middle East",
    "Eastern Europe": "Eastern Europe",
    "Northern Europe": "Northern Europe",
    "Southern Europe": "Southern Europe",
    "Western Europe": "Western Europe",
    "Australia and New Zealand": "Australia & NZ",
    "Melanesia": "Pacific Islands",
    "Micronesia": "Pacific Islands",
    "Polynesia": "Pacific Islands",
}

# Where the everyday meaning of a region disagrees with M49.
REGION_OVERRIDES = {
    "IRN": "Middle East",  # M49: Southern Asia
    "GEO": "Caucasus",     # M49: Western Asia
    "ARM": "Caucasus",
    "AZE": "Caucasus",
    "CYP": "Southern Europe",  # M49: Western Asia
}
EXTRA_REGION_CONTINENT = {"Caucasus": "Asia"}
CONTINENT_OVERRIDES = {"CYP": "Europe"}  # follows its region override

# M49's names are formal ("Iran (Islamic Republic of)"). Short display names.
SHORT_NAMES = {
    "USA": "United States", "GBR": "United Kingdom", "KOR": "South Korea",
    "PRK": "North Korea", "IRN": "Iran", "RUS": "Russia", "HKG": "Hong Kong",
    "MAC": "Macao", "TWN": "Taiwan", "VNM": "Vietnam", "LAO": "Laos",
    "SYR": "Syria", "BOL": "Bolivia", "VEN": "Venezuela", "TZA": "Tanzania",
    "MDA": "Moldova", "PSE": "Palestine", "COD": "DR Congo", "COG": "Congo",
    "CIV": "Côte d'Ivoire", "CZE": "Czechia", "NLD": "Netherlands",
    "TUR": "Türkiye", "FSM": "Micronesia", "BRN": "Brunei", "CPV": "Cabo Verde",
    "MKD": "North Macedonia", "VAT": "Vatican City", "SWZ": "Eswatini",
    "FLK": "Falkland Islands", "VIR": "US Virgin Islands",
    "VGB": "British Virgin Islands", "BES": "Caribbean Netherlands",
}

# world-atlas polygons are keyed by ISO numeric (== M49 code). Taiwan has no
# M49 code, so its map id is filled in here.
MAP_ID_OVERRIDES = {"TWN": "158"}


def continent_for(row: dict) -> str | None:
    region = row.get("region")
    if region is None:
        return "Antarctica" if row.get("name") == "Antarctica" else None
    if region != "Americas":
        return region
    if row.get("intermediate_region") == "South America":
        return "South America"
    return "North America"


def load_countries() -> dict:
    m49 = json.loads(M49_PATH.read_text())
    rows = {**m49["countries"], **m49.get("additions", {})}
    out = {}
    for iso3, row in rows.items():
        detailed = row.get("detailed_region")
        region = REGION_OVERRIDES.get(iso3) or REGION_RENAMES.get(detailed or "")
        continent = CONTINENT_OVERRIDES.get(iso3) or continent_for(row)
        if row.get("name") == "Antarctica" or iso3 == "ATA":
            continent, region = "Antarctica", "Antarctica"
        out[iso3] = {
            "name": SHORT_NAMES.get(iso3, row["name"]),
            "iso2": row.get("iso2"),
            "mapId": MAP_ID_OVERRIDES.get(iso3, row.get("m49_code")),
            "continent": continent,
            "region": region,
            "m49Region": detailed,
        }
    return out


def region_continents(countries: dict) -> dict:
    """region -> continent (every region sits inside exactly one continent)."""
    out = dict(EXTRA_REGION_CONTINENT)
    for c in countries.values():
        if c["region"] and c["continent"]:
            prev = out.setdefault(c["region"], c["continent"])
            if prev != c["continent"]:
                raise ValueError(f"region {c['region']} spans {prev} and {c['continent']}")
    return out
