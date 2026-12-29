export const STEPS = [
  { min: 0, label: '0', color: '#0b1631' },
  { min: 1, label: '1', color: '#0c4a6e' },
  { min: 2, label: '2–4', color: '#0e7490' },
  { min: 5, label: '5–9', color: '#06b6d4' },
  { min: 10, label: '10–19', color: '#67e8f9' },
  { min: 20, label: '20+', color: '#ccfbf1' },
]

export function stepColor(n: number): string {
  let c = STEPS[0].color
  for (const s of STEPS) if (n >= s.min) c = s.color
  return c
}

export const CONTINENT_COLORS: Record<string, string> = {
  'North America': '#38bdf8',
  'South America': '#34d399',
  Europe: '#a78bfa',
  Africa: '#fb923c',
  Asia: '#f472b6',
  Oceania: '#facc15',
  Antarctica: '#94a3b8',
}

export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
