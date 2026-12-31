import clsx from 'clsx'
import sharedStyles from './Shared.module.css'
import viewsStyles from './Views.module.css'
import styles from './Spaces.module.css'
import tourStyles from './Tour.module.css'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Box, Minus, Plus, RotateCcw, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { HALL, ROOF, SITE_META } from '../../../constant/site'
import { hallCover, type Hall } from '../../../lib/api'
import { useSiteData } from '../../../context/SiteDataContext'
import { Dialog, PhotoLabel, Picture } from './Views'
import { headerHeight, jumpTo } from './useJourney'
import type { OpenForm } from './RequestForm'

type HallView = {
  title: string
  label: string
  src: string
  href: string
  area: string
  text: string
}

const fallbackViews: HallView[] = [
  { title: 'About Aarambika', label: 'Grand Hall', src: HALL, href: '/spaces/hall', area: 'grand-hall',
    text: "Aarambika is thoughtfully designed as a distinctive destination where nature, elegance and celebration come together. Inspired by Bali's serene beauty, our venue offers a refreshing atmosphere with beautiful architecture, lush greenery and thoughtfully designed spaces for weddings, family gatherings and special occasions." },
  { title: 'About Aarambika', label: 'Rooftop', src: ROOF, href: '/spaces/roof-garden', area: 'rooftop-garden',
    text: `Located at ${SITE_META.location}, Aarambika brings together beautiful event spaces, dining experiences and welcoming surroundings in one destination. Whether it's an intimate gathering or a grand celebration, we aim to make every occasion meaningful, comfortable and truly memorable.` },
]

function buildHallViews(halls: Hall[]): HallView[] {
  if (!halls.length) return fallbackViews
  const grand = halls.find(hall => /grand.*(hall|convention)|convention.*hall/i.test(hall.hall))
    ?? halls.find(hall => /hall/i.test(hall.hall) && !/dining|rooftop/i.test(hall.hall))
    ?? halls[0]
  const rooftop = halls.find(hall => /rooftop.*garden/i.test(hall.hall))
    ?? halls.find(hall => /rooftop|terrace|garden/i.test(hall.hall) && !/dining/i.test(hall.hall))
    ?? halls.find(hall => hall.id !== grand.id)

  const first: HallView = {
    ...fallbackViews[0],
    label: /grand|convention/i.test(grand.hall) ? 'Grand Hall' : grand.hall,
    src: hallCover(grand, fallbackViews[0].src),
    area: String(grand.id),
  }
  if (!rooftop) return [first, fallbackViews[1]]
  const second: HallView = {
    ...fallbackViews[1],
    label: /rooftop.*garden/i.test(rooftop.hall) ? 'Rooftop' : rooftop.hall,
    src: hallCover(rooftop, fallbackViews[1].src),
    area: String(rooftop.id),
  }
  return [first, second]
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
      <div ref={host} key={active + view.src} data-frame className={sharedStyles.frame}><Picture src={view.src} alt={view.title} eager /></div>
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

export function Spaces({ roof, setRoof, open, refresh }: {
  roof: boolean; setRoof: (roof: boolean) => void; open: OpenForm; refresh: () => void
}) {
  const section = useRef<HTMLElement>(null)
  const [explore, setExplore] = useState(false)
  const { halls } = useSiteData()
  const views = useMemo(() => buildHallViews(halls), [halls])
  const activeIndex = Math.min(Number(roof), views.length - 1)
  const current = views[activeIndex]
  const select = (next: boolean) => {
    const el = section.current!
    // Same travel formula as useJourney: height of the section minus the sticky panel.
    const travel = el.offsetHeight - (el.firstElementChild?.getBoundingClientRect().height ?? 0)
    if (travel > 1) jumpTo(el, -headerHeight() + (next ? travel : 0))
    setRoof(next)
  }
  useLayoutEffect(() => { if (!explore) refresh() }, [roof, explore, refresh, views])

  return <section data-rooms data-dark className={clsx(styles.rooms, sharedStyles.dark)} id="spaces" ref={section}>
    <div className={styles.roomPanel}>
      <div data-room-visual data-frame className={clsx(styles.roomVisual, sharedStyles.frame)} data-roof={activeIndex === 1}>
        <div className={styles.roomMedia} data-room-media>
          <Picture key={current.src} src={current.src} alt={current.title} />
        </div>
      </div>
      <div data-wrap data-room-content className={styles.roomContent}>
        <div data-sequence className={tourStyles.choices} role="group" aria-label="Choose a space">{views.map((view, i) =>
          <button key={view.area + view.label} aria-pressed={activeIndex === i} onClick={() => select(i === 1)}>{view.label}</button>)}</div>
        <div aria-live="polite"><h2 key={current.title + activeIndex}>{current.title}</h2>
          <p><span key={current.src} className={tourStyles.selection}>{current.text}</span></p></div>
        <div data-actions className={sharedStyles.actions}>
          <a data-btn className={sharedStyles.btn} href={current.href}>View {activeIndex === 1 ? 'rooftop' : 'hall'} <ArrowUpRight /></a>
          <button data-link className={sharedStyles.link} onClick={() => open(activeIndex === 1 ? { kind: 'enquire', message: "I'd like to ask about the rooftop garden." } : { kind: 'booking', areaId: current.area })}>{activeIndex === 1 ? 'Enquiry' : 'Booking'} <ArrowUpRight /></button>
        </div>
      </div>
      <button data-link className={clsx(styles.explore, sharedStyles.link)} onClick={() => setExplore(true)}><Box /> Explore view</button>
      <PhotoLabel src={current.src} />
    </div>
    {explore && <Explorer index={activeIndex} views={views} close={() => setExplore(false)} />}
  </section>
}
