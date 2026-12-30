import { useId, useRef } from 'react'
import { ArrowDown } from 'lucide-react'
import { gsap, useGSAP } from '../../../lib/gsap'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import styles from './HeroScrollTransition.module.css'

/**
 * Wording borrowed from the site's own arrival copy. The curved line rides the
 * upper arc of the expanding disk and clears before the highlights heading appears.
 */
const ARC_LABEL = 'TWO ENTRANCES · ONE WARM WELCOME · LAKE & TEMPLE VIEW · AARAMBIKA ·'

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

function smoothstep(edge0: number, edge1: number, value: number) {
  if (edge1 <= edge0) return value >= edge1 ? 1 : 0
  const t = clamp01((value - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

interface TransitionGeometry {
  width: number
  height: number
  cx: number
  cy: number
  startRadius: number
  finalRadius: number
  textLength: number
}

/**
 * Scroll-driven circular reveal that hands the 3D hero over to the ivory
 * Property Highlights section. The circle is real SVG geometry (a <circle>
 * whose radius is recalculated from the live viewport and the indicator's
 * measured position), driven by a single scrubbed ScrollTrigger timeline.
 */
export function HeroScrollTransition({ ready }: { ready: boolean }) {
  const { reducedMotion } = useMotionPrefs()
  const rootRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const circleRef = useRef<SVGCircleElement>(null)
  const arcRef = useRef<SVGPathElement>(null)
  const textRef = useRef<SVGTextElement>(null)
  const cueRef = useRef<HTMLDivElement>(null)
  const cueInnerRef = useRef<HTMLSpanElement>(null)
  const arcId = `hero-reveal-arc-${useId().replace(/:/g, '')}`
  const geo = useRef<TransitionGeometry>({
    width: 1440,
    height: 900,
    cx: 720,
    cy: 850,
    startRadius: 28,
    finalRadius: 1300,
    textLength: 520,
  })
  const progressRef = useRef(0)

  useGSAP(() => {
    const root = rootRef.current
    const svg = svgRef.current
    const circle = circleRef.current
    const arc = arcRef.current
    const text = textRef.current
    const cue = cueRef.current
    const cueInner = cueInnerRef.current
    const stage = root?.parentElement
    const hero = root?.closest<HTMLElement>('[data-hero]')
    if (!root || !svg || !circle || !arc || !text || !cue || !cueInner || !stage || !hero) return

    let disposed = false

    const render = (value: number) => {
      const p = clamp01(value)
      progressRef.current = p
      const g = geo.current
      const radius = g.startRadius + (g.finalRadius - g.startRadius) * p

      circle.setAttribute('cx', g.cx.toFixed(2))
      circle.setAttribute('cy', g.cy.toFixed(2))
      circle.setAttribute('r', radius.toFixed(2))

      // The circular scroll indicator gives way as the disk starts to grow.
      const cueAlpha = 1 - smoothstep(0.015, 0.085, p)
      const cueScale = 0.72 + cueAlpha * 0.28
      cueInner.style.opacity = cueAlpha.toFixed(3)
      cueInner.style.transform = `scale(${cueScale.toFixed(3)})`

      // Curved editorial line appears along the upper arc, then leaves before
      // the highlights heading takes over.
      const textAlpha = smoothstep(0.1, 0.26, p) * (1 - smoothstep(0.72, 0.86, p))
      text.style.opacity = textAlpha.toFixed(3)
      if (textAlpha <= 0.001) {
        arc.setAttribute('d', '')
        return
      }

      const arcInset = Math.min(54, Math.max(22, radius * 0.075))
      const arcRadius = Math.max(1, radius - arcInset)
      const arcLength = Math.max(g.textLength + 36, 260)
      const angle = Math.min(1.75, Math.max(0.32, arcLength / arcRadius))
      const top = -Math.PI / 2
      const a0 = top - angle / 2
      const a1 = top + angle / 2
      const x0 = g.cx + arcRadius * Math.cos(a0)
      const y0 = g.cy + arcRadius * Math.sin(a0)
      const x1 = g.cx + arcRadius * Math.cos(a1)
      const y1 = g.cy + arcRadius * Math.sin(a1)

      arc.setAttribute(
        'd',
        `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${arcRadius.toFixed(2)} ${arcRadius.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      )
    }

    const measure = () => {
      const stageRect = stage.getBoundingClientRect()
      const cueRect = cue.getBoundingClientRect()
      const width = Math.max(1, Math.round(stageRect.width))
      const height = Math.max(1, Math.round(stageRect.height))

      let startRadius = 28
      let cx = width / 2
      let cy = height - 54
      if (cueRect.width > 0 && cueRect.height > 0) {
        startRadius = cueRect.width / 2
        cx = cueRect.left - stageRect.left + cueRect.width / 2
        cy = cueRect.top - stageRect.top + cueRect.height / 2
      }

      // Farthest viewport corner from the indicator's centre, plus a small bleed.
      const finalRadius =
        Math.max(
          Math.hypot(cx, cy),
          Math.hypot(width - cx, cy),
          Math.hypot(cx, height - cy),
          Math.hypot(width - cx, height - cy),
        ) + 32

      const measuredText = text.getComputedTextLength()
      const g = geo.current
      g.width = width
      g.height = height
      g.cx = cx
      g.cy = cy
      g.startRadius = startRadius
      g.finalRadius = finalRadius
      g.textLength = Number.isFinite(measuredText) && measuredText > 0 ? measuredText : 520

      svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
      render(progressRef.current)
    }

    measure()

    const observer = new ResizeObserver(() => measure())
    observer.observe(stage)

    document.fonts?.ready.then(() => {
      if (!disposed) measure()
    })

    if (reducedMotion || !ready) {
      render(0)
      return () => {
        disposed = true
        observer.disconnect()
      }
    }

    const state = { p: 0 }
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        invalidateOnRefresh: true,
        onRefresh: self => {
          measure()
          state.p = self.progress
          render(self.progress)
        },
      },
    })
    tl.to(
      state,
      {
        p: 1,
        duration: 1,
        ease: 'none',
        onUpdate: () => render(state.p),
      },
      0,
    )

    return () => {
      disposed = true
      observer.disconnect()
    }
  }, { scope: rootRef, dependencies: [ready, reducedMotion], revertOnUpdate: true })

  return (
    <div ref={rootRef} className={styles.overlay} data-hero-transition aria-hidden="true">
      <svg ref={svgRef} className={styles.svg} viewBox="0 0 1440 900" focusable="false">
        <defs>
          <path ref={arcRef} id={arcId} d="" />
        </defs>
        <circle ref={circleRef} className={styles.disk} cx="720" cy="850" r="28" />
        <text ref={textRef} className={styles.arcText}>
          <textPath href={`#${arcId}`} startOffset="50%" textAnchor="middle">
            {ARC_LABEL}
          </textPath>
        </text>
      </svg>
      <div ref={cueRef} className={styles.cue}>
        <span className={styles.cuePulse} />
        <span ref={cueInnerRef} className={styles.cueInner}>
          <ArrowDown size={18} strokeWidth={1.8} />
        </span>
      </div>
    </div>
  )
}
