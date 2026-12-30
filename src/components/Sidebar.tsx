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

/** The number at the end of a row. Screen readers also hear what it counts. */
function Count({ n }: { n: number }) {
  return <span className={'num' + (n ? '' : ' zero')}>{n}<span className="sr-only"> film{n === 1 ? '' : 's'}</span></span>
}

function Caret({ open, label, onClick }: { open: boolean; label: string; onClick: () => void }) {
  return (
    <button className="caret" aria-expanded={open} aria-label={label} onClick={onClick}>
      <span aria-hidden="true">{open ? '▾' : '▸'}</span>
    </button>
  )
}

function Check({ on, label, color, onClick }: { on: boolean; label: string; color?: string; onClick: () => void }) {
  return (
    <button className="chk" role="checkbox" aria-checked={on} aria-label={label} style={{ borderColor: color }} onClick={onClick}>
      <span aria-hidden="true">{on ? '■' : ''}</span>
    </button>
  )
}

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
    <aside className="sidebar panel" aria-label="Filters">
      <div className="panel-head">
        <span className="dot dim" /> <h2>FILTERS</h2>
        <label className="upload-btn" title="Load a Letterboxd watched.csv">
          <span aria-hidden="true">⇪ CSV</span>
          <input type="file" accept=".csv" className="sr-only" aria-label="Load a CSV file, the watched.csv from a Letterboxd export" onChange={(e) => e.target.files?.[0] && p.onUpload(e.target.files[0])} />
        </label>
      </div>

      <div className="section">
        <div className="section-label"><span className="dot orange" /> <span id="view-by">VIEW BY</span></div>
        <div className="seg" role="group" aria-labelledby="view-by">
          {MODES.map((m) => (
            <button key={m.id} className={p.mode === m.id ? 'on' : ''} aria-pressed={p.mode === m.id} onClick={() => p.setMode(m.id)}>{m.label}</button>
          ))}
        </div>
        <div className="section-label sub" id="co-productions">COUNT CO-PRODUCTIONS</div>
        <div className="seg small" role="group" aria-labelledby="co-productions">
          <button className={p.attribution === 'primary' ? 'on' : ''} aria-pressed={p.attribution === 'primary'} onClick={() => p.setAttribution('primary')}>Main country only</button>
          <button className={p.attribution === 'all' ? 'on' : ''} aria-pressed={p.attribution === 'all'} onClick={() => p.setAttribution('all')}>Every country</button>
        </div>
      </div>

      <div className="search">
        <span aria-hidden="true">⌕</span>
        <input type="search" aria-label="Search countries" placeholder="Search countries…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className="tree-head">
        <button className="chk" onClick={p.clearExcluded} title="Show everything" aria-label="Show everything">
          <span aria-hidden="true">{p.excluded.size ? '–' : '✓'}</span>
        </button>
        <h3>ALL FILMS</h3>
        <button className="link" onClick={() => setHideEmpty((h) => !h)}>{hideEmpty ? 'SHOW GAPS' : 'HIDE GAPS'}</button>
        <Count n={p.tally.films.length} />
      </div>

      <div className="tree" role="list" aria-label="Continents, regions and countries">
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
            <div key={continent} role="listitem" className={'node continent' + (cOff ? ' off' : '')}>
              <div className={'row lvl0' + (isSel('continent', continent) ? ' sel' : '')}>
                <Caret open={isOpen} label={`Regions in ${continent}`} onClick={() => toggleOpen(continent)} />
                <Check on={!cOff} label={`Include ${continent}`} color={CONTINENT_COLORS[continent]} onClick={() => p.toggleExcluded(continent)} />
                <span className="globe-ic" aria-hidden="true" style={{ color: CONTINENT_COLORS[continent] }}>◍</span>
                <button className="name" aria-pressed={isSel('continent', continent)} onClick={() => p.select({ kind: 'continent', key: continent })}>{continent}</button>
                <Count n={cCount} />
              </div>
              {isOpen && visibleRegions.length > 0 && <div role="list" aria-label={`Regions in ${continent}`}>{visibleRegions.map((r) => {
                const rCount = n(p.tally.byRegion, r.region)
                const rOff = p.excluded.has(r.region)
                const rOpen = open.has(r.region) || !!q
                const watched = r.countries.filter((c) => n(p.tally.byCountry, c.iso3) > 0).length
                const total = regions.find((x) => x.region === r.region)!.countries.length
                return (
                  <div key={r.region} role="listitem" className={'node' + (rOff ? ' off' : '')}>
                    <div className={'row lvl1' + (isSel('region', r.region) ? ' sel' : '')}>
                      <Caret open={rOpen} label={`Countries in ${r.region}`} onClick={() => toggleOpen(r.region)} />
                      <Check on={!rOff} label={`Include ${r.region}`} onClick={() => p.toggleExcluded(r.region)} />
                      <button className="name mono" aria-pressed={isSel('region', r.region)} onClick={() => p.select({ kind: 'region', key: r.region })}>{r.region.toUpperCase()}</button>
                      <span className="frac">
                        <span aria-hidden="true">{watched}/{total}</span>
                        <span className="sr-only">{watched} of {total} countries, </span>
                      </span>
                      <Count n={rCount} />
                    </div>
                    {rOpen && r.countries.length > 0 && <div role="list" aria-label={`Countries in ${r.region}`}>{r.countries.map((c) => {
                      const k = n(p.tally.byCountry, c.iso3)
                      return (
                        <div key={c.iso3} role="listitem">
                          <button className={'row lvl2' + (k ? '' : ' gap') + (isSel('country', c.iso3) ? ' sel' : '')}
                            aria-pressed={isSel('country', c.iso3)} onClick={() => p.select({ kind: 'country', key: c.iso3 })}>
                            <span className={'dot ' + (k ? 'cyan' : 'hollow')} />
                            <span className="name">{c.name}</span>
                            <Count n={k} />
                          </button>
                        </div>
                      )
                    })}</div>}
                  </div>
                )
              })}</div>}
            </div>
          )
        })}
      </div>

      <div className="panel-foot">
        <span><span aria-hidden="true">▤ </span>{p.data.sourceFile}</span>
        <span className="ok">{countriesWatched} countries</span>
        {p.data.unmatched.length > 0 && <span className="err" title={p.data.unmatched.map((u) => u.title).join('\n')}>· {p.data.unmatched.length} unmatched</span>}
      </div>
      {/* These pages belong to the portfolio site, which CineMundo is part of. */}
      <nav className="legal" aria-label="Legal">
        <a href="/terms/" target="_blank" rel="noopener" aria-label="Terms (opens in a new tab)">Terms</a>
        <a href="/privacy/" target="_blank" rel="noopener" aria-label="Privacy (opens in a new tab)">Privacy</a>
      </nav>
    </aside>
  )
}
