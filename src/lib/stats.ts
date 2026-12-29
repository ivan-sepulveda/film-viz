import type { Attribution, Country, Film, Mode } from '../types'

export interface Tally {
  films: Film[]
  byCountry: Map<string, Film[]>
  byRegion: Map<string, Film[]>
  byContinent: Map<string, Film[]>
}

export function attributed(f: Film, attribution: Attribution): string[] {
  return attribution === 'primary' ? f.countries.slice(0, 1) : f.countries
}

export function groupOf(iso3: string, mode: Mode, countries: Record<string, Country>): string | null {
  if (mode === 'country') return iso3
  const c = countries[iso3]
  if (!c) return null
  return mode === 'continent' ? c.continent : c.region
}

function push(map: Map<string, Film[]>, key: string | null, f: Film) {
  if (!key) return
  const list = map.get(key)
  if (!list) map.set(key, [f])
  else if (list[list.length - 1] !== f) list.push(f) // a film counts once per group
}

/**
 * Counts films per country / region / continent. `excluded` holds continent
 * or region names unticked in the sidebar; attributions to those are dropped.
 */
export function tally(
  films: Film[],
  attribution: Attribution,
  countries: Record<string, Country>,
  excluded: Set<string>,
): Tally {
  const out: Tally = { films: [], byCountry: new Map(), byRegion: new Map(), byContinent: new Map() }
  for (const f of films) {
    const isos = attributed(f, attribution).filter((iso) => {
      const c = countries[iso]
      return c && !excluded.has(c.continent ?? '') && !excluded.has(c.region ?? '')
    })
    if (!isos.length) continue
    out.films.push(f)
    for (const iso of isos) {
      push(out.byCountry, iso, f)
      push(out.byRegion, countries[iso].region, f)
      push(out.byContinent, countries[iso].continent, f)
    }
  }
  return out
}

export function groupMap(t: Tally, mode: Mode): Map<string, Film[]> {
  return mode === 'country' ? t.byCountry : mode === 'continent' ? t.byContinent : t.byRegion
}

export function decadeOf(year: number | null): number | null {
  return year == null ? null : Math.floor(year / 10) * 10
}
