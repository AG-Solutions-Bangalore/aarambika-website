import { useCallback, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { ENTRANCES, FOUNTAIN, GATE } from '../../../constant/site'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { getLenis } from '../../../hooks/useSmoothScroll'
import { gsap, useGSAP } from '../../../lib/gsap'
import { revealFromHero, ScrollCue } from './HeroScrollTransition'
import styles from './PropertyHighlights.module.css'
import { PhotoLabel, Picture } from './Views'
import type { OpenForm } from './RequestForm'

export type PropertyHighlight = {
  id: string
  number: string
  title: string
  label: string
  headline: string
  lines: { text: string; em?: boolean }[]
  image: string
  imageAlt: string
  description: string
  prefill: string
}

/**
 * Data-driven highlights built from the existing arrival copy and imagery.
 * Nothing new is claimed about the venue — both descriptions are the exact
 * entrance copy already used by the site.
 */
export const PROPERTY_HIGHLIGHTS: PropertyHighlight[] = [
  {
    id: ENTRANCES[0].id,
    number: '01',
    title: 'Two entrances. One warm welcome.',
    label: ENTRANCES[0].label,
    headline: ENTRANCES[0].headline,
    lines: [
      { text: 'Two entrances.' },
      { text: 'One warm', em: true },
      { text: 'welcome.', em: true },
    ],
    image: GATE,
    imageAlt: 'Arrival gate. A pair of carved doors at dusk.',
    description: ENTRANCES[0].description,
    prefill: ENTRANCES[0].prefill,
  },
  {
    id: ENTRANCES[1].id,
    number: '02',
    title: 'Lake & Temple View',
    label: ENTRANCES[1].label,
    headline: ENTRANCES[1].headline,
    lines: [
      { text: 'Lake &' },
      { text: 'Temple View', em: true },
    ],
    image: FOUNTAIN,
    imageAlt: 'Water court. A carved stone fountain at the edge of a garden path.',
    description: ENTRANCES[1].description,
    prefill: ENTRANCES[1].prefill,
  },
]

const FLORAL_LEFT = '/images/floral-left.webp'
const FLORAL_RIGHT = '/images/floral-right.webp'

/* -------------------------------------------------------------------------- */
/*  Presentational sub-components                                             */
/* -------------------------------------------------------------------------- */

function BotanicalOrnaments() {
  return (
    <>
      <div className={styles.domeBackdrop} data-dome-backdrop aria-hidden="true" />
      <div className={`${styles.floral} ${styles.floralLeft}`} data-floral-left aria-hidden="true">
        <img src={FLORAL_LEFT} alt="" decoding="async" />
      </div>
      <div className={`${styles.floral} ${styles.floralRight}`} data-floral-right aria-hidden="true">
        <img src={FLORAL_RIGHT} alt="" decoding="async" />
      </div>
    </>
  )
}

function HighlightHeading({ highlight, index }: { highlight: PropertyHighlight; index: number }) {
  return (
    <h2 id={`highlight-title-${index}`} className={styles.heading} aria-label={highlight.title}>
      {highlight.lines.map((line, lineIndex) => (
        <span key={lineIndex} className={styles.lineMask} aria-hidden="true">
          {line.text.split(' ').map((word, i) => (
            <span key={i} className={styles.lineInner} data-line>
              {line.em ? <em>{word}</em> : word}
            </span>
          ))}
        </span>
      ))}
    </h2>
  )
}

function HighlightDescription({ highlight }: { highlight: PropertyHighlight }) {
  return (
    <p className={styles.description} aria-label={highlight.description}>
      <span className={styles.descMask} aria-hidden="true">
        <span className={styles.descInner} data-desc-line>{highlight.description}</span>
      </span>
    </p>
  )
}

function HighlightImageReveal({ highlight, index }: { highlight: PropertyHighlight; index: number }) {
  return (
    <div className={styles.imageLayer} data-image-layer={index}>
      <div className={styles.imageInner} data-image-inner={index}>
        <Picture src={highlight.image} alt={highlight.imageAlt} eager />
      </div>
      <PhotoLabel src={highlight.image} />
    </div>
  )
}

function HighlightActions({ open, highlight }: { open: OpenForm; highlight: PropertyHighlight }) {
  return (
    <div className={styles.actions}>
      <a href="#spaces" className={styles.primaryBtn}>
        <span>Explore spaces</span>
        <ArrowRight aria-hidden="true" />
      </a>
      <button
        type="button"
        className={styles.secondaryBtn}
        onClick={() => open({ kind: 'enquire', message: highlight.prefill })}
      >
        <span className={styles.secondaryIcon} aria-hidden="true">
          <ArrowUpRight />
        </span>
        <span>Ask for directions</span>
      </button>
    </div>
  )
}

export function PropertyHighlights({ open }: { open: OpenForm }) {
  const { reducedMotion } = useMotionPrefs()
  const sectionRef = useRef<HTMLElement>(null)
  const [active, setActive] = useState(0)

  const jumpToHighlight = useCallback((index: number) => {
    const section = sectionRef.current
    const panel = section?.querySelector<HTMLElement>('[data-highlights-panel]')
    if (!section || !panel) return
    const travel = Math.max(0, section.offsetHeight - panel.offsetHeight)
    const sectionTop = window.scrollY + section.getBoundingClientRect().top
    const targetProgress = index === 0 ? 0.41 : 0.88
    const y = sectionTop + travel * targetProgress
    const lenis = getLenis()
    if (lenis) lenis.scrollTo(y, { duration: 1.05 })
    else window.scrollTo({ top: y, behavior: 'smooth' })
  }, [])

  useGSAP(() => {
    const section = sectionRef.current
    const panel = section?.querySelector<HTMLElement>('[data-highlights-panel]')
    if (!section || !panel || reducedMotion) return

    const select = (selector: string) => Array.from(panel.querySelectorAll<HTMLElement>(selector))
    const words = (index: number) => select(`[data-heading-layer="${index}"] [data-line]`)
    const details = (index: number) => select(`[data-info="${index}"]`)
    const ornaments = select('[data-dome-backdrop], [data-floral-left], [data-floral-right]')
    const swap = 0.565
    const wipe = 0.30
    const changeover = swap + 0.11
    let current = -1
    const timeline = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () => '+=' + (section.offsetHeight - panel.offsetHeight),
        invalidateOnRefresh: true,
        scrub: true,
        onUpdate: ({ progress }) => {
          const next = progress >= changeover ? 1 : 0
          if (next !== current) {
            current = next
            setActive(next)
          }
        },
      },
    })

    // Keep ornaments hidden during the "Discover the experience" hero circle reveal so the ivory dome stays spotless.
    timeline.set(ornaments, { autoAlpha: 0 }, 0)
      .set(words(1), { autoAlpha: 0, yPercent: 110 }, 0)
      .set(details(1), { autoAlpha: 0, yPercent: 36 }, 0)

    revealFromHero(timeline, panel)

    // Fade in the soft cream dome and glowing florals together with the main spread after the hero arc clears.
    timeline.to(ornaments, { autoAlpha: 1, duration: 0.08, ease: 'power2.out' }, 0.215)
      .fromTo(select('[data-floral-left]'), { y: -12, rotation: -1.2 }, { y: 14, rotation: 1.2, duration: 0.78 }, 0.22)
      .fromTo(select('[data-floral-right]'), { y: -10, rotation: 1 }, { y: 14, rotation: -1.2, duration: 0.78 }, 0.22)
      // Crisp architectural curtain wipe from photo 01 to photo 02 (no muddy partial-opacity mask).
      .fromTo(select('[data-image-layer="1"]'),
        { clipPath: 'inset(0% 100% 0% 0%)' },
        { clipPath: 'inset(0% 0% 0% 0%)', duration: wipe, ease: 'sine.inOut' }, swap)
      .fromTo(select('[data-image-inner="1"]'),
        { xPercent: -2.5, scale: 1.06 },
        { xPercent: 0, scale: 1, duration: wipe, ease: 'sine.inOut' }, swap)
      // Non-overlapping text swap: 01 exits cleanly before 02 enters.
      .to(words(0), { yPercent: -110, autoAlpha: 0, duration: 0.075, stagger: { amount: 0.03 }, ease: 'power2.in', immediateRender: false }, swap)
      .to(details(0), { yPercent: -36, autoAlpha: 0, duration: 0.09, ease: 'power2.in', immediateRender: false }, swap)
      .to(words(1), { yPercent: 0, autoAlpha: 1, duration: 0.085, stagger: { amount: 0.03 }, ease: 'power2.out' }, changeover + 0.01)
      .to(details(1), { yPercent: 0, autoAlpha: 1, duration: 0.1, ease: 'power2.out' }, changeover + 0.01)
      .fromTo(select('[data-progress-fill]'), { scaleX: 0 }, { scaleX: 1, duration: 1 }, 0)

    // Refresh once the cropped SVG images have decoded, including direct hash visits.
    let disposed = false
    const ready = PROPERTY_HIGHLIGHTS.map(({ image }) => {
      const photo = new Image()
      photo.src = image
      return photo.decode()
    })
    Promise.allSettled([...ready, document.fonts.ready]).then(() => {
      if (!disposed) timeline.scrollTrigger?.refresh()
    })
    return () => { disposed = true }
  }, { scope: sectionRef, dependencies: [reducedMotion], revertOnUpdate: true })

  if (reducedMotion) {
    return (
      <section id="entrances" data-highlights data-highlights-static className={styles.staticSection} aria-label="Property highlights">
        {PROPERTY_HIGHLIGHTS.map((item, index) => (
          <article key={item.id} className={styles.staticRow}>
            {index === 0 && <BotanicalOrnaments />}
            <div className={styles.content}>
              <div className={styles.copyCol}>
                <div className={styles.copyBody}>
                  <HighlightHeading highlight={item} index={index} />
                  <HighlightDescription highlight={item} />
                  <HighlightActions open={open} highlight={item} />
                </div>
                <div className={styles.indexBar}>
                  <span>{item.number}</span>
                  <span className={styles.indexSep} aria-hidden="true" />
                  <span>{item.label}</span>
                </div>
              </div>
              <div className={styles.portalWrap}>
                <figure className={styles.imageViewport}>
                  <HighlightImageReveal highlight={item} index={index} />
                </figure>
              </div>
            </div>
          </article>
        ))}
      </section>
    )
  }

  return (
    <section
      ref={sectionRef}
      id="entrances"
      data-highlights
      data-active={active}
      className={styles.section}
      aria-label="Property highlights"
    >
      <div className={styles.panel} data-highlights-panel>
        <ScrollCue />
        <BotanicalOrnaments />
        <div className={styles.content} data-highlights-content>
          <div className={styles.copyCol}>
            <div className={styles.copyBody}>
              <div className={styles.layers}>
                {PROPERTY_HIGHLIGHTS.map((item, index) => (
                  <div key={item.id} data-heading-layer={index} aria-hidden={active !== index}>
                    <HighlightHeading highlight={item} index={index} />
                  </div>
                ))}
              </div>
              <div className={styles.layers}>
                {PROPERTY_HIGHLIGHTS.map((item, index) => (
                  <div key={item.id} data-info={index} aria-hidden={active !== index}>
                    <HighlightDescription highlight={item} />
                  </div>
                ))}
              </div>
              <HighlightActions open={open} highlight={PROPERTY_HIGHLIGHTS[active]} />
            </div>

            <div className={styles.indexBar} role="group" aria-label="Switch entrance highlight">
              <button
                type="button"
                className={styles.indexBtn}
                aria-pressed={active === 0}
                aria-label="Show 01 80 Feet Road"
                onClick={() => jumpToHighlight(0)}
              >
                01
              </button>
              <span className={styles.rail} aria-hidden="true"><span data-progress-fill /></span>
              <button
                type="button"
                className={styles.indexBtn}
                aria-pressed={active === 1}
                aria-label="Show 02 Lake and Temple View"
                onClick={() => jumpToHighlight(1)}
              >
                02
              </button>
              <span className={styles.indexSep} aria-hidden="true" />
              <div className={styles.indexLabelSlot}>
                {PROPERTY_HIGHLIGHTS.map((item, index) => (
                  <span key={item.id} data-info={index} aria-hidden={active !== index}>
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.portalWrap}>
            <figure className={styles.imageViewport}>
              {PROPERTY_HIGHLIGHTS.map((item, index) => (
                <div key={item.id} aria-hidden={active !== index}>
                  <HighlightImageReveal highlight={item} index={index} />
                </div>
              ))}
            </figure>
          </div>
        </div>
      </div>
    </section>
  )
}
