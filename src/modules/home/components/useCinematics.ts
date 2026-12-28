import { type RefObject } from 'react'
import { gsap, ScrollTrigger, useGSAP } from '../../../lib/gsap'
import { bindTilt, preloadPictures } from './motion'
import { DAY, FOUNTAIN, GALLERY_ITEMS, GATE, HALL, NIGHT, OVERVIEW, ROOF } from '../../../constant/site'

const MOTION = '(prefers-reduced-motion: no-preference)'
const DESKTOP = '(min-width: 961px)'
const MOBILE = '(max-width: 960px)'

/**
 * Scroll cinematics for every section after the hero.
 *
 * One GSAP matchMedia pass builds all scrubbed timelines on the shared
 * Lenis/GSAP ticker. Each section gets its own motion signature:
 *   Entrances   — arch leans out of depth, settles, then turns away
 *   Facts       — stat columns rise and rotate up out of the page
 *   Spaces      — the room dollies toward the viewer while the copy floats forward
 *   Gardens     — picture cards swing inward from opposite sides with inner parallax
 *   Celebrations— horizontal rail + per-card coverflow tilt (in Occasions.tsx)
 *   Dining      — the pavilion panel turns in from the right while copy tracks left
 *   Amenities   — ground-plan image drifts inside its frame, markers pop by depth
 *   Gallery     — staggered 3D tile rise + pointer tilt (in Views.tsx)
 *   Location    — the gate panel turns in from the left, copy counter-tracks
 *   Invitation  — full-bleed frame parallax + copy lifting in depth
 *   Footer      — the panel scales up from 92% like a rising stage
 *
 * Only transform / opacity are animated (compositor friendly). Reduced-motion
 * users get no scrubbed tweens at all.
 */
export function useCinematics(root: RefObject<HTMLDivElement | null>) {
  useGSAP(() => {
    const page = root.current
    if (!page) return

    const one = <T extends HTMLElement = HTMLElement>(scope: ParentNode, sel: string) => scope.querySelector<T>(sel)
    const all = <T extends HTMLElement = HTMLElement>(scope: ParentNode, sel: string) => Array.from(scope.querySelectorAll<T>(sel))
    const unbindTilt = bindTilt(page)

    // Decode every section image ahead of scroll so no JPEG decodes mid-frame.
    preloadPictures([GATE, FOUNTAIN, HALL, ROOF, DAY, NIGHT, OVERVIEW, '/images/ref-well.jpeg', ...GALLERY_ITEMS.map(item => item.src)])

    const setup = (lite: boolean) => {
      const P = (perspective: number) => ({ transformPerspective: perspective })
      const wide = { trigger: null as unknown as Element, start: 'top bottom', end: 'bottom top', scrub: true }
      const scrub = (trigger: Element, start = 'top bottom', end = 'bottom top') => ({ ...wide, trigger, start, end })
      const peak = (trigger: Element, start: string, end: string) => ({ trigger, start, end, scrub: true })

      // ---------- 1. Entrances: the arch settles out of depth ----------
      const entrances = page.querySelector('#entrances')
      if (entrances) {
        const card = one(entrances, '[data-entry-card]')
        const copy = one(entrances, '[data-entry-copy]')
        if (card && copy) {
          const lean = lite ? 11 : 20
          gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: scrub(entrances) })
            .fromTo(card, { rotationY: -lean, rotationX: lite ? 0 : 6, yPercent: lite ? 4 : 8, scale: lite ? 0.95 : 0.9, ...P(1100) },
              { rotationY: 0, rotationX: 0, yPercent: 0, scale: 1, duration: 0.46, ease: 'power2.out', ...P(1100) }, 0)
            .to(card, { rotationY: lite ? 7 : 13, rotationX: lite ? 0 : -4, yPercent: lite ? -4 : -8, scale: lite ? 0.97 : 0.95, duration: 0.54, ease: 'power1.in' }, 0.46)
            .fromTo(copy, { y: lite ? 36 : 64 }, { y: lite ? -22 : -44, duration: 1 }, 0)
        }
      }

      // ---------- 2. Facts: stat columns rotate up from the page ----------
      const facts = page.querySelector('#venue')
      if (facts) {
        const title = one(facts, 'h2')
        const links = all(facts, ':scope > a')
        if (title && links.length) {
          const tl = gsap.timeline({ scrollTrigger: scrub(facts, 'top 92%', 'bottom 10%') })
          if (!lite) tl.fromTo(title, { xPercent: -6 }, { xPercent: 3, duration: 1 }, 0)
          tl.fromTo(links, {
            yPercent: (i: number) => (lite ? 26 : 44) + i * 10,
            rotationX: lite ? 0 : 40,
            opacity: 0.25,
            transformOrigin: '50% 100%',
            ...P(800),
          }, {
            yPercent: (i: number) => -6 - i * (lite ? 4 : 7),
            rotationX: 0,
            opacity: 1,
            duration: 0.58,
            stagger: 0.06,
            ease: 'power1.out',
            ...P(800),
          }, 0).to(links, {
            yPercent: (i: number) => -18 - i * (lite ? 4 : 7),
            duration: 0.42,
            stagger: 0.03,
            ease: 'power1.in',
          }, 0.58)
        }
      }

      // ---------- 3. Spaces: dolly into the room, copy floats forward ----------
      const rooms = page.querySelector('#spaces')
      if (rooms) {
        const visual = one(rooms, '[data-room-visual]')
        const media = one(rooms, '[data-room-media]')
        const content = one(rooms, '[data-room-content]')
        const tl = gsap.timeline({ scrollTrigger: { trigger: rooms, start: 'top top', end: 'bottom bottom', scrub: true } })
        // transformPerspective must sit on BOTH ends: GSAP interpolates any
        // transform component that is only present on one side, which would
        // dolly the camera perspective from 0 to 1600px mid-scroll.
        if (visual) tl.fromTo(visual, { scale: 1, yPercent: 0, rotationY: 0, ...P(1600) },
          { scale: lite ? 1.09 : 1.15, yPercent: -1.5, rotationY: lite ? 0 : -2.4, ease: 'none', ...P(1600) }, 0)
        if (media) tl.fromTo(media, { yPercent: -4, scale: 1.12 }, { yPercent: 4, scale: 1.12, ease: 'none' }, 0)
        if (content) tl.fromTo(content, { y: lite ? 48 : 84, scale: lite ? 1 : 0.965 },
          { y: lite ? -24 : -52, scale: lite ? 1 : 1.012, ease: 'none' }, 0)
      }

      // ---------- 4. Garden: two picture cards swing in from opposite sides ----------
      const garden = page.querySelector('#details')
      if (garden) {
        const figures = all(garden, ':scope > figure')
        const copy = one(garden, ':scope > div')
        const pics = all(garden, '[data-frame] > [data-picture]')
        const tl = gsap.timeline({ scrollTrigger: scrub(garden) })
        if (figures.length === 2 && pics.length === 2) {
          if (lite) {
            tl.fromTo(figures[0], { y: 28 }, { y: -28, ease: 'none' }, 0)
              .fromTo(figures[1], { y: -28 }, { y: 28, ease: 'none' }, 0)
              .fromTo(pics[0], { yPercent: -9, scale: 1.2 }, { yPercent: 9, scale: 1.2, ease: 'none' }, 0)
              .fromTo(pics[1], { yPercent: 9, scale: 1.2 }, { yPercent: -9, scale: 1.2, ease: 'none' }, 0)
          } else {
            tl.fromTo(figures[0], { y: 56, rotationY: 13, rotationX: 4, ...P(1200) }, { y: -56, rotationY: -7, rotationX: -2, ease: 'none', ...P(1200) }, 0)
              .fromTo(pics[0], { yPercent: -11, scale: 1.24 }, { yPercent: 11, scale: 1.24, ease: 'none' }, 0)
              .fromTo(figures[1], { y: -56, rotationY: -13, rotationX: 4, ...P(1200) }, { y: 56, rotationY: 7, rotationX: -2, ease: 'none', ...P(1200) }, 0)
              .fromTo(pics[1], { yPercent: 11, scale: 1.24 }, { yPercent: -11, scale: 1.24, ease: 'none' }, 0)
          }
          if (copy) tl.fromTo(copy, { y: lite ? -12 : -30 }, { y: lite ? 12 : 30, ease: 'none' }, 0)
        } else {
          pics.forEach(pic => tl.fromTo(pic, { yPercent: -9, scale: 1.2 }, { yPercent: 9, scale: 1.2, ease: 'none' }, 0))
        }
      }

      // ---------- 5. Celebrations: heading drifts while the rail coverflows ----------
      const celebrations = page.querySelector('#celebrations')
      if (celebrations && !lite) {
        const title = one(celebrations, 'h2')
        if (title) gsap.fromTo(title, { x: -46 }, { x: 34, ease: 'none', scrollTrigger: scrub(celebrations) })
      }

      // ---------- 6. Dining: the pavilion panel turns in, copy tracks sideways ----------
      const dining = page.querySelector('#dining')
      if (dining) {
        const text = one(dining, '[data-dining-text]')
        const figure = one(dining, '[data-dining-figure]')
        const tl = gsap.timeline({ scrollTrigger: scrub(dining) })
        if (figure) {
          if (lite) {
            tl.fromTo(figure, { scale: 0.93, yPercent: 3 }, { scale: 1, yPercent: 0, duration: 0.44, ease: 'power2.out' }, 0)
              .to(figure, { scale: 1.03, yPercent: -3, duration: 0.56, ease: 'power1.in' }, 0.44)
          } else {
            tl.fromTo(figure, { rotationY: 13, rotationX: 3, scale: 0.9, yPercent: 4, ...P(1500) },
              { rotationY: 0, rotationX: 0, scale: 1, yPercent: 0, duration: 0.44, ease: 'power2.out', ...P(1500) }, 0)
              .to(figure, { rotationY: -7, scale: 1.05, yPercent: -4, duration: 0.56, ease: 'power1.in', ...P(1500) }, 0.44)
          }
        }
        if (text) tl.fromTo(text, { x: lite ? -22 : -56 }, { x: 0, duration: 0.42, ease: 'power2.out' }, 0)
          .to(text, { x: lite ? 8 : 20, duration: 0.5, ease: 'power1.in' }, 0.5)
      }

      // ---------- 7. Amenities: image drifts inside its frame, markers pop by depth ----------
      const amenities = page.querySelector('#amenities')
      if (amenities) {
        const picture = one(amenities, '[data-facility-stage] [data-picture], [data-facility-stage] img')
        if (picture) {
          gsap.fromTo(picture, { yPercent: -5, scale: 1.14 }, { yPercent: 5, scale: 1.14, ease: 'none', scrollTrigger: scrub(amenities) })
        }
        // Markers only start hidden once JS arms the section; `data-live` then
        // pops them in with a per-index stagger while the section is in view.
        amenities.setAttribute('data-armed', '')
        ScrollTrigger.create({
          trigger: amenities,
          start: 'top 78%',
          end: 'bottom top',
          onToggle: self => amenities.toggleAttribute('data-live', self.isActive),
        })
      }

      // ---------- 8. Location: the gate panel turns in from the left ----------
      const location = page.querySelector('#location')
      if (location) {
        const text = one(location, '[data-location-text]')
        const figure = one(location, '[data-location-figure]')
        const tl = gsap.timeline({ scrollTrigger: scrub(location) })
        if (figure) {
          if (lite) {
            tl.fromTo(figure, { scale: 0.93, yPercent: 3 }, { scale: 1, yPercent: 0, duration: 0.44, ease: 'power2.out' }, 0)
              .to(figure, { scale: 1.03, yPercent: -3, duration: 0.56, ease: 'power1.in' }, 0.44)
          } else {
            tl.fromTo(figure, { rotationY: -12, rotationX: 3, scale: 0.9, yPercent: 4, ...P(1500) },
              { rotationY: 0, rotationX: 0, scale: 1, yPercent: 0, duration: 0.45, ease: 'power2.out', ...P(1500) }, 0)
              .to(figure, { rotationY: 6, scale: 1.05, yPercent: -4, duration: 0.55, ease: 'power1.in', ...P(1500) }, 0.45)
          }
        }
        if (text) tl.fromTo(text, { x: lite ? -18 : -46 }, { x: 0, duration: 0.42, ease: 'power2.out' }, 0)
          .to(text, { x: lite ? 6 : 16, duration: 0.4, ease: 'power1.in' }, 0.6)
      }

      // ---------- 9. Invitation: copy lifts forward over the drifting facade ----------
      const invite = page.querySelector('#invitation')
      if (invite) {
        const copy = one(invite, '[data-invitation-copy]')
        if (copy) {
          gsap.timeline({ scrollTrigger: scrub(invite) })
            .fromTo(copy, { y: lite ? 46 : 86, scale: lite ? 1 : 0.94, ...P(1000) },
              { y: 0, scale: 1, duration: 0.5, ease: 'power2.out', ...P(1000) }, 0)
            .to(copy, { y: lite ? -34 : -64, scale: lite ? 1 : 1.02, duration: 0.5, ease: 'power1.in' }, 0.5)
        }
      }

      // ---------- 10. Footer rises like a stage ----------
      const footer = page.querySelector('[data-footer-panel]')
      if (footer?.parentElement) {
        gsap.fromTo(footer, { scale: lite ? 0.95 : 0.92, transformOrigin: '50% 100%' }, {
          scale: 1, ease: 'none',
          scrollTrigger: { trigger: footer.parentElement, start: 'clamp(top bottom)', end: 'clamp(bottom bottom)', scrub: true },
        })
      }

      // ---------- Shared: slow drift inside masked photography ----------
      for (const photo of all(page, '[data-drift], #invitation [data-frame] > [data-picture], #dining [data-frame] > [data-picture]')) {
        if (!photo.parentElement) continue
        gsap.fromTo(photo, { yPercent: -4, scale: 1.1 }, {
          yPercent: 4, scale: 1.1, ease: 'none',
          scrollTrigger: peak(photo.parentElement, 'top bottom', 'bottom top'),
        })
      }
    }

    const mm = gsap.matchMedia()
    mm.add(`${MOTION} and ${DESKTOP}`, () => { setup(false) })
    mm.add(`${MOTION} and ${MOBILE}`, () => { setup(true) })

    return () => {
      mm.revert()
      unbindTilt()
    }
  }, { scope: root })
}
