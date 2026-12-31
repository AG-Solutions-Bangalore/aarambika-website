import { useEffect } from 'react'
import Lenis from 'lenis'
import { gsap, ScrollTrigger } from '../lib/gsap'

// Mobile browsers fire "resize" as the address bar slides away during normal
// scrolling. Ignoring those keeps ScrollTrigger from re-measuring every section
// mid-scroll (Lenis already handles the changing viewport height).
ScrollTrigger.config({ ignoreMobileResize: true })

let activeLenis: Lenis | null = null

export function getLenis(): Lenis | null {
  return activeLenis
}

/**
 * Integrates Lenis smooth scrolling directly onto GSAP's ticker so there is
 * exactly one requestAnimationFrame clock for both DOM scroll and WebGL.
 * Automatically skipped when prefers-reduced-motion is active.
 */
export function useSmoothScroll(disabled: boolean) {
  useEffect(() => {
    if (disabled) {
      activeLenis?.destroy()
      activeLenis = null
      return
    }

    const lenis = new Lenis({
      autoRaf: false,
      lerp: 0.11,
      smoothWheel: true,
      syncTouch: false,
      anchors: false,
    })
    activeLenis = lenis

    const onLenisScroll = () => ScrollTrigger.update()
    const onRefresh = () => lenis.resize()
    const tick = (time: number) => {
      // Pause Lenis while the opening curtain or a modal is locked
      if (
        document.documentElement.classList.contains('is-revealing') ||
        document.documentElement.classList.contains('is-modal-open') ||
        document.documentElement.classList.contains('is-lightbox-open')
      ) {
        lenis.stop()
      } else {
        lenis.start()
      }
      lenis.raf(time * 1000)
    }

    lenis.on('scroll', onLenisScroll)
    ScrollTrigger.addEventListener('refresh', onRefresh)
    // Advance scrolling before GSAP renders the animations for this frame.
    gsap.ticker.add(tick, false, true)

    return () => {
      gsap.ticker.remove(tick)
      ScrollTrigger.removeEventListener('refresh', onRefresh)
      lenis.off('scroll', onLenisScroll)
      lenis.destroy()
      if (activeLenis === lenis) activeLenis = null
    }
  }, [disabled])
}
