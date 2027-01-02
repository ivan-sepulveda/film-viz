export interface Country {
  name: string
  iso2: string | null
  mapId: string | null
  continent: string | null
  region: string | null
  m49Region: string | null
}

export interface Film {
  uri: string
  title: string
  year: number | null
  watched: string
  /** ISO alpha-3, primary production country first */
  countries: string[]
  director?: string | null
  language?: string | null
  source?: string
}

export interface FilmData {
  generated: string
  sourceFile: string
  films: Film[]
  unmatched: { uri: string; title: string; year: number | null }[]
  countries: Record<string, Country>
  continents: string[]
  regions: { name: string; continent: string }[]
  /** suggested films per country in display order, keyed by ISO alpha-3 */
  suggestions?: Record<string, Suggestion[]>
}

export interface Suggestion {
  title: string
  year: number
  director: string
  note: string
}

export interface FestivalFilm {
  title: string
  year: number
  director: string
  /** ISO alpha-3, main production country first */
  countries: string[]
  /** the award it won there, or how it was shown */
  prize: string
  /** the year of the festival, often the year after the film's release */
  festivalYear: number
}

export interface FestivalList {
  id: string
  festival: string
  decade: number
  /** where the list isn't simply the main prize winners, what it holds instead */
  note?: string
  films: FestivalFilm[]
}

export type Mode = 'country' | 'continent' | 'region'
/** primary: a film counts only for its main country. all: for every co-producing country. */
export type Attribution = 'primary' | 'all'

export interface Selection {
  kind: Mode
  key: string
}
