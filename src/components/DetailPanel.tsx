import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Attribution, Film, FilmData, Selection } from '../types'
import { attributed, type Tally } from '../lib/stats'
import { CONTINENT_COLORS } from '../lib/colors'
import { Spoken, flag } from './shared'
import FestivalLists from './FestivalLists'

function ago(dateStr: string): string {
  const days = Math.round((Date.now() - new Date(dateStr + 'T12:00:00').getTime()) / 86400000)
  if (days < 1) return 'today'
  if (days < 45) return `${days}d ago`
  if (days < 400) return `${Math.round(days / 30)}mo ago`
  return `${(days / 365).toFixed(1)}y ago`
}

function longDate(dateStr: string): string {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

interface FilmRowProps {
  f: Film
  countries: FilmData['countries']
  focusFilm: (f: Film | null) => void
}

// Keep this outside DetailPanel. A component made inside it would be replaced on
// every render, and the link would lose keyboard focus.
function FilmRow({ f, countries: C, focusFilm }: FilmRowProps) {
  const from = f.countries.map((c) => C[c]?.name).filter(Boolean).join(', ')
  return (
    <li>
      <a className="film" href={f.uri} target="_blank" rel="noreferrer"
        onMouseEnter={() => focusFilm(f)} onMouseLeave={() => focusFilm(null)}
        onFocus={() => focusFilm(f)} onBlur={() => focusFilm(null)}>
        <div className="film-top">
          <span className="film-flags" aria-hidden="true">{f.countries.map((c, i) => (
            <span key={c} className={i === 0 ? '' : 'co'} title={C[c]?.name}>{flag(C[c]?.iso2)}</span>
          ))}</span>
          <span className="film-title">{f.title}</span><Spoken>, </Spoken>
          <span className="film-year">{f.year}</span>
        </div>
        <div className="film-meta">
          {f.director ? <span><Spoken>. Directed by </Spoken>{f.director}</span> : <span aria-hidden="true">—</span>}
          <span aria-hidden="true">{ago(f.watched)}</span>
        </div>
        <Spoken>. {from && `From ${from}. `}Watched {longDate(f.watched)}. Opens Letterboxd in a new tab</Spoken>
      </a>
    </li>
  )
}

const TABS = [
  { id: 'recent', label: 'Recently watched' },
  { id: 'gaps', label: 'Gaps' },
  { id: 'lists', label: 'Lists' },
] as const

type Tab = (typeof TABS)[number]['id']

interface Props {
  data: FilmData
  tally: Tally
  attribution: Attribution
  selection: Selection | null
  select: (s: Selection | null) => void
  focusFilm: (f: Film | null) => void
}

export default function DetailPanel(p: Props) {
  const [tab, setTab] = useState<Tab>('recent')
  const [listId, setListId] = useState('cannes-1970')
  const C = p.data.countries

  // Choosing something in this panel replaces its contents, including the button
  // that was pressed. Move keyboard focus to the new contents, so it isn't lost.
  const panel = useRef<HTMLElement>(null)
  const moveFocus = useRef(false)
  const pick = (s: Selection | null) => {
    moveFocus.current = !!panel.current?.contains(document.activeElement)
    p.select(s)
  }
  useEffect(() => {
    if (moveFocus.current) panel.current?.focus({ preventScroll: true })
    moveFocus.current = false
  }, [p.selection])

  const onTabKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault()
    const at = TABS.findIndex((t) => t.id === tab)
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : at + (e.key === 'ArrowRight' ? 1 : -1)
    const next = TABS[(to + TABS.length) % TABS.length].id
    setTab(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

  if (!p.selection) {
    const recent = [...p.tally.films].sort((a, b) => b.watched.localeCompare(a.watched)).slice(0, 40)
    const gaps = p.data.regions.filter((r) => r.continent !== 'Antarctica' && !p.tally.byRegion.has(r.name))
    return (
      <aside className="detail panel" id="films" ref={panel} tabIndex={-1} aria-label="Films">
        <h2 className="sr-only">Films</h2>
        <div className="tabs">
          <span className="dot green" />
          <div role="tablist" aria-label="Films" onKeyDown={onTabKey}>
            {TABS.map(({ id, label }) => (
              <button key={id} id={`tab-${id}`} role="tab" aria-selected={tab === id} aria-controls="films-tabpanel"
                tabIndex={tab === id ? 0 : -1} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
        </div>
        {tab === 'recent' ? (
          <div className="list" id="films-tabpanel" role="tabpanel" aria-labelledby="tab-recent">
            <ul role="list">{recent.map((f) => <FilmRow key={f.uri} f={f} countries={C} focusFilm={p.focusFilm} />)}</ul>
          </div>
        ) : tab === 'lists' ? (
          <FestivalLists diary={p.data.films} countries={C} listId={listId} setListId={setListId} />
        ) : (
          <div className="list" id="films-tabpanel" role="tabpanel" aria-labelledby="tab-gaps">
            <div className="hint">Regions with no films in your diary yet ({gaps.length} of {p.data.regions.length - 1}).</div>
            <ul role="list">{gaps.map((r) => (
              <li key={r.name}>
                <button className="gap-row" onClick={() => pick({ kind: 'region', key: r.name })}>
                  <span className="dot hollow" style={{ borderColor: CONTINENT_COLORS[r.continent] }} />
                  <span>{r.name}</span><Spoken>, </Spoken>
                  <span className="muted">{r.continent}</span>
                </button>
              </li>
            ))}</ul>
          </div>
        )}
        <div className="panel-foot"><span>{p.tally.films.length} FILMS</span></div>
      </aside>
    )
  }

  const { kind, key } = p.selection
  const films = (kind === 'country' ? p.tally.byCountry : kind === 'continent' ? p.tally.byContinent : p.tally.byRegion).get(key) ?? []
  const sorted = [...films].sort((a, b) => b.watched.localeCompare(a.watched))
  const country = kind === 'country' ? C[key] : null
  const title = country ? country.name : key
  const share = p.tally.films.length ? Math.round((films.length / p.tally.films.length) * 100) : 0
  const directors = new Set(films.flatMap((f) => (f.director ?? '').split(', ').filter(Boolean)))
  const decades = films.map((f) => f.year ?? 0).filter(Boolean)

  // sub-breakdown for continents and regions
  const members = kind === 'country' ? [] : Object.entries(C)
    .filter(([, c]) => (kind === 'continent' ? c.continent : c.region) === key)
  const breakdown = members
    .map(([iso3, c]) => ({ iso3, c, n: films.filter((f) => attributed(f, p.attribution).includes(iso3)).length }))
    .sort((a, b) => b.n - a.n || a.c.name.localeCompare(b.c.name))
  const seen = breakdown.filter((b) => b.n > 0)

  // films to watch next, leaving out any that are already in the diary
  const from = country ? [key] : members.map(([iso3]) => iso3).sort((a, b) => C[a].name.localeCompare(C[b].name))
  const suggestions = from.flatMap((iso3) => (p.data.suggestions?.[iso3] ?? []).map((s) => ({ ...s, iso3 })))
    .filter((s) => !p.data.films.some((f) => f.title === s.title && f.year === s.year))

  const continent = country?.continent ?? (kind === 'region' ? p.data.regions.find((r) => r.name === key)?.continent : key)
  const accent = CONTINENT_COLORS[continent ?? ''] ?? '#22d3ee'

  return (
    <aside className="detail panel" id="films" ref={panel} tabIndex={-1} aria-label={`${title}, ${kind} detail`} style={{ ['--accent' as string]: accent }}>
      <div className="tabs">
        <span className="dot" style={{ background: accent }} />
        <span className="tab-title">{kind.toUpperCase()} DETAIL</span>
        <button className="close" aria-label={`Close ${title}`} onClick={() => pick(null)}><span aria-hidden="true">✕</span></button>
      </div>
      <div className="detail-body">
        <div className="tags">
          {continent && kind !== 'continent' && <button className="tag" onClick={() => pick({ kind: 'continent', key: continent })}>{continent}</button>}
          {country?.region && <button className="tag" onClick={() => pick({ kind: 'region', key: country.region! })}>{country.region}</button>}
          <span className="tag hot">{films.length} FILMS</span>
          {kind !== 'country' && <span className="tag teal">{seen.length}/{members.length} COUNTRIES</span>}
        </div>
        <h2>{country && <span className="big-flag" aria-hidden="true">{flag(country.iso2)}</span>}{title}</h2>
        {country?.m49Region && <div className="sub mono">UN M49 · {country.m49Region}</div>}

        <div className="kv-grid">
          <div><span className="k">SHARE OF DIARY</span> <b>{share}%</b></div>
          <div><span className="k">DIRECTORS</span> <b>{directors.size}</b></div>
          <div><span className="k">OLDEST</span> <b>{decades.length ? Math.min(...decades) : '—'}</b></div>
          <div><span className="k">NEWEST</span> <b>{decades.length ? Math.max(...decades) : '—'}</b></div>
        </div>

        {kind !== 'country' && (
          <>
            <h3 className="section-label">COUNTRIES</h3>
            <div className="breakdown">
              <ul role="list">
              {breakdown.filter((b) => b.n > 0 || breakdown.length <= 30).slice(0, 40).map((b) => (
                <li key={b.iso3}>
                  <button className={'bd-row' + (b.n ? '' : ' gap')} onClick={() => pick({ kind: 'country', key: b.iso3 })}>
                    <span aria-hidden="true">{flag(b.c.iso2)}</span><span className="name">{b.c.name}</span>
                    <span className="bar"><i style={{ width: `${seen.length ? (b.n / Math.max(...seen.map((s) => s.n))) * 100 : 0}%` }} /></span>
                    <span className="num">{b.n}<Spoken> film{b.n === 1 ? '' : 's'}</Spoken></span>
                  </button>
                </li>
              ))}
              </ul>
              {breakdown.length > 30 && <div className="hint">+ {breakdown.length - seen.length} countries with no films yet</div>}
            </div>
          </>
        )}

        <h3 className="section-label">FILMS{films.length ? '' : ' — none yet'}</h3>
        {films.length === 0 && <div className="hint">A gap in the map. Nothing from here in your diary yet.</div>}
        {films.length > 0 && <ul className="list inline" role="list">{sorted.map((f) => <FilmRow key={f.uri} f={f} countries={C} focusFilm={p.focusFilm} />)}</ul>}

        {suggestions.length > 0 && (
          <>
            <h3 className="section-label suggest-label">SUGGESTED FILMS{country ? '' : ` · ${suggestions.length}`}</h3>
            <ul className="list inline" role="list">
              {suggestions.map((s) => (
                <li key={`${s.iso3} ${s.title}`}>
                  <a className="film suggested" target="_blank" rel="noreferrer"
                    href={`https://letterboxd.com/search/films/${encodeURIComponent(s.title)}/`}>
                    <div className="film-top">
                      <span className="film-flags" aria-hidden="true"><span title={C[s.iso3].name}>{flag(C[s.iso3].iso2)}</span></span>
                      <span className="film-title">{s.title}</span><Spoken>, </Spoken>
                      <span className="film-year">{s.year}</span>
                    </div>
                    <div className="film-meta">
                      <span><Spoken>. {!country && `From ${C[s.iso3].name}. `}Directed by </Spoken>{s.director}<Spoken>. </Spoken></span>
                    </div>
                    <div className="film-note">{s.note}</div>
                    <Spoken> Opens a Letterboxd search in a new tab</Spoken>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </aside>
  )
}
