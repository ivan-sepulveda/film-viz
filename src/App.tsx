import { useCallback, useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import FilmGlobe, { type GlobeArc, type GlobeLabel } from './components/FilmGlobe'
import Sidebar from './components/Sidebar'
import DetailPanel from './components/DetailPanel'
import type { Attribution, Film, FilmData, Mode, Selection } from './types'
import { decadeOf, groupMap, groupOf, tally } from './lib/stats'
import { STEPS, stepColor } from './lib/colors'
import { loadFilmData } from './lib/data'
import { reducedMotion } from './lib/motion'
import { buildFeatures, sphericalMean, type CountryFeature } from './lib/world'

const BASE = import.meta.env.BASE_URL

export default function App() {
  const [data, setData] = useState<FilmData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('country')
  const [attribution, setAttribution] = useState<Attribution>('primary')
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [selection, setSelection] = useState<Selection | null>(null)
  const [decade, setDecade] = useState<number | null>(null)
  const [focusFilm, setFocusFilm] = useState<Film | null>(null)
  const [rotate, setRotate] = useState(() => !reducedMotion())
  const [labelsOn, setLabelsOn] = useState(true)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    loadFilmData(BASE).then(setData).catch((e) => setError(String(e)))
  }, [])

  const features = useMemo(() => (data ? buildFeatures(data.countries) : []), [data])
  const centerOf = useMemo(() => {
    const m = new Map<string, { lat: number; lng: number }>()
    for (const f of features) if (f.iso3) m.set(f.iso3, f.center)
    return m
  }, [features])

  const decadeFilms = useMemo(
    () => (data ? data.films.filter((f) => decade == null || decadeOf(f.year) === decade) : []),
    [data, decade],
  )
  const t = useMemo(
    () => (data ? tally(decadeFilms, attribution, data.countries, excluded) : null),
    [data, decadeFilms, attribution, excluded],
  )

  const groups = t ? groupMap(t, mode) : new Map<string, Film[]>()
  const key = useCallback((f: CountryFeature) => (f.iso3 && data ? groupOf(f.iso3, mode, data.countries) : null), [data, mode])

  const valueOf = useCallback((f: CountryFeature) => {
    const k = key(f)
    return k ? groups.get(k)?.length ?? 0 : 0
  }, [key, groups])

  const isSelected = useCallback((f: CountryFeature) => {
    if (!selection || !f.iso3 || !data) return false
    return groupOf(f.iso3, selection.kind, data.countries) === selection.key
  }, [selection, data])

  const tooltip = useCallback((f: CountryFeature) => {
    if (!data) return ''
    const name = f.iso3 ? data.countries[f.iso3]?.name : (f.properties as { name?: string })?.name
    const own = f.iso3 ? t?.byCountry.get(f.iso3)?.length ?? 0 : 0
    const k = key(f)
    const grp = mode !== 'country' && k ? `<div class="tt-sub">${k} · ${groups.get(k)?.length ?? 0} films</div>` : ''
    return `<div class="tt"><b>${name ?? 'Unknown'}</b><span>${own} film${own === 1 ? '' : 's'}</span>${grp}</div>`
  }, [data, t, key, mode, groups])

  // badges on the globe
  const labels: GlobeLabel[] = useMemo(() => {
    if (!data || !t || !labelsOn) return []
    const out: GlobeLabel[] = []
    for (const [k, films] of groups) {
      const isos = mode === 'country' ? [k] : [...t.byCountry.keys()].filter((iso) => groupOf(iso, mode, data.countries) === k)
      const pts = isos.map((iso) => centerOf.get(iso)).filter(Boolean) as { lat: number; lng: number }[]
      if (!pts.length) continue
      const c = sphericalMean(pts)
      out.push({ key: k, ...c, count: films.length, text: mode === 'country' ? data.countries[k].name : k, selected: selection?.key === k })
    }
    return out
  }, [data, t, groups, mode, centerOf, selection, labelsOn])

  const selectedPoints = useMemo(() => {
    if (!selection || !data || !t) return []
    const isos = [...t.byCountry.keys()].filter((iso) => groupOf(iso, selection.kind, data.countries) === selection.key)
    if (selection.kind === 'country') isos.splice(0, isos.length, selection.key)
    return isos.map((iso) => centerOf.get(iso)).filter(Boolean) as { lat: number; lng: number }[]
  }, [selection, data, t, centerOf])

  const focus = useMemo(() => {
    if (!selectedPoints.length) return null
    const c = sphericalMean(selectedPoints)
    const alt = selection?.kind === 'continent' ? 2.2 : selection?.kind === 'region' ? 1.9 : 1.6
    return { ...c, altitude: alt }
  }, [selectedPoints, selection])

  const arcs: GlobeArc[] = useMemo(() => {
    if (!focusFilm || focusFilm.countries.length < 2) return []
    const a = centerOf.get(focusFilm.countries[0])
    if (!a) return []
    return focusFilm.countries.slice(1).map((iso) => centerOf.get(iso)).filter(Boolean)
      .map((b) => ({ startLat: a.lat, startLng: a.lng, endLat: b!.lat, endLng: b!.lng }))
  }, [focusFilm, centerOf])

  const select = useCallback((s: Selection | null) => {
    setSelection(s)
    if (s) { setRotate(false); if (s.kind !== mode) setMode(s.kind) }
  }, [mode])

  const onPick = useCallback((f: CountryFeature | null) => {
    if (!f || !f.iso3 || !data) return setSelection(null)
    const k = groupOf(f.iso3, mode, data.countries)
    if (k) select({ kind: mode, key: k })
  }, [data, mode, select])

  const onUpload = useCallback(async (file: File) => {
    if (!data) return
    try {
      const meta = await fetch(`${BASE}data/metadata.json`).then((r) => r.json()) as {
        films: Record<string, { countries: string[]; director?: string; language?: string; source?: string }>
      }
      const rows = Papa.parse<Record<string, string>>(await file.text(), { header: true, skipEmptyLines: true }).data
      const films: Film[] = []
      const unmatched: FilmData['unmatched'] = []
      for (const r of rows) {
        const uri = (r['Letterboxd URI'] ?? '').trim()
        if (!uri) continue
        const year = r.Year ? Number(r.Year) : null
        const m = meta.films[uri]
        if (!m?.countries?.length) { unmatched.push({ uri, title: r.Name, year }); continue }
        films.push({ uri, title: r.Name, year, watched: r.Date, countries: m.countries.filter((c) => data.countries[c]), director: m.director, language: m.language, source: m.source })
      }
      setData({ ...data, films, unmatched, sourceFile: file.name })
      setSelection(null)
      setToast(`${films.length} films loaded from ${file.name}` + (unmatched.length ? ` · ${unmatched.length} need a country lookup (run scripts/enrich.py)` : ''))
    } catch (e) {
      setToast(`Couldn't read that file: ${e}`)
    }
  }, [data])

  useEffect(() => { if (toast) { const id = setTimeout(() => setToast(null), 7000); return () => clearTimeout(id) } }, [toast])

  if (error) return <div className="splash" role="alert">Couldn't load data. Run <code>npm run data</code> first.<br /><small>{error}</small></div>
  if (!data || !t) return <div className="splash" role="status">Loading films…</div>

  // stats
  const regionsTotal = data.regions.filter((r) => r.continent !== 'Antarctica').length
  const top = [...t.byCountry.entries()].sort((a, b) => b[1].length - a[1].length)[0]
  const last = [...t.films].sort((a, b) => b.watched.localeCompare(a.watched))[0]
  const allDecades = [...new Set(data.films.map((f) => decadeOf(f.year)).filter((d): d is number => d != null))].sort()
  const perDecade = (d: number) => data.films.filter((f) => decadeOf(f.year) === d).length
  const maxDecade = Math.max(1, ...allDecades.map(perDecade))

  // for screen readers: the globe in words, and what just changed
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const globeText = `Globe of the world, colored by the number of films from each ${mode}: `
    + `${plural(t.films.length, 'film', 'films')} from ${plural(t.byCountry.size, 'country', 'countries')}. `
    + (top ? `Most are from ${data.countries[top[0]].name}, with ${top[1].length}. ` : '')
    + 'The Filters list has the same numbers and lets you choose a place.'
  const selectedName = selection && (selection.kind === 'country' ? data.countries[selection.key].name : selection.key)
  const selectedFilms = selection ? groupMap(t, selection.kind).get(selection.key)?.length ?? 0 : 0
  const news = (selection ? `${selectedName} selected, ${plural(selectedFilms, 'film', 'films')}` : `Showing ${plural(t.films.length, 'film', 'films')}`)
    + (decade == null ? '' : ` from the ${decade}s`)

  return (
    <div className="app">
      <a className="skip-link" href="#films">Skip to the films</a>
      <div className="sr-only" role="status">{news}</div>
      <Sidebar
        data={data} tally={t} mode={mode} setMode={(m) => { setMode(m); setSelection(null) }}
        attribution={attribution} setAttribution={setAttribution}
        excluded={excluded}
        toggleExcluded={(k) => setExcluded((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n })}
        clearExcluded={() => setExcluded(new Set())}
        selection={selection} select={select} onUpload={onUpload}
      />

      <main className="stage panel">
        <FilmGlobe
          description={globeText}
          features={features} valueOf={valueOf} isSelected={isSelected} tooltip={tooltip}
          labels={labels} rings={selectedPoints} arcs={arcs} focus={focus}
          autoRotate={rotate} onPick={onPick}
        />

        <div className="toolbar">
          <button className={rotate ? 'on' : ''} title="Auto-rotate" aria-label="Auto-rotate" aria-pressed={rotate} onClick={() => setRotate((r) => !r)}><span aria-hidden="true">⟳</span></button>
          <button className={labelsOn ? 'on' : ''} title="Labels" aria-label="Labels" aria-pressed={labelsOn} onClick={() => setLabelsOn((l) => !l)}><span aria-hidden="true">☰</span></button>
          <button title="Reset" aria-label="Reset" onClick={() => { setSelection(null); setDecade(null); setExcluded(new Set()); setRotate(!reducedMotion()) }}><span aria-hidden="true">⌂</span></button>
          <h1 className="brand"><span>CINE</span>MUNDO</h1>
        </div>

        <div className="cards">
          <div className="card"><h2 className="card-h"><span className="dot cyan" />DIARY</h2>
            <div className="kv"><span>films</span> <b>{t.films.length}</b></div>
            <div className="kv"><span>countries</span> <b>{t.byCountry.size}</b></div>
            <div className="kv"><span>directors</span> <b>{new Set(t.films.flatMap((f) => (f.director ?? '').split(', ').filter(Boolean))).size}</b></div>
          </div>
          <div className="card"><h2 className="card-h"><span className="dot violet" />COVERAGE</h2>
            <div className="kv"><span>continents</span> <b>{t.byContinent.size}<i>/6</i></b></div>
            <div className="kv"><span>regions</span> <b>{t.byRegion.size}<i>/{regionsTotal}</i></b></div>
            <div className="kv"><span>gaps</span> <b className="warn">{regionsTotal - t.byRegion.size}</b></div>
          </div>
          {top && <div className="card"><h2 className="card-h"><span className="dot orange" />TOP COUNTRY</h2>
            <div className="kv"><span>{data.countries[top[0]].name}</span> <b>{top[1].length}</b></div>
            <div className="kv"><span>share</span> <b className="ok">{Math.round((top[1].length / t.films.length) * 100)}%</b></div>
          </div>}
        </div>

        <div className="bottom">
          <div className="legend" aria-hidden="true">
            {STEPS.map((s) => <span key={s.label}><i style={{ background: stepColor(s.min) }} />{s.label}</span>)}
            <span className="muted">FILMS PER {mode.toUpperCase()}</span>
          </div>
          <div className="decades" role="group" aria-label="Filter by release decade" title="Filter by release decade">
            {allDecades.map((d) => (
              <button key={d} className={decade === d ? 'on' : ''} aria-pressed={decade === d} onClick={() => setDecade(decade === d ? null : d)}>
                <i style={{ height: `${(perDecade(d) / maxDecade) * 26 + 2}px` }} />
                <span>{String(d).slice(2)}s<span className="sr-only">, {d} to {d + 9}, {plural(perDecade(d), 'film', 'films')}</span></span>
              </button>
            ))}
          </div>
          {last && <div className="readout">LAST WATCHED · {last.title.toUpperCase()} · {last.watched}</div>}
        </div>
        <div role="status">{toast && <div className="toast">{toast}</div>}</div>
      </main>

      <DetailPanel data={data} tally={t} attribution={attribution} selection={selection} select={select} focusFilm={setFocusFilm} />
    </div>
  )
}
