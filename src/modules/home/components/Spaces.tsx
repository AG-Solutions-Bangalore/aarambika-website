import clsx from 'clsx'
import sharedStyles from './Shared.module.css'
import viewsStyles from './Views.module.css'
import styles from './Spaces.module.css'
import tourStyles from './Tour.module.css'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Box, Minus, Plus, RotateCcw, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { HALL, ROOF } from '../../../constant/site'
import { Dialog, PhotoLabel, Picture } from './Views'
import { headerHeight, jumpTo } from './useJourney'
import type { OpenForm } from './RequestForm'

const views = [
  { title: 'Grand Convention Hall', label: 'Grand Hall', src: HALL, href: '/spaces/hall', area: 'grand-hall',
    text: 'A 30-foot timber ceiling and tall arched windows frame the ceremony. The hall accommodates up to 400 guests including dining, subject to confirmation.' },
  { title: 'Rooftop Garden', label: 'Rooftop', src: ROOF, href: '/spaces/roof-garden', area: 'rooftop-garden',
    text: 'Gather under open skies for a smaller ceremony or an evening reception. Ask our team about terrace seating and separate rooftop dining.' },
]

/**
 * Interactive look-around viewer. The WebGL photo stage is only created while
 * this dialog is open (and only on capable, hover-sized screens), so scrolling
 * the page never pays for a second WebGL context.
 */
function Explorer({ index, close }: { index: number; close: () => void }) {
  const [active, setActive] = useState(index)
  const [zoom, setZoom] = useState(0.32)
  const [angle, setAngle] = useState(0)
  const [tilt, setTilt] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const camera = useRef<ReturnType<typeof import('./camera').createCamera> | null>(null)
  const clamp = (v: number) => Math.max(-1, Math.min(1, v))
  const reset = () => { setAngle(0); setTilt(0); setZoom(0.32) }

  const refresh = useCallback(() => {
    const el = host.current
    if (!el) return
    const view = views[active]
    if (camera.current) camera.current.show(el, view.src, zoom, angle, tilt)
    else el.style.transform = 'scale(' + (1 + zoom * 0.55) + ') translate(' + angle * 8 + '%, ' + tilt * 8 + '%)'
  }, [active, angle, tilt, zoom])

  // The WebGL photo stage is created once when the viewer opens, never while
  // the page is merely being scrolled.
  useLayoutEffect(() => {
    let live = true
    const hostEl = host.current
    if (!hostEl || !('WebGL2RenderingContext' in window)) return
    import('./camera').then(({ createCamera }) => {
      if (!live) return
      camera.current = createCamera()
      refresh()
    }).catch(() => { /* Keep the CSS photo fallback below. */ })
    return () => {
      live = false
      camera.current?.dispose()
      camera.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useLayoutEffect(() => {
    refresh()
    window.addEventListener('resize', refresh)
    return () => window.removeEventListener('resize', refresh)
  }, [refresh])

  return <Dialog className={viewsStyles.explorer} label="Explore spaces" close={close}>
    <button className={clsx(sharedStyles.close, sharedStyles.circle)} onClick={close} aria-label="Exit viewer"><X /></button>
    <div className={styles.pan} onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
      setAngle(x => clamp(x - e.movementX / 240))
      setTilt(y => clamp(y + e.movementY / 200))
    }}>
      <div ref={host} key={active} data-frame className={sharedStyles.frame}><Picture src={views[active].src} alt={views[active].title} eager /></div>
    </div>
    <div className={styles.viewControls}>
      <p>Concept render · Drag to look around</p>
      <div data-actions className={sharedStyles.actions}>{views.map((view, i) => <button data-link className={sharedStyles.link} aria-pressed={i === active} key={view.area} onClick={() => { setActive(i); reset() }}>{view.label}</button>)}</div>
      <div data-actions className={sharedStyles.actions}>
        <button className={sharedStyles.circle} aria-label="Look left" onClick={() => setAngle(clamp(angle - 0.25))}><ChevronLeft /></button>
        <button className={sharedStyles.circle} aria-label="Zoom out" onClick={() => setZoom(Math.max(0, zoom - 0.25))}><Minus /></button>
        <button className={sharedStyles.circle} aria-label="Reset view" onClick={reset}><RotateCcw /></button>
        <button className={sharedStyles.circle} aria-label="Zoom in" onClick={() => setZoom(Math.min(1.4, zoom + 0.25))}><Plus /></button>
        <button className={sharedStyles.circle} aria-label="Look right" onClick={() => setAngle(clamp(angle + 0.25))}><ChevronRight /></button>
      </div>
    </div>
  </Dialog>
}

export function Spaces({ roof, setRoof, open, refresh }: {
  roof: boolean; setRoof: (roof: boolean) => void; open: OpenForm; refresh: () => void
}) {
  const section = useRef<HTMLElement>(null)
  const [explore, setExplore] = useState(false)
  const current = views[Number(roof)]
  const select = (next: boolean) => {
    const el = section.current!
    // Same travel formula as useJourney: height of the section minus the sticky panel.
    const travel = el.offsetHeight - (el.firstElementChild?.getBoundingClientRect().height ?? 0)
    if (travel > 1) jumpTo(el, -headerHeight() + (next ? travel : 0))
    setRoof(next)
  }
  useLayoutEffect(() => { if (!explore) refresh() }, [roof, explore, refresh])
  return <section data-rooms data-dark className={clsx(styles.rooms, sharedStyles.dark)} id="spaces" ref={section}>
    <div className={styles.roomPanel}>
      <div data-room-visual data-frame className={clsx(styles.roomVisual, sharedStyles.frame)} data-roof={roof}>
        <div className={styles.roomMedia} data-room-media>
          <Picture key={current.src} src={current.src} alt={current.title} />
        </div>
      </div>
      <div data-wrap data-room-content className={clsx(sharedStyles.wrap, styles.roomContent)}>
        <div data-sequence className={tourStyles.choices} role="group" aria-label="Choose a space">{views.map((view, i) =>
          <button key={view.area} aria-pressed={Number(roof) === i} onClick={() => select(i === 1)}>{view.label}</button>)}</div>
        <div aria-live="polite"><h2 key={String(roof)}>{roof ? <>Rooftop <em>Garden</em></> : <>Grand<br /><em>Convention Hall</em></>}</h2>
          <p><span key={current.src} className={tourStyles.selection}>{current.text}</span></p></div>
        <div data-actions className={sharedStyles.actions}>
          <a data-btn className={sharedStyles.btn} href={current.href}>View {roof ? 'rooftop' : 'hall'} <ArrowUpRight /></a>
          <button data-link className={sharedStyles.link} onClick={() => open(roof ? { kind: 'enquire', message: 'I’d like to ask about the rooftop garden.' } : { kind: 'booking', areaId: current.area })}>{roof ? 'Enquiry' : 'Booking'} <ArrowUpRight /></button>
        </div>
      </div>
      <button data-link className={clsx(styles.explore, sharedStyles.link)} onClick={() => setExplore(true)}><Box /> Explore view</button>
      <PhotoLabel src={current.src} />
    </div>
    {explore && <Explorer index={Number(roof)} close={() => setExplore(false)} />}
  </section>
}
