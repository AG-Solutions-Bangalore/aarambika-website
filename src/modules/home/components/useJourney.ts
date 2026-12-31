import { useSectionReveals } from './useSectionReveals'
import { useCinematics } from './useCinematics'
import { useCallback, useRef, type RefObject } from 'react'
import { ScrollTrigger, useGSAP } from '../../../lib/gsap'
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
export function useJourney(root: RefObject<HTMLDivElement | null>, onRoom: (roof: boolean) => void, heroReady = true) {
  const { reducedMotion } = useMotionPrefs()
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
    const geo = { solidAt: 0, roomsTop: 0, roomsHeight: 0, roomsTravel: 0, diningTop: 0, diningHeight: 0 }

    const measure = () => {
      const y = window.scrollY
      // Switch before the circular edge reaches the fixed navigation.
      const stageHeight = hero?.firstElementChild?.clientHeight ?? 0
      const navOffset = reducedMotion
        ? stageHeight - header.offsetHeight
        : (hero ? hero.offsetHeight - stageHeight : 0) * 0.54
      geo.solidAt = hero ? hero.getBoundingClientRect().top + y + navOffset : 0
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
      const nextSolid = !hero || y > geo.solidAt
      if (nextSolid !== solid) {
        solid = nextSolid
        header.toggleAttribute('data-solid', solid)
      }
      if (reducedMotion || document.documentElement.classList.contains('is-modal-open')) return

      if (rooms && geo.roomsTravel > 1) {
        const top = geo.roomsTop - y
        if (top < vh && top + geo.roomsHeight > 0) {
          onRoom(clamp((header.offsetHeight - top) / geo.roomsTravel) >= 0.5)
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
    const refreshGeometry = () => {
      cancelAnimationFrame(raf)
      measure()
      sync()
    }
    update.current = refreshGeometry

    // GSAP handles viewport resizes. Only request an extra refresh when
    // section dimensions change, not on every mobile toolbar movement.
    let refreshFrame = 0
    const resize = () => {
      if (refreshFrame) return
      refreshFrame = requestAnimationFrame(() => {
        refreshFrame = 0
        ScrollTrigger.refresh()
      })
    }
    const observer = new ResizeObserver(resize)
    for (const el of page.querySelectorAll('main > section, [data-occasion-panel], footer')) observer.observe(el)
    ScrollTrigger.addEventListener('refresh', refreshGeometry)
    window.addEventListener('scroll', request, { passive: true })
    document.fonts.ready.then(() => { if (!disposed) resize() })
    measure()
    sync()

    return () => {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(refreshFrame)
      cancelAnimationFrame(raf)
      ScrollTrigger.removeEventListener('refresh', refreshGeometry)
      window.removeEventListener('scroll', request)
      dining?.style.removeProperty('--day')
    }
  }, { scope: root, dependencies: [reducedMotion, heroReady], revertOnUpdate: true })

  return { refresh, reducedMotion }
}
