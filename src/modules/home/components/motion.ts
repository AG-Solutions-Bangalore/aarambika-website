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
