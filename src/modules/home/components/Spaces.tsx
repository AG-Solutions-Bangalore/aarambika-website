import clsx from 'clsx'
import sharedStyles from './Shared.module.css'
import viewsStyles from './Views.module.css'
import styles from './Spaces.module.css'
import tourStyles from './Tour.module.css'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Box, Minus, Plus, RotateCcw, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { useSiteData } from '../../../context/SiteDataContext'
import { buildViews } from './perspective/showcaseViews'
import { Dialog, PhotoLabel, Picture } from './Views'

type HallView = {
  id: string
  number: string
  title: string
  label: string
  lines: { text: string; em?: boolean }[]
  src: string
  alt: string
  area: string
  text: string
}

function buildHallViews(halls: Parameters<typeof buildViews>[0]): HallView[] {
  return buildViews(halls).map(view => ({
    id: view.id,
    number: view.number,
    title: view.title,
    label: view.label,
    lines: view.lines,
    src: view.src,
    alt: view.imageAlt,
    area: view.id,
    text: view.text,
  }))
}

/**
 * Interactive look-around viewer. The WebGL photo stage is only created while
 * this dialog is open (and only on capable, hover-sized screens), so scrolling
 * the page never pays for a second WebGL context.
 */
function Explorer({ index, views, close }: { index: number; views: HallView[]; close: () => void }) {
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
  }, [active, angle, tilt, zoom, views])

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

  const view = views[active]
  const venuePhoto = /^https?:|\/assets\/images\//i.test(view.src)

  return <Dialog className={viewsStyles.explorer} label="Explore spaces" close={close}>
    <button className={clsx(sharedStyles.close, sharedStyles.circle)} onClick={close} aria-label="Exit viewer"><X /></button>
    <div className={styles.pan} onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
      setAngle(x => clamp(x - e.movementX / 240))
      setTilt(y => clamp(y + e.movementY / 200))
    }}>
      <div ref={host} key={active + view.src} data-frame className={sharedStyles.frame}><Picture src={view.src} alt={view.alt} eager /></div>
    </div>
    <div className={styles.viewControls}>
      <p>{venuePhoto ? 'Aarambika venue' : 'Concept render'} · Drag to look around</p>
      <div data-actions className={sharedStyles.actions}>{views.map((item, i) => <button data-link className={sharedStyles.link} aria-pressed={i === active} key={item.area + item.label} onClick={() => { setActive(i); reset() }}>{item.label}</button>)}</div>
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

export function Spaces({ roof, refresh }: {
  roof: boolean; refresh: () => void
}) {
  const section = useRef<HTMLElement>(null)
  const [explore, setExplore] = useState(false)
  const [picked, setPicked] = useState<{ index: number; roof: boolean } | null>(null)
  const { halls } = useSiteData()
  const views = useMemo(() => buildHallViews(halls), [halls])
  // Scrolling switches between the hall and the rooftop garden; the index lets
  // guests browse all six spaces without leaving the panel. A pick stays active
  // until the scroll position moves the section into its other half.
  const chosen = picked && picked.roof === roof ? picked.index : null
  const activeIndex = Math.min(chosen ?? (roof ? 1 : 0), Math.max(views.length - 1, 0))
  const current = views[activeIndex]
  useLayoutEffect(() => { if (!explore) refresh() }, [roof, picked, explore, refresh, views])

  return <section data-rooms data-dark className={clsx(styles.rooms, sharedStyles.dark)} id="spaces" ref={section}>
    <div className={styles.roomPanel}>
      <div data-room-visual data-frame className={clsx(styles.roomVisual, sharedStyles.frame)} data-roof={activeIndex === 1}>
        <div className={styles.roomMedia} data-room-media>
          <Picture key={current.src} src={current.src} alt={current.alt} />
        </div>
      </div>
      <span key={current.number + activeIndex} className={styles.roomGhost} aria-hidden="true">{current.number}</span>
      <div data-wrap data-room-content className={styles.roomContent}>
        <div aria-live="polite"><h2 key={current.title + activeIndex}>
          <span>{current.lines[0].text}</span><br /><em>{current.lines[1].text}</em>
        </h2>
          <p><span key={current.id + activeIndex} className={tourStyles.selection}>{current.text}</span></p></div>
      </div>
      <div className={styles.roomTabs} role="group" aria-label="Browse all six spaces">
        {views.map((view, index) => <button
          key={view.id}
          type="button"
          className={styles.roomTab}
          aria-pressed={activeIndex === index}
          onClick={() => setPicked({ index, roof })}
        >
          <span>{view.number}</span>{view.label}
        </button>)}
      </div>
      <button data-link className={clsx(styles.explore, sharedStyles.link)} onClick={() => setExplore(true)}><Box /> Explore view</button>
      <PhotoLabel src={current.src} />
    </div>
    {explore && <Explorer index={activeIndex} views={views} close={() => setExplore(false)} />}
  </section>
}
