import clsx from 'clsx'
import sharedStyles from '../Shared.module.css'
import styles from './PerspectiveShowcase.module.css'
import { useCallback, useMemo, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useSiteData } from '../../../../context/SiteDataContext'
import { useMotionPrefs } from '../../../../hooks/useMotionPrefs'
import { getLenis } from '../../../../hooks/useSmoothScroll'
import { gsap, useGSAP } from '../../../../lib/gsap'
import { PhotoLabel, Picture } from '../Views'
import { EditorialCard } from './EditorialCard'
import { MaskedDescription, MaskedHeading, MaskedMeta } from './MaskedHeading'
import { ProgressRail } from './ProgressRail'
import { buildViews, type SpaceView } from './showcaseViews'

/* -------------------------------------------------------------------------- */
/*  Perspective choreography                                                  */
/* -------------------------------------------------------------------------- */

type Pose = { x: number; y: number; z: number; ry: number; rz: number; s: number }
type PoseSet = { center: Pose; right: Pose; left: Pose; exitL: Pose; enterR: Pose }

// Each space gets an equal scroll interval, with transitions across its boundaries.
const STEP = 0.32
const W = STEP / 2

// x / y are percentages of the card's own size; z is px in the stage's 3D space.
const POSES: Record<'wide' | 'tablet' | 'mobile', PoseSet> = {
  wide: {
    center: { x: 0, y: 0, z: 70, ry: 0, rz: 0, s: 1 },
    right: { x: 68, y: 1.6, z: -170, ry: -14, rz: 2.6, s: 0.86 },
    left: { x: -68, y: -1.2, z: -170, ry: 14, rz: -2.6, s: 0.86 },
    exitL: { x: -178, y: 0, z: -430, ry: 22, rz: -4, s: 0.8 },
    enterR: { x: 178, y: 0, z: -430, ry: -22, rz: 4, s: 0.8 },
  },
  tablet: {
    center: { x: 0, y: 0, z: 54, ry: 0, rz: 0, s: 1 },
    right: { x: 62, y: 1.4, z: -150, ry: -11, rz: 2.2, s: 0.88 },
    left: { x: -62, y: -1.2, z: -150, ry: 11, rz: -2.2, s: 0.88 },
    exitL: { x: -172, y: 0, z: -380, ry: 18, rz: -3.4, s: 0.82 },
    enterR: { x: 172, y: 0, z: -380, ry: -18, rz: 3.4, s: 0.82 },
  },
  mobile: {
    center: { x: 0, y: 0, z: 36, ry: 0, rz: 0, s: 1 },
    right: { x: 68, y: 1.6, z: -120, ry: -10, rz: 2, s: 0.9 },
    left: { x: -68, y: -1.2, z: -120, ry: 10, rz: -2, s: 0.9 },
    exitL: { x: -180, y: 0, z: -330, ry: 15, rz: -3, s: 0.86 },
    enterR: { x: 180, y: 0, z: -330, ry: -15, rz: 3, s: 0.86 },
  },
}

// Poses are authored as percentages of the card's own size, then resolved to
// px with function-based values so ScrollTrigger's invalidateOnRefresh can
// re-measure them. (GSAP `xPercent` is avoided on purpose: after a rebuild or
// refresh it re-reads the computed matrix as px and would double the offset.)
const poseVars = (card: HTMLElement, p: Pose) => ({
  x: () => (p.x / 100) * card.offsetWidth,
  y: () => (p.y / 100) * card.offsetHeight,
  z: p.z,
  rotationY: p.ry,
  rotationZ: p.rz,
  scale: p.s,
})

/* -------------------------------------------------------------------------- */
/*  Section                                                                   */
/* -------------------------------------------------------------------------- */

export function PerspectiveShowcase() {
  const sectionRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const { reducedMotion } = useMotionPrefs()
  const { halls } = useSiteData()
  const views = useMemo(() => buildViews(halls), [halls])

  const goTo = useCallback((index: number) => {
    const section = sectionRef.current
    const panel = panelRef.current
    if (!section || !panel) return
    const travel = Math.max(0, section.offsetHeight - panel.offsetHeight)
    const top = window.scrollY + section.getBoundingClientRect().top
    const y = top + travel * ((index + 0.5) / views.length)
    const lenis = getLenis()
    if (lenis) lenis.scrollTo(y, { duration: 1.05 })
    else window.scrollTo({ top: y, behavior: 'smooth' })
  }, [views.length])

  useGSAP(() => {
    const section = sectionRef.current
    const panel = panelRef.current
    if (!section || !panel || reducedMotion) return

    const mm = gsap.matchMedia()
    const setup = (poses: PoseSet) => {
      const q = gsap.utils.selector(panel)
      const cards = q('[data-card]') as HTMLElement[]
      const shades = q('[data-card-shade]') as HTMLElement[]
      const medias = q('[data-card-media]') as HTMLElement[]
      const fills = q('[data-rail-fill]') as HTMLElement[]
      const stage = q('[data-stage]')[0] as HTMLElement
      const count = cards.length

      let current = -1
      const syncActive = ({ progress }: { progress: number }) => {
        const next = Math.min(count - 1, Math.floor(progress * count))
        if (next !== current) {
          current = next
          setActive(next)
        }
      }
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: syncActive,
          onRefresh: syncActive,
        },
      })

      const drift = (i: number, fraction: number) => () => fraction * cards[i].offsetWidth
      // --- Initial arrangement: centre card forward, neighbours tilted in depth ---
      cards.forEach((card, i) => {
        const pose = i === 0 ? poses.center : i === 1 ? poses.right : i === count - 1 ? poses.left : poses.enterR
        gsap.set(card, { ...poseVars(card, pose), autoAlpha: pose === poses.enterR ? 0 : 1 })
        gsap.set(shades[i], { opacity: i === 0 ? 0 : 0.34 })
        gsap.set(medias[i], { x: i === 1 ? drift(i, -0.06) : 0, scale: i === 1 ? 1.1 : 1.08 })
      })
      gsap.set(fills, { scaleX: 0 })

      // Arrival settle as the panel locks to the viewport.
      tl.fromTo(stage, { scale: 0.975, y: 20 }, { scale: 1, y: 0, duration: 0.075, ease: 'power2.out', immediateRender: false }, 0)

      const exitDur = 0.4 * W
      const reenterDur = 0.62 * W
      const reenterAt = exitDur + 0.015

      const transition = (k: number, t: number) => {
        const out = k
        const inc = k + 1
        const leaving = (k + count - 1) % count
        const entering = (k + 2) % count
        const outPose = (p: Pose) => poseVars(cards[out], p)
        const incPose = (p: Pose) => poseVars(cards[inc], p)
        // Outgoing centre card glides left, recedes and settles as the left panel.
        tl.fromTo(cards[out], outPose(poses.center), { ...outPose(poses.left), duration: W, ease: 'power2.inOut', immediateRender: false }, t)
        tl.fromTo(shades[out], { opacity: 0 }, { opacity: 0.34, duration: W, ease: 'power1.inOut', immediateRender: false }, t)
        tl.fromTo(medias[out], { x: 0, scale: 1.08 }, { x: drift(out, 0.06), scale: 1.1, duration: W, ease: 'power1.inOut', immediateRender: false }, t)

        // Incoming right card advances to centre: scales up, straightens, comes forward.
        tl.fromTo(cards[inc], incPose(poses.right), { ...incPose(poses.center), duration: W, ease: 'power2.inOut', immediateRender: false }, t)
        tl.fromTo(shades[inc], { opacity: 0.34 }, { opacity: 0, duration: W, ease: 'power1.inOut', immediateRender: false }, t)
        tl.fromTo(medias[inc], { x: drift(inc, -0.06), scale: 1.1 }, { x: 0, scale: 1.08, duration: W, ease: 'power2.out', immediateRender: false }, t)

        // The previous neighbour exits while the next preview enters from the right.
        tl.fromTo(cards[leaving], { ...poseVars(cards[leaving], poses.left), autoAlpha: 1 },
          { ...poseVars(cards[leaving], poses.exitL), autoAlpha: 0, duration: exitDur, ease: 'power1.in', immediateRender: false }, t)
        tl.fromTo(cards[entering], { ...poseVars(cards[entering], poses.enterR), autoAlpha: 0 },
          { ...poseVars(cards[entering], poses.right), autoAlpha: 1, duration: reenterDur, ease: 'power2.out', immediateRender: false }, t + reenterAt)
        tl.set(medias[entering], { x: drift(entering, -0.06), scale: 1.1 }, t + reenterAt)
      }

      fills.forEach((fill, i) => {
        const start = (i + 1) * STEP - W / 2
        transition(i, start)
        tl.to(fill, { scaleX: 1, duration: W }, start)
      })
      tl.to({}, { duration: count * STEP }, 0)

      // Preload the card photography before the scrub engages; then re-measure.
      let disposed = false
      const ready = views.map(({ src }) => {
        const img = new Image()
        img.src = src.split('#')[0]
        return img.decode()
      })
      Promise.allSettled([...ready, document.fonts.ready]).then(() => {
        if (!disposed) tl.scrollTrigger?.refresh()
      })
      return () => { disposed = true }
    }

    mm.add(
      {
        motion: '(prefers-reduced-motion: no-preference)',
        wide: '(min-width: 1201px)',
        tablet: '(min-width: 961px) and (max-width: 1200px)',
        mobile: '(max-width: 960px)',
      },
      ctx => {
        if (!ctx.conditions?.motion) return
        return setup(ctx.conditions.wide ? POSES.wide : ctx.conditions.tablet ? POSES.tablet : POSES.mobile)
      },
    )
    return () => { mm.revert() }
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
          <p className={styles.staticMeta}>{view.meta}</p>
          <a data-link className={sharedStyles.link} href={view.href}>{view.cta} <ArrowUpRight /></a>
        </div>
      </article>)}
    </section>
  }

  const current = views[active]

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

      <div className={styles.copy}>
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
        <div className={styles.metaRow}>
          <span className={styles.metaSlot}>
            {views.map((view, i) => <span key={view.id} data-meta-layer={i} aria-hidden={active !== i}>
              <MaskedMeta>{view.number} — {view.label} · {view.meta}</MaskedMeta>
            </span>)}
          </span>
          <span className={styles.metaRule} aria-hidden="true" />
          <a data-link className={sharedStyles.link} href={current.href}>{current.cta} <ArrowUpRight /></a>
        </div>
        <ProgressRail views={views} active={active} onSelect={goTo} />
      </div>
    </div>
  </section>
}

export type { SpaceView }
