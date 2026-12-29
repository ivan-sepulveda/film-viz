import { useState } from 'react'
import type { Attribution, Film, FilmData, Selection } from '../types'
import { attributed, type Tally } from '../lib/stats'
import { CONTINENT_COLORS } from '../lib/colors'

export function flag(iso2: string | null | undefined): string {
  if (!iso2 || iso2.length !== 2) return '🏳'
  return String.fromCodePoint(...[...iso2.toUpperCase()].map((ch) => 0x1f1a5 + ch.charCodeAt(0)))
}

function ago(dateStr: string): string {
  const days = Math.round((Date.now() - new Date(dateStr + 'T12:00:00').getTime()) / 86400000)
  if (days < 1) return 'today'
  if (days < 45) return `${days}d ago`
  if (days < 400) return `${Math.round(days / 30)}mo ago`
  return `${(days / 365).toFixed(1)}y ago`
}

interface Props {
  data: FilmData
  tally: Tally
  attribution: Attribution
  selection: Selection | null
  select: (s: Selection | null) => void
  focusFilm: (f: Film | null) => void
}

export default function DetailPanel(p: Props) {
  const [tab, setTab] = useState<'recent' | 'gaps'>('recent')
  const C = p.data.countries

  const FilmRow = ({ f }: { f: Film }) => (
    <a className="film" href={f.uri} target="_blank" rel="noreferrer"
      onMouseEnter={() => p.focusFilm(f)} onMouseLeave={() => p.focusFilm(null)}>
      <div className="film-top">
        <span className="film-flags">{f.countries.map((c, i) => (
          <span key={c} className={i === 0 ? '' : 'co'} title={C[c]?.name}>{flag(C[c]?.iso2)}</span>
        ))}</span>
        <span className="film-title">{f.title}</span>
        <span className="film-year">{f.year}</span>
      </div>
      <div className="film-meta">
        <span>{f.director ?? '—'}</span>
        <span>{ago(f.watched)}</span>
      </div>
    </a>
  )

  if (!p.selection) {
    const recent = [...p.tally.films].sort((a, b) => b.watched.localeCompare(a.watched)).slice(0, 40)
    const gaps = p.data.regions.filter((r) => r.continent !== 'Antarctica' && !p.tally.byRegion.has(r.name))
    return (
      <aside className="detail panel">
        <div className="tabs">
          <span className="dot green" />
          <button className={tab === 'recent' ? 'on' : ''} onClick={() => setTab('recent')}>Recently watched</button>
          <button className={tab === 'gaps' ? 'on' : ''} onClick={() => setTab('gaps')}>Gaps</button>
        </div>
        {tab === 'recent' ? (
          <div className="list">{recent.map((f) => <FilmRow key={f.uri} f={f} />)}</div>
        ) : (
          <div className="list">
            <div className="hint">Regions with no films in your diary yet ({gaps.length} of {p.data.regions.length - 1}).</div>
            {gaps.map((r) => (
              <div key={r.name} className="gap-row" onClick={() => p.select({ kind: 'region', key: r.name })}>
                <span className="dot hollow" style={{ borderColor: CONTINENT_COLORS[r.continent] }} />
                <span>{r.name}</span>
                <span className="muted">{r.continent}</span>
              </div>
            ))}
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

  // a starter film, only while no film in the whole diary has this as its main country
  const hasPrimary = kind === 'country' && p.data.films.some((f) => f.countries[0] === key)
  const suggestion = kind === 'country' && !hasPrimary ? p.data.suggestions?.[key] : undefined

  const continent = country?.continent ?? (kind === 'region' ? p.data.regions.find((r) => r.name === key)?.continent : key)
  const accent = CONTINENT_COLORS[continent ?? ''] ?? '#22d3ee'

  return (
    <aside className="detail panel" style={{ ['--accent' as string]: accent }}>
      <div className="tabs">
        <span className="dot" style={{ background: accent }} />
        <button className="on">{kind.toUpperCase()} DETAIL</button>
        <button className="close" onClick={() => p.select(null)}>✕</button>
      </div>
      <div className="detail-body">
        <div className="tags">
          {continent && kind !== 'continent' && <span className="tag" onClick={() => p.select({ kind: 'continent', key: continent })}>{continent}</span>}
          {country?.region && <span className="tag" onClick={() => p.select({ kind: 'region', key: country.region! })}>{country.region}</span>}
          <span className="tag hot">{films.length} FILMS</span>
          {kind !== 'country' && <span className="tag teal">{seen.length}/{members.length} COUNTRIES</span>}
        </div>
        <h2>{country && <span className="big-flag">{flag(country.iso2)}</span>}{title}</h2>
        {country?.m49Region && <div className="sub mono">UN M49 · {country.m49Region}</div>}

        <div className="kv-grid">
          <div><label>SHARE OF DIARY</label><b>{share}%</b></div>
          <div><label>DIRECTORS</label><b>{directors.size}</b></div>
          <div><label>OLDEST</label><b>{decades.length ? Math.min(...decades) : '—'}</b></div>
          <div><label>NEWEST</label><b>{decades.length ? Math.max(...decades) : '—'}</b></div>
        </div>

        {kind !== 'country' && (
          <>
            <div className="section-label">COUNTRIES</div>
            <div className="breakdown">
              {breakdown.filter((b) => b.n > 0 || breakdown.length <= 30).slice(0, 40).map((b) => (
                <div key={b.iso3} className={'bd-row' + (b.n ? '' : ' gap')} onClick={() => p.select({ kind: 'country', key: b.iso3 })}>
                  <span>{flag(b.c.iso2)}</span><span className="name">{b.c.name}</span>
                  <span className="bar"><i style={{ width: `${seen.length ? (b.n / Math.max(...seen.map((s) => s.n))) * 100 : 0}%` }} /></span>
                  <span className="num">{b.n}</span>
                </div>
              ))}
              {breakdown.length > 30 && <div className="hint">+ {breakdown.length - seen.length} countries with no films yet</div>}
            </div>
          </>
        )}

        <div className="section-label">FILMS{films.length ? '' : ' — none yet'}</div>
        {films.length === 0 && <div className="hint">A gap in the map. Nothing from here in your diary yet.</div>}
        <div className="list inline">{sorted.map((f) => <FilmRow key={f.uri} f={f} />)}</div>

        {suggestion && country && (
          <>
            <div className="section-label suggest-label">SUGGESTED FILMS</div>
            <a className="film suggested" target="_blank" rel="noreferrer"
              href={`https://letterboxd.com/search/films/${encodeURIComponent(suggestion.title)}/`}>
              <div className="film-top">
                <span className="film-flags"><span title={country.name}>{flag(country.iso2)}</span></span>
                <span className="film-title">{suggestion.title}</span>
                <span className="film-year">{suggestion.year}</span>
              </div>
              <div className="film-meta">
                <span>{suggestion.director}</span>
              </div>
              <div className="film-note">{suggestion.note}</div>
            </a>
          </>
        )}
      </div>
    </aside>
  )
}
