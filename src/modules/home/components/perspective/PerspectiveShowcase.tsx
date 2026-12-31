import clsx from 'clsx'
import sharedStyles from '../Shared.module.css'
import styles from './PerspectiveShowcase.module.css'
import { useMemo, useRef, useState } from 'react'
import { useSiteData } from '../../../../context/SiteDataContext'
import { useMotionPrefs } from '../../../../hooks/useMotionPrefs'
import { gsap, ScrollTrigger, useGSAP } from '../../../../lib/gsap'
import { PhotoLabel, Picture } from '../Views'
import { createCardPhysics } from './cardPhysics'
import { EditorialCard } from './EditorialCard'
import { MaskedDescription, MaskedHeading } from './MaskedHeading'
import { buildViews, type SpaceView } from './showcaseViews'

export function PerspectiveShowcase() {
  const sectionRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(-1)
  const { reducedMotion } = useMotionPrefs()
  const { halls } = useSiteData()
  const views = useMemo(() => buildViews(halls), [halls])

  useGSAP(() => {
    const section = sectionRef.current
    const panel = panelRef.current
    if (!section || !panel || reducedMotion) return

    const cards = Array.from(panel.querySelectorAll<HTMLElement>('[data-card]'))
    // Start the opening after a short scroll, then use equal intervals.
    const indexAt = (progress: number) => Math.floor(progress * cards.length + 0.82) - 1
    let index = -1
    const createScene = () => createCardPhysics(cards.length, cards[0].offsetWidth, panel.clientWidth, panel.clientHeight, index)
    let scene = createScene()
    let caption: number | undefined

    function paint() {
      let nearest = -1
      let distance = Infinity
      scene.cards.forEach((card, i) => {
        const style = cards[i].style
        const visible = scene.visible(card)
        style.visibility = visible ? 'visible' : 'hidden'
        if (visible) {
          const { position, angle } = card.body
          style.transform = `translate3d(${position.x}px, ${position.y}px, 0) rotate(${angle}rad) scale(${card.scale})`
          if (card.scale > 0.8 && Math.abs(position.x) < distance) {
            nearest = i
            distance = Math.abs(position.x)
          }
        }
      })

      // Keep the outgoing caption until a full-size card takes the centre.
      // Only the six-card overview should have no caption.
      if (nearest < 0 && index >= 0) return
      if (caption !== nearest) {
        caption = nearest
        setActive(nearest)
      }
    }

    function tick(_time: number, delta: number) {
      if (scene.advance(delta)) gsap.ticker.remove(tick)
      paint()
    }

    paint()
    ScrollTrigger.create({
      trigger: section,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate({ progress }) {
        const next = indexAt(progress)
        if (next === index) return
        index = next
        scene.moveTo(next)
        gsap.ticker.add(tick)
      },
      onRefresh({ progress }) {
        gsap.ticker.remove(tick)
        index = indexAt(progress)
        scene = createScene()
        paint()
      },
    })
    return () => { gsap.ticker.remove(tick) }
  }, { scope: sectionRef, dependencies: [reducedMotion, views], revertOnUpdate: true })

  /* ---------- Reduced motion: plain editorial sequence, no pinning ---------- */
  if (reducedMotion) {
    return <section id="showcase" data-perspective className={clsx(styles.section, styles.sectionStatic)} aria-label="Signature spaces">
      {views.map(view => <article key={view.id} className={styles.staticRow}>
        <figure>
          <div data-frame className={sharedStyles.frame}><Picture src={view.src} alt={view.imageAlt} /></div>
          <PhotoLabel src={view.src} />
        </figure>
        <div>
          <p className={styles.staticEyebrow}>{view.number} — {view.label}</p>
          <h2>{view.lines.map((line, i) => line.em ? <em key={i}>{line.text}</em> : <span key={i}>{line.text} </span>)}</h2>
          <p>{view.text}</p>
        </div>
      </article>)}
    </section>
  }

  return <section ref={sectionRef} id="showcase" data-perspective data-active={active} className={styles.section} aria-label="Signature spaces">
    <div ref={panelRef} className={styles.panel}>
      <p className={styles.kicker} aria-hidden="true">
        <span>Signature spaces</span>
        <span className={styles.kickerRule} />
        <span>Aarambika, Bengaluru</span>
      </p>

      <div className={styles.stage} data-stage aria-hidden="true">
        {views.map((view, i) => <EditorialCard key={view.id} view={view} index={i} />)}
      </div>

      <div data-copy aria-hidden={active < 0} className={styles.copy}>
        <div className={styles.textLayers}>
          {views.map((view, i) => <div key={view.id} data-heading-layer={i} aria-hidden={active !== i}>
            <MaskedHeading lines={view.lines} title={view.title} />
          </div>)}
        </div>
        <div className={styles.textLayers}>
          {views.map((view, i) => <div key={view.id} data-desc-layer={i} aria-hidden={active !== i}>
            <MaskedDescription text={view.text} />
          </div>)}
        </div>
      </div>
    </div>
  </section>
}

export type { SpaceView }
