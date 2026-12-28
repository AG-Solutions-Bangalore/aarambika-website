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
