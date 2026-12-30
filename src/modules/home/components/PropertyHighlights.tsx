import { useRef, useState } from 'react'
import clsx from 'clsx'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { ENTRANCES, FOUNTAIN, GATE } from '../../../constant/site'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { gsap, useGSAP } from '../../../lib/gsap'
import sharedStyles from './Shared.module.css'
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
  descriptionLines: string[]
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
    lines: [{ text: 'Two entrances.' }, { text: 'One warm welcome.', em: true }],
    image: GATE,
    imageAlt: 'Arrival gate. A pair of carved doors at dusk.',
    description: ENTRANCES[0].description,
    descriptionLines: [
      'A calm arrival off the main avenue, framed by carved teak doors,',
      'warm sandstone pillars and evening lanterns.',
    ],
    prefill: ENTRANCES[0].prefill,
  },
  {
    id: ENTRANCES[1].id,
    number: '02',
    title: 'Lake & Temple View',
    label: ENTRANCES[1].label,
    headline: ENTRANCES[1].headline,
    lines: [{ text: 'Lake &' }, { text: 'Temple View', em: true }],
    image: FOUNTAIN,
    imageAlt: 'Water court. A carved stone fountain at the edge of a garden path.',
    description: ENTRANCES[1].description,
    descriptionLines: [
      'A quieter approach bordered by tropical planting, stone paving',
      'and soft filtered light along the temple corridor.',
    ],
    prefill: ENTRANCES[1].prefill,
  },
]

/* -------------------------------------------------------------------------- */
/*  Presentational sub-components                                             */
/* -------------------------------------------------------------------------- */

function HighlightHeading({ highlight, index }: { highlight: PropertyHighlight; index: number }) {
  return (
    <h2 id={`highlight-title-${index}`} className={styles.heading} aria-label={highlight.title}>
      {highlight.lines.map((line, lineIndex) => (
        <span key={lineIndex} className={styles.lineMask} aria-hidden="true">
          <span className={styles.lineInner} data-line>
            {line.em ? <em>{line.text}</em> : line.text}
          </span>
        </span>
      ))}
    </h2>
  )
}

function HighlightMeta({ highlight }: { highlight: PropertyHighlight }) {
  return (
    <span className={styles.metaLine} data-meta-line>
      <span className={styles.metaNumber}>{highlight.number}</span>
      <span className={styles.metaDivider} aria-hidden="true" />
      <span>{highlight.label}</span>
      <span className={styles.metaDivider} aria-hidden="true" />
      <span className={styles.metaNote}>{highlight.headline}</span>
    </span>
  )
}

function HighlightDescription({ highlight }: { highlight: PropertyHighlight }) {
  return (
    <p className={styles.description} aria-label={highlight.description}>
      {highlight.descriptionLines.map((line, lineIndex) => (
        <span key={lineIndex} className={styles.descMask} aria-hidden="true">
          <span className={styles.descInner} data-desc-line>
            {line}
          </span>
        </span>
      ))}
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

function HighlightProgress({ active }: { active: number }) {
  return (
    <div className={styles.progress} aria-hidden="true">
      <span className={clsx(styles.progressNum, active === 0 && styles.progressNumActive)}>01</span>
      <span className={styles.progressRail}>
        <span className={styles.progressFill} data-progress-fill />
      </span>
      <span className={clsx(styles.progressNum, active === 1 && styles.progressNumActive)}>02</span>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Section                                                                   */
/* -------------------------------------------------------------------------- */

export function PropertyHighlights({ open }: { open: OpenForm }) {
  const { reducedMotion } = useMotionPrefs()
  const sectionRef = useRef<HTMLElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const activeRef = useRef(0)

  useGSAP(
    () => {
      const section = sectionRef.current
      if (!section || reducedMotion) return

      const q = <T extends HTMLElement>(selector: string) => Array.from(section.querySelectorAll<T>(selector))
      const headingLines = [0, 1].map(index =>
        q<HTMLElement>(`[data-heading-layer="${index}"] [data-line]`),
      )
      const descLines = [0, 1].map(index =>
        q<HTMLElement>(`[data-desc-layer="${index}"] [data-desc-line]`),
      )
      const metaLines = [0, 1].map(index =>
        q<HTMLElement>(`[data-meta-layer="${index}"] [data-meta-line]`),
      )
      const imageLayers = [0, 1].map(layer => section.querySelector<HTMLElement>(`[data-image-layer="${layer}"]`))
      const imageInners = q<HTMLElement>('[data-image-inner]')
      const progressFill = section.querySelector<HTMLElement>('[data-progress-fill]')
      const content = section.querySelector<HTMLElement>('[data-highlights-content]')

      if (!headingLines[0]?.length || !headingLines[1]?.length || !imageLayers[0] || !imageLayers[1]) return

      // Normalised choreography across the section's scroll range:
      // 0.00–0.30  entrance (while the panel rises over the covered hero)
      // 0.30–0.45  hold highlight 01
      // 0.45–0.68  transition to highlight 02
      // 0.68–0.92  hold highlight 02
      // 0.92–1.00  release preparation
      const ENTER = 0.3
      const SWAP = 0.45
      const SWAP_END = 0.68
      const RELEASE = 0.92
      const SWAP_MID = (SWAP + SWAP_END) / 2

      gsap.set([...headingLines[0], ...headingLines[1]], { yPercent: 118 })
      gsap.set([...descLines[0], ...descLines[1]], { yPercent: 118 })
      gsap.set([...metaLines[0], ...metaLines[1]], { yPercent: 118 })
      gsap.set(imageLayers[0], { clipPath: 'inset(100% 0% 0% 0%)' })
      gsap.set(imageLayers[1], { clipPath: 'inset(100% 0% 0% 0%)' })

      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: section,
          start: 'top bottom',
          end: 'bottom bottom',
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: self => {
            const next = self.progress >= SWAP_MID ? 1 : 0
            if (next !== activeRef.current) {
              activeRef.current = next
              setActiveIndex(next)
            }
          },
        },
      })

      // Minimal progress rail fills across the whole story (guarantees timeline length = 1).
      if (progressFill) {
        tl.fromTo(progressFill, { scaleY: 0 }, { scaleY: 1, duration: 1, ease: 'none' }, 0)
      }

      // Subtle internal parallax inside both image viewports across the whole timeline.
      for (const inner of imageInners) {
        tl.fromTo(
          inner,
          { yPercent: -5, scale: 1.08 },
          { yPercent: 5, scale: 1.08, duration: 1, ease: 'none' },
          0,
        )
      }

      // --- Entrance: reveal highlight 01 -------------------------------------
      tl.to(
        headingLines[0],
        { yPercent: 0, duration: 0.13, stagger: 0.05, ease: 'power3.out' },
        0.01,
      )
      tl.to(
        imageLayers[0],
        { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.2, ease: 'power3.inOut' },
        0.02,
      )
      if (descLines[0].length) {
        tl.to(
          descLines[0],
          { yPercent: 0, duration: 0.11, stagger: 0.03, ease: 'power3.out' },
          0.1,
        )
      }
      if (metaLines[0].length) {
        tl.to(
          metaLines[0],
          { yPercent: 0, duration: 0.1, stagger: 0.02, ease: 'power3.out' },
          0.12,
        )
      }

      // --- Transition: heading masks (out upward, in from below) -------------
      tl.to(
        headingLines[0],
        { yPercent: -118, duration: 0.09, stagger: 0.03, ease: 'power3.in' },
        SWAP,
      )
      tl.to(
        headingLines[1],
        { yPercent: 0, duration: 0.12, stagger: 0.045, ease: 'power3.out' },
        SWAP + 0.05,
      )

      // --- Transition: cinematic vertical clip-path wipe ---------------------
      tl.to(
        imageLayers[1],
        { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.2, ease: 'power3.inOut' },
        SWAP,
      )

      // --- Transition: description + metadata masks --------------------------
      const outgoing = [...descLines[0], ...metaLines[0]]
      const incoming = [...descLines[1], ...metaLines[1]]
      if (outgoing.length) {
        tl.to(
          outgoing,
          { yPercent: -118, duration: 0.085, stagger: 0.02, ease: 'power2.in' },
          SWAP,
        )
      }
      if (incoming.length) {
        tl.to(
          incoming,
          { yPercent: 0, duration: 0.1, stagger: 0.03, ease: 'power3.out' },
          SWAP + 0.07,
        )
      }

      // --- Release preparation ------------------------------------------------
      if (content) {
        tl.to(content, { y: -12, duration: 0.08, ease: 'power1.in' }, RELEASE)
      }

      // Keep the ENTER boundary referenced so the choreography stays self-documenting.
      void ENTER
    },
    { scope: sectionRef, dependencies: [reducedMotion], revertOnUpdate: true },
  )

  const highlight = PROPERTY_HIGHLIGHTS[activeIndex]

  if (reducedMotion) {
    return (
      <section
        ref={sectionRef}
        id="entrances"
        data-highlights
        data-highlights-static
        className={styles.staticSection}
        aria-label="Property highlights"
      >
        <div className={styles.staticInner}>
          {PROPERTY_HIGHLIGHTS.map(item => (
            <article key={item.id} className={styles.staticArticle}>
              <div className={styles.staticText}>
                <span className={styles.metaLine}>
                  <span className={styles.metaNumber}>{item.number}</span>
                  <span className={styles.metaDivider} aria-hidden="true" />
                  <span>{item.label}</span>
                  <span className={styles.metaDivider} aria-hidden="true" />
                  <span className={styles.metaNote}>{item.headline}</span>
                </span>
                <h2 className={styles.staticHeading} aria-label={item.title}>
                  {item.lines.map((line, index) => (
                    <span key={index} className={styles.staticLine} aria-hidden="true">
                      {line.em ? <em>{line.text}</em> : line.text}
                    </span>
                  ))}
                </h2>
                <p className={styles.staticCopy}>{item.description}</p>
                <div className={sharedStyles.actions}>
                  <button
                    data-btn
                    className={sharedStyles.btn}
                    onClick={() => open({ kind: 'enquire', message: item.prefill })}
                  >
                    Ask for directions <ArrowUpRight />
                  </button>
                  <a href="#spaces" className={sharedStyles.link}>
                    Explore spaces <ArrowDownRight />
                  </a>
                </div>
              </div>
              <figure className={styles.staticFigure}>
                <Picture src={item.image} alt={item.imageAlt} eager />
                <PhotoLabel src={item.image} />
              </figure>
            </article>
          ))}
        </div>
      </section>
    )
  }

  return (
    <section
      ref={sectionRef}
      id="entrances"
      data-highlights
      data-active={activeIndex}
      className={styles.section}
      aria-label="Property highlights"
    >
      <div className={styles.panel} data-highlights-panel>
        <header className={styles.topbar}>
          <span className={styles.kicker}>
            <span className={styles.kickerLine} aria-hidden="true" />
            Property highlights
          </span>
          <span className={styles.topMeta}>
            <span className={styles.topDot} aria-hidden="true" />
            Aarambika · Bengaluru
          </span>
        </header>

        <div className={styles.content} data-highlights-content>
          <div className={styles.headingViewport}>
            {PROPERTY_HIGHLIGHTS.map((item, index) => (
              <div
                key={item.id}
                className={styles.headingLayer}
                data-heading-layer={index}
                aria-hidden={activeIndex !== index ? 'true' : undefined}
              >
                <HighlightHeading highlight={item} index={index} />
              </div>
            ))}
          </div>

          <figure className={styles.imageViewport}>
            {PROPERTY_HIGHLIGHTS.map((item, index) => (
              <div
                key={item.id}
                className={styles.imageSlot}
                data-image-slot={index}
                aria-hidden={activeIndex !== index ? 'true' : undefined}
              >
                <HighlightImageReveal highlight={item} index={index} />
              </div>
            ))}
          </figure>

          <div className={styles.bottom}>
            <div className={styles.metaViewport}>
              {PROPERTY_HIGHLIGHTS.map((item, index) => (
                <div
                  key={item.id}
                  className={styles.metaLayer}
                  data-meta-layer={index}
                  aria-hidden={activeIndex !== index ? 'true' : undefined}
                >
                  <HighlightMeta highlight={item} />
                </div>
              ))}
            </div>

            <div className={styles.descriptionViewport}>
              {PROPERTY_HIGHLIGHTS.map((item, index) => (
                <div
                  key={item.id}
                  className={styles.descriptionLayer}
                  data-desc-layer={index}
                  aria-hidden={activeIndex !== index ? 'true' : undefined}
                >
                  <HighlightDescription highlight={item} />
                </div>
              ))}
            </div>

            <div className={styles.actions}>
              <button
                data-btn
                className={sharedStyles.btn}
                onClick={() => open({ kind: 'enquire', message: highlight.prefill })}
              >
                Ask for directions <ArrowUpRight />
              </button>
              <a href="#spaces" className={sharedStyles.link}>
                Explore spaces <ArrowDownRight />
              </a>
            </div>
          </div>
        </div>

        <HighlightProgress active={activeIndex} />
      </div>
    </section>
  )
}
