/**
 * Lightweight interaction helpers shared by the post-hero sections.
 * Everything here is delegated (one listener for the whole page) and
 * writes only CSS custom properties / composited transforms.
 */

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function canHover(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches
}

/**
 * Delegated 3D tilt: sections mark an element with data-tilt and CSS composes
 * rotateX/rotateY from --tilt-x / --tilt-y. At most one rAF write per frame.
 */
export function bindTilt(root: HTMLElement, selector = '[data-tilt]', max = 6): () => void {
  if (!canHover() || prefersReducedMotion()) return () => {}
  let active: HTMLElement | null = null
  let pending: PointerEvent | null = null
  let raf = 0

  const clear = (el: HTMLElement | null) => {
    if (!el) return
    el.style.removeProperty('--tilt-x')
    el.style.removeProperty('--tilt-y')
  }

  const apply = () => {
    raf = 0
    const event = pending
    pending = null
    if (!event) return
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null
    if (el !== active) {
      clear(active)
      active = el
    }
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const px = (event.clientX - rect.left) / rect.width - 0.5
    const py = (event.clientY - rect.top) / rect.height - 0.5
    const x = (-py * max * 2).toFixed(2) + 'deg'
    const y = (px * max * 2).toFixed(2) + 'deg'
    if (el.style.getPropertyValue('--tilt-x') !== x) el.style.setProperty('--tilt-x', x)
    if (el.style.getPropertyValue('--tilt-y') !== y) el.style.setProperty('--tilt-y', y)
  }

  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    pending = event
    if (!raf) raf = requestAnimationFrame(apply)
  }
  const onLeave = () => {
    pending = null
    clear(active)
    active = null
  }

  root.addEventListener('pointermove', onMove, { passive: true })
  root.addEventListener('pointerleave', onLeave, { passive: true })
  return () => {
    cancelAnimationFrame(raf)
    root.removeEventListener('pointermove', onMove)
    root.removeEventListener('pointerleave', onLeave)
    clear(active)
    active = null
  }
}

/** Run work when the browser is idle (falls back to a short timeout). */
export function whenIdle(fn: () => void, timeout = 1800): () => void {
  let cancelled = false
  let timer = 0
  let idle = 0
  const run = () => {
    if (cancelled) return
    cancelled = true
    fn()
  }
  const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
  if (typeof w.requestIdleCallback === 'function') idle = w.requestIdleCallback(run, { timeout })
  else timer = window.setTimeout(run, Math.min(timeout, 400))
  return () => {
    cancelled = true
    window.clearTimeout(timer)
    if (idle && typeof w.cancelIdleCallback === 'function') w.cancelIdleCallback(idle)
  }
}

/**
 * Warm the browser cache and decode section artwork before it scrolls into
 * view, so large JPEGs never decode in the middle of a scroll frame.
 * Waits for the hero to finish loading so it never competes with the 3D scene.
 */
export function preloadPictures(srcs: string[]): void {
  const queue = Array.from(new Set(srcs.map(src => src.split('#')[0]))).filter(Boolean)
  let index = 0
  let waits = 0

  const next = () => {
    if (index >= queue.length) return
    if (waits < 80 && document.querySelector('[data-hero-stage][data-loading="true"]')) {
      waits++
      window.setTimeout(next, 400)
      return
    }
    const image = new Image()
    image.decoding = 'async'
    image.src = queue[index++]
    const decoded = typeof image.decode === 'function' ? image.decode().catch(() => {}) : Promise.resolve()
    decoded.then(() => whenIdle(next, 500))
  }
  void whenIdle(next, 1500)
}
