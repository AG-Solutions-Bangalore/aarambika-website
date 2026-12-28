import clsx from 'clsx'
import styles from './FluidWordmark.module.css'
import { useEffect, useRef } from 'react'
import type { FluidWordmarkHandle } from '../lib/fluidWordmark'
import { useMotionPrefs } from '../hooks/useMotionPrefs'
import { whenIdle } from '../modules/home/components/motion'
import { getLenis } from '../hooks/useSmoothScroll'

interface FluidWordmarkProps {
  text: string
  className?: string
}

/**
 * Footer wordmark that stays a plain DOM heading for reduced-motion users and
 * upgrades to a WebGL fluid/distortion canvas once the display font is ready.
 *
 * The upgrade is a second WebGL context, so it is skipped on touch/small
 * screens and only initialised in idle time, never while the hero is loading
 * or scrolling.
 */
export function FluidWordmark({ text, className = '' }: FluidWordmarkProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { reducedMotion } = useMotionPrefs()

  useEffect(() => {
    if (reducedMotion) return
    // Phones and tablets keep the crisp DOM wordmark: a second fluid simulation
    // there costs more battery and frame time than it adds.
    if (window.matchMedia('(hover: none), (max-width: 820px)').matches) return
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) return

    let disposed = false
    let handle: FluidWordmarkHandle | null = null
    let cancelIdle: (() => void) | undefined
    let retry = 0

    // Compiling the fluid shader is a ~100ms task, so never start it while the
    // page is scrolling or the hero is still settling. Wait for a quiet moment.
    const busy = () => Boolean(getLenis()?.isScrolling) ||
      document.documentElement.classList.contains('is-revealing')

    const start = async (): Promise<void> => {
      if (disposed) return
      if (busy()) {
        retry = window.setTimeout(() => { void start() }, 400)
        return
      }
      try {
        await Promise.all([
          document.fonts.load('400 100px "Gotham"', text.toUpperCase()),
          document.fonts.ready,
        ])
      } catch {
        // Fall through with the CSS fallback stack; the canvas still renders.
      }
      if (disposed) return
      if (busy()) {
        retry = window.setTimeout(() => { void start() }, 400)
        return
      }
      const module = await import('../lib/fluidWordmark').catch(() => null)
      if (disposed || !module) return
      if (busy()) {
        retry = window.setTimeout(() => { void start() }, 400)
        return
      }
      handle = module.createFluidWordmark(host, canvas, { text })
      if (handle) host.dataset.fluid = 'on'
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || disposed) return
      observer.disconnect()
      cancelIdle = whenIdle(() => { void start() }, 2500)
    }, { rootMargin: '100% 0px' })
    observer.observe(host)

    return () => {
      disposed = true
      cancelIdle?.()
      window.clearTimeout(retry)
      observer.disconnect()
      delete host.dataset.fluid
      handle?.destroy()
      handle = null
    }
  }, [reducedMotion, text])

  return (
    <div ref={hostRef} className={clsx(styles.wordmark, className)} aria-hidden="true">
      <span className={styles.wordmarkText}>{text}</span>
      <canvas ref={canvasRef} className={styles.wordmarkCanvas} aria-hidden="true" />
    </div>
  )
}
