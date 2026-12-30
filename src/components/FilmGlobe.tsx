import { useEffect, useRef } from 'react'
import Globe, { type GlobeInstance } from 'globe.gl'
import * as THREE from 'three'
import type { CountryFeature } from '../lib/world'
import { stepColor, withAlpha } from '../lib/colors'
import { reducedMotion } from '../lib/motion'

export interface GlobeLabel {
  key: string
  lat: number
  lng: number
  count: number
  text: string
  selected: boolean
}

export interface GlobeArc {
  startLat: number
  startLng: number
  endLat: number
  endLng: number
}

interface Props {
  /** what screen readers say about the globe */
  description: string
  features: CountryFeature[]
  /** count for the polygon's group (country, region or continent, depending on mode) */
  valueOf: (f: CountryFeature) => number
  isSelected: (f: CountryFeature) => boolean
  tooltip: (f: CountryFeature) => string
  labels: GlobeLabel[]
  rings: { lat: number; lng: number }[]
  arcs: GlobeArc[]
  focus: { lat: number; lng: number; altitude?: number } | null
  autoRotate: boolean
  onPick: (f: CountryFeature | null) => void
}

export default function FilmGlobe(props: Props) {
  const host = useRef<HTMLDivElement>(null)
  const globe = useRef<GlobeInstance | null>(null)
  const latest = useRef(props)
  latest.current = props

  // create once
  useEffect(() => {
    const el = host.current!
    const g = new Globe(el, { animateIn: !reducedMotion() })
      .backgroundColor('rgba(0,0,0,0)')
      .showGraticules(true)
      .showAtmosphere(true)
      .atmosphereColor('#3b82f6')
      .atmosphereAltitude(0.18)
      .polygonsTransitionDuration(450)
      .polygonStrokeColor(() => 'rgba(96,165,250,0.75)')
      .polygonSideColor(() => 'rgba(34,211,238,0.12)')
      .polygonLabel((d) => latest.current.tooltip(d as CountryFeature))
      .onPolygonClick((d) => latest.current.onPick(d as CountryFeature))
      .onGlobeClick(() => latest.current.onPick(null))
      .htmlElement((d) => {
        const l = d as GlobeLabel
        const div = document.createElement('div')
        div.className = 'globe-badge' + (l.selected ? ' selected' : '')
        div.innerHTML = `<span class="dot"></span><span class="txt">${l.text}</span><span class="num">${l.count}</span>`
        return div
      })
      .htmlAltitude(0.02)
      .htmlElementVisibilityModifier((el, visible) => { el.style.opacity = visible ? '1' : '0' })
      .ringColor(() => (t: number) => `rgba(103,232,249,${1 - t})`)
      .ringMaxRadius(4)
      .ringPropagationSpeed(2.5)
      .ringRepeatPeriod(900)
      .arcColor(() => ['rgba(250,204,21,0.95)', 'rgba(251,146,60,0.95)'])
      .arcDashLength(0.35)
      .arcDashGap(0.15)
      .arcDashAnimateTime(1800)
      .arcStroke(0.6)
      .arcAltitudeAutoScale(0.4)

    const mat = g.globeMaterial() as THREE.MeshPhongMaterial
    mat.color = new THREE.Color('#050b1c')
    mat.emissive = new THREE.Color('#06122b')
    mat.shininess = 4

    // star field
    const starGeo = new THREE.BufferGeometry()
    const pos: number[] = []
    for (let i = 0; i < 2500; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(900 + Math.random() * 600)
      pos.push(v.x, v.y, v.z)
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.scene().add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x8aa4d6, size: 1.1, sizeAttenuation: false, transparent: true, opacity: 0.6 })))

    g.pointOfView({ lat: 25, lng: -40, altitude: 2.3 })
    const controls = g.controls()
    controls.autoRotateSpeed = 0.35

    const ro = new ResizeObserver(() => g.width(el.clientWidth).height(el.clientHeight))
    ro.observe(el)
    globe.current = g
    return () => { ro.disconnect(); g._destructor?.(); el.innerHTML = '' }
  }, [])

  useEffect(() => { globe.current?.polygonsData(props.features) }, [props.features])

  // restyle polygons whenever the counts / selection change
  useEffect(() => {
    const g = globe.current
    if (!g) return
    g.polygonCapColor((d) => {
      const f = d as CountryFeature
      const n = props.valueOf(f)
      const base = stepColor(n)
      if (props.isSelected(f)) return n > 0 ? withAlpha(base, 1) : withAlpha('#17375c', 0.95)
      return n > 0 ? withAlpha(base, 0.88) : withAlpha(base, 0.85)
    })
      .polygonAltitude((d) => {
        const f = d as CountryFeature
        const n = props.valueOf(f)
        if (props.isSelected(f)) return 0.04 + Math.log10(n + 1) * 0.02
        return n > 0 ? 0.008 + Math.log10(n + 1) * 0.014 : 0.004
      })
      .polygonStrokeColor((d) => (props.isSelected(d as CountryFeature) ? '#e0f2fe' : 'rgba(96,165,250,0.7)'))
  }, [props.valueOf, props.isSelected, props.features])

  useEffect(() => { globe.current?.htmlElementsData(props.labels) }, [props.labels])
  useEffect(() => { globe.current?.ringsData(reducedMotion() ? [] : props.rings) }, [props.rings])
  useEffect(() => { globe.current?.arcsData(props.arcs) }, [props.arcs])
  useEffect(() => {
    const c = globe.current?.controls()
    if (c) c.autoRotate = props.autoRotate
  }, [props.autoRotate])
  useEffect(() => {
    if (props.focus) globe.current?.pointOfView({ altitude: 1.9, ...props.focus }, reducedMotion() ? 0 : 1100)
  }, [props.focus])

  return <div ref={host} className="globe-host" role="img" aria-label={props.description} />
}
