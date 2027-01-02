import type { Country, FestivalList, Film, FilmData, Suggestion } from '../types'

// The publishable key is meant to be public: visitors can only read these tables.
const SUPABASE_URL = 'https://roiawhotbspdllxqvjmd.supabase.co'
const SUPABASE_KEY = 'sb_publishable_VhzWPiAuf-6w750rUZ0wPA_6Ku6PA4_'
const TIMEOUT_MS = 4000

async function rows<T>(query: string): Promise<T[]> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: SUPABASE_KEY, 'Accept-Profile': 'cinemundo' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!r.ok) throw new Error(`Supabase: HTTP ${r.status}`)
  const data = (await r.json()) as T[]
  if (!data.length) throw new Error('Supabase: empty table')
  return data
}

async function fromSupabase(): Promise<Pick<FilmData, 'films' | 'countries' | 'suggestions'>> {
  const [films, countries, suggestions] = await Promise.all([
    rows<Omit<Film, 'countries'> & { film_countries: { iso3: string }[] }>(
      'films?select=uri,title,year,watched,director,language,source,film_countries(iso3)&order=diary_order&film_countries.order=position',
    ),
    rows<Country & { iso3: string }>('countries?select=iso3,name,iso2,mapId:map_id,continent,region,m49Region:m49_region'),
    rows<Suggestion & { iso3: string }>('suggestions?select=iso3,title,year,director,note&order=iso3,position'),
  ])
  const byCountry: Record<string, Suggestion[]> = {}
  for (const { iso3, ...s } of suggestions) (byCountry[iso3] ??= []).push(s)
  return {
    films: films.map(({ film_countries, ...f }) => ({ ...f, countries: film_countries.map((c) => c.iso3) })),
    countries: Object.fromEntries(countries.map(({ iso3, ...c }) => [iso3, c])),
    suggestions: byCountry,
  }
}

/**
 * Films, countries and suggestions come from Supabase. If it doesn't answer
 * in time (free projects pause when idle), the copy in films.json is used.
 */
export async function loadFilmData(base: string): Promise<FilmData> {
  const [file, live] = await Promise.all([
    fetch(`${base}data/films.json`).then((r) =>
      r.ok ? (r.json() as Promise<FilmData>) : Promise.reject(new Error(`films.json: HTTP ${r.status}`)),
    ),
    fromSupabase().catch((e) => {
      console.warn('Using the saved copy of the films.', e)
      return null
    }),
  ])
  return { ...file, ...live }
}

/** The festival lists, loaded when the Lists tab is first opened. */
export async function loadFestivalLists(base: string): Promise<FestivalList[]> {
  const r = await fetch(`${base}data/festival-lists.json`)
  if (!r.ok) throw new Error(`festival-lists.json: HTTP ${r.status}`)
  return ((await r.json()) as { lists: FestivalList[] }).lists
}
