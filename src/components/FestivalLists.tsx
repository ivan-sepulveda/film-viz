import { useEffect, useMemo, useState } from 'react'
import type { FestivalFilm, FestivalList, Film, FilmData } from '../types'
import { loadFestivalLists } from '../lib/data'
import { Spoken, flag } from './shared'

interface Props {
  diary: Film[]
  countries: FilmData['countries']
  listId: string
  setListId: (id: string) => void
}

// The diary's country table has no row for Kosovo.
const KOSOVO = { name: 'Kosovo', iso2: 'XK' }

// Letterboxd and the lists can differ in accents, punctuation, a leading "The", or by a year.
const plain = (title: string) =>
  title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, 'and').replace(/^the /, '').replace(/[^\p{L}\p{N}]/gu, '')

const groupOf = (l: FestivalList) => l.festival ?? 'Other lists'
const letterboxdUrl = (f: FestivalFilm) =>
  f.letterboxd ? `https://letterboxd.com/film/${f.letterboxd}/` : `https://letterboxd.com/search/films/${encodeURIComponent(f.title)}/`

export default function FestivalLists({ diary, countries: C, listId, setListId }: Props) {
  const [lists, setLists] = useState<FestivalList[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    loadFestivalLists(import.meta.env.BASE_URL).then(setLists).catch((e) => { console.warn(e); setFailed(true) })
  }, [])

  const diaryYears = useMemo(() => {
    const m = new Map<string, number[]>()
    for (const f of diary) if (f.year != null) m.set(plain(f.title), [...(m.get(plain(f.title)) ?? []), f.year])
    return m
  }, [diary])
  const watched = (f: FestivalFilm) => !!diaryYears.get(plain(f.title))?.some((y) => Math.abs(y - f.year) <= 1)

  const groups = [...new Set(lists?.map(groupOf))]
  const list = lists?.find((l) => l.id === listId) ?? lists?.[0]
  const seen = list?.films.filter(watched).length ?? 0

  return (
    <div className="list" id="films-tabpanel" role="tabpanel" aria-labelledby="tab-lists">
      {!list ? <div className="hint" role="status">{failed ? "Couldn't load the lists. Reload the page to try again." : 'Loading lists…'}</div> : (
        <>
          <select className="list-picker" aria-label="Film list" value={list.id} onChange={(e) => setListId(e.target.value)}>
            {groups.map((name) => (
              <optgroup key={name} label={name}>
                {lists!.filter((l) => groupOf(l) === name).map((l) => <option key={l.id} value={l.id}>{l.name ?? `${l.festival} ${l.decade}s`}</option>)}
              </optgroup>
            ))}
          </select>
          <div className="hint" role="status">{list.films.length} films, {seen} in your diary.{list.note && ` ${list.note}`}</div>
          <ul role="list">{list.films.map((f) => (
            <li key={`${f.festivalYear} ${f.prize} ${f.title} ${f.year}`}>
              <a className="film" target="_blank" rel="noreferrer" href={letterboxdUrl(f)}>
                <div className="film-top">
                  <span className="film-flags" aria-hidden="true">{f.countries.map((c, i) => {
                    const country = c === 'XKX' ? KOSOVO : C[c]
                    return <span key={c} className={i === 0 ? '' : 'co'} title={country?.name}>{flag(country?.iso2)}</span>
                  })}</span>
                  <span className="film-title" title={f.title}>{f.title}</span><Spoken>, </Spoken>
                  <span className="film-year">{f.year}</span>
                </div>
                <div className="film-meta">
                  <span><Spoken>. Directed by </Spoken>{f.director}</span>
                  {watched(f) && <span className="film-watched"><Spoken>. </Spoken>Watched</span>}
                </div>
                {f.prize && <div className="film-note"><Spoken>. </Spoken>{f.prize}, {f.festivalYear}</div>}
                <Spoken>. Opens {f.letterboxd ? 'Letterboxd' : 'a Letterboxd search'} in a new tab</Spoken>
              </a>
            </li>
          ))}</ul>
        </>
      )}
    </div>
  )
}
