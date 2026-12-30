import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { gsap, useGSAP } from '../lib/gsap'
import { prefersReducedMotion, shouldPlayIntro, type IntroPhase } from '../lib/scroll'
import styles from './WebsiteIntro.module.css'

export interface WebsiteIntroProps {
  /** True only after the 3D scene finishes loading, compiling, and rendering its first valid frame. */
  isSceneReady: boolean
  /** Current readiness phase reported by the 3D scene lifecycle. */
  phase?: IntroPhase
  /** Actual asset loading progress in [0, 1], or null if indeterminate. */
  progress?: number | null
  /** Error message when the 3D model or WebGL renderer fails to load. */
  error?: string | null
  /** Triggered when the visitor chooses to retry loading after an error. */
  onRetry?: () => void
  /** Enables or disables the intro gate for the current view. */
  enabled?: boolean
  /** Base opaque overlay color. Defaults to Aarambika deep forest (#07160F). */
  color?: string
  /** Called when the intro transitions into REVEALING or COMPLETE. */
  onPhaseChange?: (phase: IntroPhase) => void
  /** Notifies the host while scroll and interaction are locked. */
  onActiveChange?: (active: boolean) => void
  /** Called once the arch cutout has cleared the entire viewport and unmounted. */
  onComplete?: () => void
}

interface ArchState {
  archWidth: number
  archHeight: number
}

interface ArchStageTargets {
  w0: number
  h0: number
  w1: number
  h1: number
  w2: number
  h2: number
  w3: number
  h3: number
  overscan: number
  echoGapInner: number
  echoGapOuter: number
}

interface FrameGeometry {
  outer: string
  inner: string
  brackets: string
  topTick: string
  bottomTick: string
}

const DEFAULT_COLOR = '#07160F'
const MAX_FRAME_DELTA_SEC = 0.1
const BLOCKED_SCROLL_KEYS = new Set([
  ' ',
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  'Tab',
])

/** Builds a smooth cubic-bezier easing function compatible with GSAP. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (progress: number) => number {
  const sampleX = (t: number) => ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t
  const sampleY = (t: number) => ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t
  const slopeX = (t: number) => 3 * (1 - 3 * x2 + 3 * x1) * t * t + 2 * (3 * x2 - 6 * x1) * t + 3 * x1

  return (progress: number) => {
    if (progress <= 0) return 0
    if (progress >= 1) return 1
    let lo = 0
    let hi = 1
    let t = progress
    for (let i = 0; i < 6; i++) {
      const x = sampleX(t) - progress
      if (Math.abs(x) < 1e-5) break
      const dx = slopeX(t)
      if (Math.abs(dx) < 1e-5) {
        if (x < 0) lo = t
        else hi = t
        t = 0.5 * (lo + hi)
      } else {
        if (x < 0) lo = t
        else hi = t
        const next = t - x / dx
        t = next >= lo && next <= hi ? next : 0.5 * (lo + hi)
      }
    }
    return sampleY(t)
  }
}

const EASE_APERTURE = cubicBezier(0.65, 0, 0.16, 1)
const EASE_GROW = cubicBezier(0.7, 0, 0.15, 1)
const EASE_COMPLETE = cubicBezier(0.78, 0, 0.12, 1)

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function getStageTargets(viewportWidth: number, viewportHeight: number): ArchStageTargets {
  const isPortrait = viewportHeight > viewportWidth
  const overscan = Math.max(48, Math.round(Math.max(viewportWidth, viewportHeight) * 0.08))
  const w0 = clamp(viewportWidth * 0.06, 48, 84)
  const w1 = clamp(viewportWidth * (isPortrait ? 0.38 : 0.17), isPortrait ? 128 : 160, 300)
  const h1 = viewportHeight * (isPortrait ? 0.38 : 0.44)
  const w2 = viewportWidth * (isPortrait ? 0.78 : 0.48)
  const h2 = viewportHeight * (isPortrait ? 0.95 : 1.04)
  // Expand width beyond both sides and lift the springline strictly above y=0 so every corner clears.
  const w3 = viewportWidth + overscan * 2
  const r3 = w3 / 2
  const h3 = viewportHeight + r3 + overscan
  const echoGapInner = clamp(viewportWidth * 0.011, 9, 16)

  return {
    w0,
    h0: 0,
    w1,
    h1,
    w2,
    h2,
    w3,
    h3,
    overscan,
    echoGapInner,
    echoGapOuter: echoGapInner + clamp(viewportWidth * 0.008, 6, 11),
  }
}

function buildArchPath(
  viewportWidth: number,
  viewportHeight: number,
  archWidth: number,
  archHeight: number,
  overscan: number,
): string {
  if (archWidth <= 0 || archHeight <= 0) return ''
  const left = viewportWidth / 2 - archWidth / 2
  const right = viewportWidth / 2 + archWidth / 2
  const top = viewportHeight - archHeight
  const radius = archWidth / 2
  const bottom = viewportHeight + overscan

  return [
    `M ${left.toFixed(2)} ${bottom.toFixed(2)}`,
    `L ${left.toFixed(2)} ${(top + radius).toFixed(2)}`,
    `A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 1 ${right.toFixed(2)} ${(top + radius).toFixed(2)}`,
    `L ${right.toFixed(2)} ${bottom.toFixed(2)}`,
    'Z',
  ].join(' ')
}

function buildEchoArchPath(
  viewportWidth: number,
  viewportHeight: number,
  archWidth: number,
  archHeight: number,
  gap: number,
  overscan: number,
): string {
  if (archWidth <= 0 || archHeight <= 0) return ''
  const echoWidth = archWidth + gap * 2
  const echoHeight = archHeight + gap
  const left = viewportWidth / 2 - echoWidth / 2
  const right = viewportWidth / 2 + echoWidth / 2
  const top = viewportHeight - echoHeight
  const radius = echoWidth / 2
  const bottom = viewportHeight + overscan

  return [
    `M ${left.toFixed(2)} ${bottom.toFixed(2)}`,
    `L ${left.toFixed(2)} ${(top + radius).toFixed(2)}`,
    `A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 1 ${right.toFixed(2)} ${(top + radius).toFixed(2)}`,
    `L ${right.toFixed(2)} ${bottom.toFixed(2)}`,
  ].join(' ')
}

function buildFrameGeometry(width: number, height: number): FrameGeometry {
  const inset = clamp(Math.min(width, height) * 0.024, 14, 28)
  const chamfer = clamp(Math.min(width, height) * 0.03, 14, 28)
  const innerInset = inset + 7
  const innerChamfer = Math.max(8, chamfer - 4)
  const tick = clamp(height * 0.032, 14, 30)
  const arm = clamp(Math.min(width, height) * 0.02, 10, 18)
  const cx = width * 0.5
  const right = width - inset
  const bottom = height - inset
  const iRight = width - innerInset
  const iBottom = height - innerInset

  const octagonal = (l: number, t: number, r: number, b: number, c: number) =>
    [
      `M${(l + c).toFixed(2)} ${t.toFixed(2)}`,
      `H${(r - c).toFixed(2)}`,
      `L${r.toFixed(2)} ${(t + c).toFixed(2)}`,
      `V${(b - c).toFixed(2)}`,
      `L${(r - c).toFixed(2)} ${b.toFixed(2)}`,
      `H${(l + c).toFixed(2)}`,
      `L${l.toFixed(2)} ${(b - c).toFixed(2)}`,
      `V${(t + c).toFixed(2)}`,
      'Z',
    ].join('')

  return {
    outer: octagonal(inset, inset, right, bottom, chamfer),
    inner: octagonal(innerInset, innerInset, iRight, iBottom, innerChamfer),
    brackets: [
      `M${inset.toFixed(2)} ${(inset + chamfer + arm).toFixed(2)}V${(inset + chamfer).toFixed(2)}L${(inset + chamfer).toFixed(2)} ${inset.toFixed(2)}H${(inset + chamfer + arm).toFixed(2)}`,
      `M${(right - chamfer - arm).toFixed(2)} ${inset.toFixed(2)}H${(right - chamfer).toFixed(2)}L${right.toFixed(2)} ${(inset + chamfer).toFixed(2)}V${(inset + chamfer + arm).toFixed(2)}`,
      `M${right.toFixed(2)} ${(bottom - chamfer - arm).toFixed(2)}V${(bottom - chamfer).toFixed(2)}L${(right - chamfer).toFixed(2)} ${bottom.toFixed(2)}H${(right - chamfer - arm).toFixed(2)}`,
      `M${(inset + chamfer + arm).toFixed(2)} ${bottom.toFixed(2)}H${(inset + chamfer).toFixed(2)}L${inset.toFixed(2)} ${(bottom - chamfer).toFixed(2)}V${(bottom - chamfer - arm).toFixed(2)}`,
    ].join(' '),
    topTick: `M${cx.toFixed(2)} ${inset.toFixed(2)}V${(inset + tick).toFixed(2)}`,
    bottomTick: `M${cx.toFixed(2)} ${bottom.toFixed(2)}V${(bottom - tick).toFixed(2)}`,
  }
}

function phaseLabel(phase: IntroPhase): string {
  if (phase === 'ASSETS_READY') return 'Preparing sanctuary'
  if (phase === 'SCENE_INITIALIZING') return 'Compiling lighting'
  return 'Loading 3D courtyard'
}

export function WebsiteIntro({
  isSceneReady,
  phase = 'LOADING',
  progress = null,
  error = null,
  onRetry,
  enabled = true,
  color = DEFAULT_COLOR,
  onPhaseChange,
  onActiveChange,
  onComplete,
}: WebsiteIntroProps) {
  const [mounted, setMounted] = useState(() => shouldPlayIntro(enabled))
  const [revealing, setRevealing] = useState(false)
  const [initialSize] = useState(() => ({
    width: typeof window === 'undefined' ? 1440 : window.innerWidth,
    height: typeof window === 'undefined' ? 900 : window.innerHeight,
  }))
  const overlayRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const maskRef = useRef<SVGMaskElement>(null)
  const maskBgRef = useRef<SVGRectElement>(null)
  const maskArchRef = useRef<SVGPathElement>(null)
  const fillRectRef = useRef<SVGRectElement>(null)
  const grainRectRef = useRef<SVGRectElement>(null)
  const echoInnerRef = useRef<SVGPathElement>(null)
  const echoOuterRef = useRef<SVGPathElement>(null)
  const frameRef = useRef<SVGPathElement>(null)
  const frameInnerRef = useRef<SVGPathElement>(null)
  const bracketsRef = useRef<SVGPathElement>(null)
  const topTickRef = useRef<SVGPathElement>(null)
  const bottomTickRef = useRef<SVGPathElement>(null)
  const sizeRef = useRef(initialSize)
  const weightsRef = useRef({ p1: 0, p2: 0, p3: 0 })
  const archStateRef = useRef<ArchState>({ archWidth: 0, archHeight: 0 })
  const completedRef = useRef(false)
  const revealStartedRef = useRef(false)
  const onPhaseChangeRef = useRef(onPhaseChange)
  const onActiveChangeRef = useRef(onActiveChange)
  const onCompleteRef = useRef(onComplete)
  const uid = useId().replace(/:/g, '')
  const maskId = `arch-mask-${uid}`
  const gradId = `arch-bg-${uid}`
  const grainId = `arch-grain-${uid}`

  useEffect(() => {
    onPhaseChangeRef.current = onPhaseChange
    onActiveChangeRef.current = onActiveChange
    onCompleteRef.current = onComplete
  }, [onPhaseChange, onActiveChange, onComplete])

  const renderMask = useCallback(() => {
    const svg = svgRef.current
    const mask = maskRef.current
    const maskBg = maskBgRef.current
    const maskArch = maskArchRef.current
    const fillRect = fillRectRef.current
    const grainRect = grainRectRef.current
    const echoInner = echoInnerRef.current
    const echoOuter = echoOuterRef.current
    const frame = frameRef.current
    const frameInner = frameInnerRef.current
    const brackets = bracketsRef.current
    const topTick = topTickRef.current
    const bottomTick = bottomTickRef.current
    if (
      !svg ||
      !mask ||
      !maskBg ||
      !maskArch ||
      !fillRect ||
      !echoInner ||
      !echoOuter ||
      !frame ||
      !frameInner ||
      !brackets ||
      !topTick ||
      !bottomTick
    ) {
      return
    }

    const { width, height } = sizeRef.current
    const targets = getStageTargets(width, height)
    const { p1, p2, p3 } = weightsRef.current

    const archWidth =
      p1 === 0 && p2 === 0 && p3 === 0
        ? 0
        : targets.w0 +
          (targets.w1 - targets.w0) * p1 +
          (targets.w2 - targets.w1) * p2 +
          (targets.w3 - targets.w2) * p3
    const archHeight =
      targets.h0 +
      (targets.h1 - targets.h0) * p1 +
      (targets.h2 - targets.h1) * p2 +
      (targets.h3 - targets.h2) * p3

    archStateRef.current.archWidth = archWidth
    archStateRef.current.archHeight = archHeight

    const bleed = 6
    const bw = String(width + bleed * 2)
    const bh = String(height + bleed * 2)
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`)

    for (const rect of [mask, maskBg, fillRect, grainRect]) {
      if (!rect) continue
      rect.setAttribute('x', String(-bleed))
      rect.setAttribute('y', String(-bleed))
      rect.setAttribute('width', bw)
      rect.setAttribute('height', bh)
    }

    maskArch.setAttribute('d', buildArchPath(width, height, archWidth, archHeight, targets.overscan))
    echoInner.setAttribute(
      'd',
      buildEchoArchPath(width, height, archWidth, archHeight, targets.echoGapInner, targets.overscan),
    )
    echoOuter.setAttribute(
      'd',
      buildEchoArchPath(width, height, archWidth, archHeight, targets.echoGapOuter, targets.overscan),
    )

    const geo = buildFrameGeometry(width, height)
    frame.setAttribute('d', geo.outer)
    frameInner.setAttribute('d', geo.inner)
    brackets.setAttribute('d', geo.brackets)
    topTick.setAttribute('d', geo.topTick)
    bottomTick.setAttribute('d', archHeight > 1 ? '' : geo.bottomTick)
  }, [])

  const completeIntro = useCallback(() => {
    if (completedRef.current) return
    completedRef.current = true
    document.documentElement.classList.remove('is-revealing')
    setRevealing(false)
    setMounted(false)
    onPhaseChangeRef.current?.('COMPLETE')
    onActiveChangeRef.current?.(false)
    onCompleteRef.current?.()
  }, [])

  // Keep page scroll and background keyboard interaction locked while loading and revealing.
  useLayoutEffect(() => {
    if (!mounted) return
    const root = document.documentElement
    root.classList.add('is-revealing')
    onActiveChangeRef.current?.(true)
    window.scrollTo({ top: 0, behavior: 'instant' })
    renderMask()

    const preventScroll = (event: Event) => {
      event.preventDefault()
    }
    const preventScrollKeys = (event: KeyboardEvent) => {
      if (BLOCKED_SCROLL_KEYS.has(event.key)) {
        if (error && (event.key === 'Tab' || event.key === ' ')) return
        event.preventDefault()
      }
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const width = Math.max(1, Math.round(entry.contentRect.width))
      const height = Math.max(1, Math.round(entry.contentRect.height))
      if (width === sizeRef.current.width && height === sizeRef.current.height) return
      sizeRef.current = { width, height }
      renderMask()
    })
    if (overlayRef.current) observer.observe(overlayRef.current)

    window.addEventListener('wheel', preventScroll, { passive: false })
    window.addEventListener('touchmove', preventScroll, { passive: false })
    window.addEventListener('keydown', preventScrollKeys)

    return () => {
      observer.disconnect()
      window.removeEventListener('wheel', preventScroll)
      window.removeEventListener('touchmove', preventScroll)
      window.removeEventListener('keydown', preventScrollKeys)
      root.classList.remove('is-revealing')
    }
  }, [mounted, error, renderMask])

  // Start the geometric arch reveal strictly when isSceneReady turns true (FIRST_FRAME_RENDERED).
  // Drive the paused GSAP timeline with clamped deltas so global lagSmoothing(0) or WebGL shader
  // stalls can never skip the expanding arch animation straight to completion.
  useGSAP(
    () => {
      if (!mounted || !isSceneReady || error || completedRef.current || revealStartedRef.current) return
      revealStartedRef.current = true

      if (prefersReducedMotion()) {
        completeIntro()
        return
      }

      const weights = weightsRef.current
      weights.p1 = 0
      weights.p2 = 0
      weights.p3 = 0
      renderMask()
      setRevealing(true)
      onPhaseChangeRef.current?.('REVEALING')

      const tl = gsap.timeline({ paused: true })

      // Phase A: Initial aperture emerges cleanly from the bottom center.
      tl.to(
        weights,
        {
          p1: 1,
          duration: 0.62,
          ease: EASE_APERTURE,
          onUpdate: renderMask,
        },
        0,
      )
      // Phase B: Arch expands upward and outward, framing the live 3D pavilion.
      tl.to(
        weights,
        {
          p2: 1,
          duration: 0.66,
          ease: EASE_GROW,
          onUpdate: renderMask,
        },
        0.9,
      )
      // Phase C: Arch sweeps strictly beyond every viewport edge and corner with full opacity maintained.
      tl.to(
        weights,
        {
          p3: 1,
          duration: 0.7,
          ease: EASE_COMPLETE,
          onUpdate: renderMask,
        },
        1.76,
      )

      const totalDuration = tl.duration()
      let elapsed = 0
      let lastNow = performance.now()
      let rafId = 0
      let cancelled = false

      const tick = (now: number) => {
        if (cancelled || completedRef.current) return
        const dt = Math.min(MAX_FRAME_DELTA_SEC, Math.max(0, (now - lastNow) / 1000))
        lastNow = now
        elapsed = Math.min(totalDuration, elapsed + dt)
        tl.time(elapsed, false)
        renderMask()

        if (elapsed >= totalDuration) {
          completeIntro()
          return
        }
        rafId = requestAnimationFrame(tick)
      }

      rafId = requestAnimationFrame(tick)

      return () => {
        cancelled = true
        cancelAnimationFrame(rafId)
        tl.kill()
        if (!completedRef.current) {
          revealStartedRef.current = false
        }
      }
    },
    { scope: overlayRef, dependencies: [mounted, isSceneReady, error] },
  )

  if (!mounted) return null

  const useForestTheme = color.toLowerCase() === DEFAULT_COLOR.toLowerCase()
  const { width, height } = initialSize
  const bleed = 6
  const initialFrame = buildFrameGeometry(width, height)
  const pct =
    progress !== null && Number.isFinite(progress)
      ? Math.round(clamp(progress, 0, 1) * 100)
      : null

  return (
    <div
      ref={overlayRef}
      className={styles.overlay}
      data-website-intro=""
      data-phase={revealing ? 'REVEALING' : error ? 'ERROR' : phase}
      aria-hidden={!error}
    >
      <svg
        ref={svgRef}
        className={styles.svg}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        focusable="false"
      >
        <defs>
          {useForestTheme && (
            <>
              <radialGradient id={gradId} cx="50%" cy="38%" r="82%" gradientUnits="objectBoundingBox">
                <stop offset="0%" stopColor="#143025" />
                <stop offset="52%" stopColor="#0A1E16" />
                <stop offset="100%" stopColor="#040C08" />
              </radialGradient>
              <pattern id={grainId} width="180" height="180" patternUnits="userSpaceOnUse">
                <image
                  href={`data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='0.038'/%3E%3C/svg%3E`}
                  width="180"
                  height="180"
                />
              </pattern>
            </>
          )}
          <mask
            ref={maskRef}
            id={maskId}
            className={styles.mask}
            maskUnits="userSpaceOnUse"
            maskContentUnits="userSpaceOnUse"
            x={-bleed}
            y={-bleed}
            width={width + bleed * 2}
            height={height + bleed * 2}
          >
            <rect
              ref={maskBgRef}
              x={-bleed}
              y={-bleed}
              width={width + bleed * 2}
              height={height + bleed * 2}
              fill="#ffffff"
            />
            <path ref={maskArchRef} d="" fill="#000000" />
          </mask>
        </defs>

        <g mask={`url(#${maskId})`}>
          <rect
            ref={fillRectRef}
            x={-bleed}
            y={-bleed}
            width={width + bleed * 2}
            height={height + bleed * 2}
            fill={useForestTheme ? `url(#${gradId})` : color}
          />
          {useForestTheme && (
            <rect
              ref={grainRectRef}
              x={-bleed}
              y={-bleed}
              width={width + bleed * 2}
              height={height + bleed * 2}
              fill={`url(#${grainId})`}
            />
          )}
          <path ref={frameRef} className={styles.frame} d={initialFrame.outer} />
          <path ref={frameInnerRef} className={styles.frameInner} d={initialFrame.inner} />
          <path ref={bracketsRef} className={styles.brackets} d={initialFrame.brackets} />
          <path ref={topTickRef} className={styles.tick} d={initialFrame.topTick} />
          <path ref={bottomTickRef} className={styles.tick} d={initialFrame.bottomTick} />
        </g>

        <path ref={echoOuterRef} className={styles.echoOuter} d="" />
        <path ref={echoInnerRef} className={styles.echoInner} d="" />
      </svg>

      {!revealing && (
        <div className={styles.statusLayer} role={error ? 'alert' : 'status'} aria-live="polite">
          <svg className={styles.crest} viewBox="0 0 80 90" fill="none" aria-hidden="true">
            <path d="M10 32 L40 8 L70 32" stroke="#C9A96E" strokeWidth="0.9" opacity="0.8" />
            <path
              d="M19 78 V44 C19 32.4 28.4 23 40 23 C51.6 23 61 32.4 61 44 V78"
              stroke="#F8F5EE"
              strokeWidth="1.05"
            />
            <path
              d="M27.5 78 V46.5 C27.5 39.6 33.1 34 40 34 C46.9 34 52.5 39.6 52.5 46.5 V78"
              stroke="#C9A96E"
              strokeWidth="0.9"
            />
            <path
              d="M40 48 C36.8 54.6 36.8 61.4 40 67.2 C43.2 61.4 43.2 54.6 40 48 Z"
              fill="#C9A96E"
              fillOpacity="0.16"
              stroke="#E6D3AE"
              strokeWidth="0.95"
            />
            <line x1="8" y1="78" x2="72" y2="78" stroke="#C9A96E" strokeWidth="0.9" />
          </svg>

          <span className={styles.brandName}>Aarambika</span>
          <span className={styles.brandPlace}>Bengaluru, Karnataka</span>

          {error ? (
            <div className={styles.errorBox}>
              <p className={styles.errorCopy}>{error}</p>
              {onRetry && (
                <button type="button" className={styles.retryBtn} onClick={onRetry}>
                  Retry 3D scene
                </button>
              )}
            </div>
          ) : (
            <div className={styles.progressWrap}>
              <div className={styles.progressRail} aria-hidden="true">
                <span
                  className={styles.progressFill}
                  style={{ transform: `scaleX(${pct !== null ? pct / 100 : 0})` }}
                />
              </div>
              <div className={`${styles.statusMeta} ${pct === null ? styles.statusMetaCentered : ''}`}>
                <span>{phaseLabel(phase)}</span>
                {pct !== null && <span className={styles.statusPct}>{pct}%</span>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
