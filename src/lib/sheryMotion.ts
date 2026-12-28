import { canHover, prefersReducedMotion, whenIdle } from '../modules/home/components/motion'

// Shery's magnet binds directly to static controls and has no teardown, so it
// runs once for the whole page, after load, and never on touch or reduced-motion
// devices. The selector deliberately skips the hero and the header.
let started = false

export function magnetize(selector = 'main section:not([data-hero]) [data-btn], [data-magnet]'): void {
  if (started || !canHover() || prefersReducedMotion()) return
  started = true
  whenIdle(() => {
    if (!document.querySelector(selector)) return
    import('sheryjs/src/Effects.js').then(({ makeMagnet }) => {
      if (!document.querySelector(selector)) return
      makeMagnet(selector, { duration: 0.85, ease: 'power3.out' })
    }).catch(() => { /* Buttons keep their plain hover state. */ })
  }, 1800)
}
