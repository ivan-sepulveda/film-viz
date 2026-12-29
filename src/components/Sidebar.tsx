import { useMemo, useState } from 'react'
import type { Attribution, FilmData, Mode, Selection } from '../types'
import type { Tally } from '../lib/stats'
import { CONTINENT_COLORS } from '../lib/colors'

interface Props {
  data: FilmData
  tally: Tally
  mode: Mode
  setMode: (m: Mode) => void
  attribution: Attribution
  setAttribution: (a: Attribution) => void
  excluded: Set<string>
  toggleExcluded: (key: string) => void
  clearExcluded: () => void
  selection: Selection | null
  select: (s: Selection) => void
  onUpload: (file: File) => void
}

const MODES: { id: Mode; label: string }[] = [
  { id: 'country', label: 'Country' },
  { id: 'continent', label: 'Continent' },
  { id: 'region', label: 'Region' },
]

export default function Sidebar(p: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Set<string>>(() => new Set(['Europe', 'Asia']))
  const [hideEmpty, setHideEmpty] = useState(true)
  const q = query.trim().toLowerCase()

  // continent -> region -> countries
  const tree = useMemo(() => {
    return p.data.continents
      .filter((c) => c !== 'Antarctica')
      .map((continent) => ({
        continent,
        regions: p.data.regions
          .filter((r) => r.continent === continent)
          .map((r) => ({
            region: r.name,
            countries: Object.entries(p.data.countries)
              .filter(([, c]) => c.region === r.name)
              .map(([iso3, c]) => ({ iso3, name: c.name }))
              .sort((a, b) => a.name.localeCompare(b.name)),
          })),
      }))
  }, [p.data])

  const n = (m: Map<string, unknown[]>, k: string) => m.get(k)?.length ?? 0
  const countriesWatched = p.tally.byCountry.size
  const isSel = (kind: Mode, key: string) => p.selection?.kind === kind && p.selection.key === key

  const toggleOpen = (k: string) =>
    setOpen((s) => { const t = new Set(s); t.has(k) ? t.delete(k) : t.add(k); return t })

  return (
    <aside className="sidebar panel">
      <div className="panel-head">
        <span className="dot dim" /> FILTERS
        <label className="upload-btn" title="Load a Letterboxd watched.csv">
          ⇪ CSV
          <input type="file" accept=".csv" hidden onChange={(e) => e.target.files?.[0] && p.onUpload(e.target.files[0])} />
        </label>
      </div>

      <div className="section">
        <div className="section-label"><span className="dot orange" /> VIEW BY</div>
        <div className="seg">
          {MODES.map((m) => (
            <button key={m.id} className={p.mode === m.id ? 'on' : ''} onClick={() => p.setMode(m.id)}>{m.label}</button>
          ))}
        </div>
        <div className="section-label sub">COUNT CO-PRODUCTIONS</div>
        <div className="seg small">
          <button className={p.attribution === 'primary' ? 'on' : ''} onClick={() => p.setAttribution('primary')}>Main country only</button>
          <button className={p.attribution === 'all' ? 'on' : ''} onClick={() => p.setAttribution('all')}>Every country</button>
        </div>
      </div>

      <div className="search">
        <span>⌕</span>
        <input placeholder="Search countries…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className="tree-head">
        <span className="chk" onClick={p.clearExcluded} title="Show everything">{p.excluded.size ? '–' : '✓'}</span>
        ALL FILMS
        <span className="link" onClick={() => setHideEmpty((h) => !h)}>{hideEmpty ? 'SHOW GAPS' : 'HIDE GAPS'}</span>
        <span className="num">{p.tally.films.length}</span>
      </div>

      <div className="tree">
        {tree.map(({ continent, regions }) => {
          const cCount = n(p.tally.byContinent, continent)
          const cOff = p.excluded.has(continent)
          const matches = (name: string) => !q || name.toLowerCase().includes(q)
          const visibleRegions = regions
            .map((r) => ({
              ...r,
              countries: r.countries.filter((c) => matches(c.name) && (!hideEmpty || n(p.tally.byCountry, c.iso3) > 0)),
            }))
            .filter((r) => (q ? r.countries.length > 0 : !hideEmpty || n(p.tally.byRegion, r.region) > 0))
          if (q && !visibleRegions.length) return null
          const isOpen = open.has(continent) || !!q
          return (
            <div key={continent} className={'node continent' + (cOff ? ' off' : '')}>
              <div className={'row lvl0' + (isSel('continent', continent) ? ' sel' : '')}>
                <span className="caret" onClick={() => toggleOpen(continent)}>{isOpen ? '▾' : '▸'}</span>
                <span className="chk" style={{ borderColor: CONTINENT_COLORS[continent] }} onClick={() => p.toggleExcluded(continent)}>{cOff ? '' : '■'}</span>
                <span className="globe-ic" style={{ color: CONTINENT_COLORS[continent] }}>◍</span>
                <span className="name" onClick={() => p.select({ kind: 'continent', key: continent })}>{continent}</span>
                <span className={'num' + (cCount ? '' : ' zero')}>{cCount}</span>
              </div>
              {isOpen && visibleRegions.map((r) => {
                const rCount = n(p.tally.byRegion, r.region)
                const rOff = p.excluded.has(r.region)
                const rOpen = open.has(r.region) || !!q
                const watched = r.countries.filter((c) => n(p.tally.byCountry, c.iso3) > 0).length
                return (
                  <div key={r.region} className={'node' + (rOff ? ' off' : '')}>
                    <div className={'row lvl1' + (isSel('region', r.region) ? ' sel' : '')}>
                      <span className="caret" onClick={() => toggleOpen(r.region)}>{rOpen ? '▾' : '▸'}</span>
                      <span className="chk" onClick={() => p.toggleExcluded(r.region)}>{rOff ? '' : '■'}</span>
                      <span className="name mono" onClick={() => p.select({ kind: 'region', key: r.region })}>{r.region.toUpperCase()}</span>
                      <span className="frac">{watched}/{regions.find((x) => x.region === r.region)!.countries.length}</span>
                      <span className={'num' + (rCount ? '' : ' zero')}>{rCount}</span>
                    </div>
                    {rOpen && r.countries.map((c) => {
                      const k = n(p.tally.byCountry, c.iso3)
                      return (
                        <div key={c.iso3} className={'row lvl2' + (k ? '' : ' gap') + (isSel('country', c.iso3) ? ' sel' : '')}
                          onClick={() => p.select({ kind: 'country', key: c.iso3 })}>
                          <span className={'dot ' + (k ? 'cyan' : 'hollow')} />
                          <span className="name">{c.name}</span>
                          <span className={'num' + (k ? '' : ' zero')}>{k}</span>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      <div className="panel-foot">
        <span>▤ {p.data.sourceFile}</span>
        <span className="ok">{countriesWatched} countries</span>
        {p.data.unmatched.length > 0 && <span className="err" title={p.data.unmatched.map((u) => u.title).join('\n')}>· {p.data.unmatched.length} unmatched</span>}
      </div>
    </aside>
  )
}
