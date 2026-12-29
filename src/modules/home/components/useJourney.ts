import { useSectionReveals } from './useSectionReveals'
import { useCinematics } from './useCinematics'
import { useCallback, useRef, type RefObject } from 'react'
import { gsap, ScrollTrigger, useGSAP } from '../../../lib/gsap'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { clamp, smoothstep } from '../../../lib/utils'
import { getLenis } from '../../../hooks/useSmoothScroll'

export function jumpTo(element: HTMLElement, offset = 0) {
  const y = window.scrollY + element.getBoundingClientRect().top + offset
  const lenis = getLenis()
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true })
  else window.scrollTo(0, y)
  ScrollTrigger.update()
}

export function headerHeight() {
  return document.querySelector('header')?.offsetHeight || 0
}

/**
 * Stateful scroll sync for the home journey: header tone, the hall/rooftop
 * switch inside the pinned Spaces panel and the Dining day/dusk wipe.
 *
 * Performance notes:
 * - Geometry is measured once per resize, never per scroll event.
 * - Scroll handling is coalesced into one rAF and only writes attributes /
 *   CSS variables (no layout reads once geometry is cached).
 * - All decorative scroll animation lives in useCinematics (GSAP + Lenis).
 */
export function useJourney(root: RefObject<HTMLDivElement | null>, onRoom: (roof: boolean) => void) {
  const { reducedMotion, isMobile } = useMotionPrefs()
  useSectionReveals(root, reducedMotion)
  useCinematics(root)
  const update = useRef<() => void>(() => {})
  const refresh = useCallback(() => update.current(), [])

  useGSAP(() => {
    const page = root.current!
    const find = (selector: string) => page.querySelector<HTMLElement>(selector)
    const hero = find('[data-hero]')
    const rooms = find('[data-rooms]')
    const dining = find('[data-dining-scene]')
    const header = find('header')!
    let disposed = false
    let raf = 0
    let solid = false
    const geo = { heroTop: 0, roomsTop: 0, roomsHeight: 0, roomsTravel: 0, diningTop: 0, diningHeight: 0 }

    const measure = () => {
      const y = window.scrollY
      geo.heroTop = hero ? hero.getBoundingClientRect().top + y : 0
      if (rooms) {
        const box = rooms.getBoundingClientRect()
        const panel = rooms.firstElementChild?.getBoundingClientRect()
        geo.roomsTop = box.top + y
        geo.roomsHeight = box.height
        geo.roomsTravel = panel ? box.height - panel.height : 0
      }
      if (dining) {
        const box = dining.getBoundingClientRect()
        geo.diningTop = box.top + y
        geo.diningHeight = box.height
      }
    }

    const sync = () => {
      raf = 0
      if (disposed || document.hidden) return
      const y = window.scrollY
      const vh = window.innerHeight
      const hh = header.offsetHeight

      const nextSolid = !hero || y > geo.heroTop + 32
      if (nextSolid !== solid) {
        solid = nextSolid
        header.toggleAttribute('data-solid', solid)
      }
      if (reducedMotion || document.querySelector('dialog[open]')) return

      if (rooms && geo.roomsTravel > 1) {
        const top = geo.roomsTop - y
        if (top < vh && top + geo.roomsHeight > 0) {
          onRoom(clamp((hh - top) / geo.roomsTravel) >= 0.5)
        }
      }
      if (dining) {
        const top = geo.diningTop - y
        if (top + geo.diningHeight > 0 && top < vh) {
          const p = smoothstep(0, 1, (vh * 0.5 - top) / (vh * 0.43))
          dining.style.setProperty('--day', (1 - p) * 100 + '%')
        }
      }
    }
    const request = () => {
      if (!raf) raf = requestAnimationFrame(sync)
    }
    update.current = () => {
      measure()
      sync()
    }

    const resize = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        measure()
        ScrollTrigger.refresh()
        sync()
      })
    }
    const observer = new ResizeObserver(resize)
    for (const el of page.querySelectorAll('main > section, [data-occasion-panel], footer')) observer.observe(el)
    window.addEventListener('resize', resize)
    window.addEventListener('scroll', request, { passive: true })
    document.fonts.ready.then(() => { if (!disposed) resize() })
    measure()
    sync()

    if (!reducedMotion && hero) {
      gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom bottom', scrub: true } })
        .to('[data-hero-content]', { yPercent: 30, opacity: 0, duration: 0.6 }, 0)
        .to('[data-tour-link] svg:first-child', { x: isMobile ? '14vw' : '-21vw', y: '-36vh', rotation: 32, duration: 0.95 }, 0)
        .to('[data-hero-shade]', { opacity: 0.25, duration: 0.65 }, 0)
        .fromTo('[data-hero-stage]', { clipPath: 'inset(0% 0% 0% 0% round 0% 0% 0% 0%)' }, { immediateRender: false, clipPath: 'inset(0% 5% 4% round 45% 45% 0% 0%)', duration: 0.45 }, 0.55)
    }

    return () => {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', request)
      dining?.style.removeProperty('--day')
    }
  }, { scope: root, dependencies: [reducedMotion, isMobile], revertOnUpdate: true })

  return { refresh, reducedMotion }
}
