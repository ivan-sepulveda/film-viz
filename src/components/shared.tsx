import type { ReactNode } from 'react'

export function flag(iso2: string | null | undefined): string {
  if (!iso2 || iso2.length !== 2) return '🏳'
  return String.fromCodePoint(...[...iso2.toUpperCase()].map((ch) => 0x1f1a5 + ch.charCodeAt(0)))
}

/** Words that screen readers say but the page doesn't show. */
export function Spoken({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>
}
