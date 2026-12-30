export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export type IntroPhase =
  | 'LOADING'
  | 'ASSETS_READY'
  | 'SCENE_INITIALIZING'
  | 'FIRST_FRAME_RENDERED'
  | 'REVEALING'
  | 'COMPLETE'

/**
 * Returns true when the homepage intro should gate entry.
 * Plays on fresh visits and browser reloads (including cached models), and skips
 * only when returning from an internal same-origin page in normal navigation.
 */
export function shouldPlayIntro(enabled = true): boolean {
  if (!enabled || typeof window === 'undefined') return false
  try {
    const nav = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
    if (nav?.type === 'reload') return true
    if (document.referrer) {
      const ref = new URL(document.referrer)
      if (ref.origin === window.location.origin && ref.pathname !== '/') return false
    }
  } catch {
    // Default to playing the intro if Navigation Timing or referrer parsing is unavailable.
  }
  return true
}
