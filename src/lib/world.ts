import { feature } from 'topojson-client'
import { geoArea, geoCentroid } from 'd3-geo'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type { Topology, GeometryCollection } from 'topojson-specification'
import world from 'world-atlas/countries-50m.json'
import type { Country } from '../types'

export interface CountryFeature extends Feature<Polygon | MultiPolygon> {
  id: string
  iso3: string | null
  /** centroid of the largest polygon, so France isn't pulled toward French Guiana */
  center: { lat: number; lng: number }
}

export function buildFeatures(countries: Record<string, Country>): CountryFeature[] {
  const byMapId = new Map<string, string>()
  for (const [iso3, c] of Object.entries(countries)) if (c.mapId) byMapId.set(c.mapId, iso3)

  const topo = world as unknown as Topology<{ countries: GeometryCollection }>
  const fc = feature(topo, topo.objects.countries) as unknown as { features: Feature<Polygon | MultiPolygon>[] }

  return fc.features
    .filter((f) => f.id !== '010') // Antarctica: no films, lots of pixels
    .map((f) => {
      let main: Feature<Polygon | MultiPolygon> = f
      if (f.geometry.type === 'MultiPolygon') {
        let best = -1
        for (const coords of f.geometry.coordinates) {
          const part: Feature<Polygon> = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: coords } }
          const a = geoArea(part)
          if (a > best) { best = a; main = part }
        }
      }
      const [lng, lat] = geoCentroid(main)
      return { ...f, id: String(f.id), iso3: byMapId.get(String(f.id)) ?? null, center: { lat, lng } }
    })
}

/** Mean position of several points on a sphere. */
export function sphericalMean(points: { lat: number; lng: number }[]): { lat: number; lng: number } {
  let x = 0, y = 0, z = 0
  for (const p of points) {
    const la = (p.lat * Math.PI) / 180, lo = (p.lng * Math.PI) / 180
    x += Math.cos(la) * Math.cos(lo); y += Math.cos(la) * Math.sin(lo); z += Math.sin(la)
  }
  const lng = Math.atan2(y, x), lat = Math.atan2(z, Math.hypot(x, y))
  return { lat: (lat * 180) / Math.PI, lng: (lng * 180) / Math.PI }
}
