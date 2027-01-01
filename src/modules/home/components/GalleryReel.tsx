import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react'
import { damp } from 'maath/easing'
import { GALLERY_ITEMS } from '../../../constant/site'
import { gsap } from '../../../lib/gsap'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { PhotoLabel, Picture } from './Views'
import shared from './Shared.module.css'
import styles from './VenuePage.module.css'

// Start on the rooftop, with the water court and reception on either side.
const opening = ['rooftop', 'reception']
const photos = [...GALLERY_ITEMS].sort((a, b) => {
  const rank = (id: string) => id === 'fountain' ? 3 : opening.includes(id) ? opening.indexOf(id) : 2
  return rank(a.id) - rank(b.id)
})

export function GalleryReel() {
  const viewport = useRef<HTMLDivElement>(null)
  const { reducedMotion } = useMotionPrefs()
  const [paused, setPaused] = useState(false)
  const position = useRef(0)
  const step = useRef<(direction: number) => void>(() => {})

  useLayoutEffect(() => {
    const strip = viewport.current!
    const frames = Array.from(strip.querySelectorAll('figure'))
    const count = frames.length
    const motion = { x: position.current }
    let stride = 1
    let target = motion.x
    let pointer: number | null = null
    let previousX = 0
    let lastTime = 0
    let speed = 0
    let resume = 0
    let visible = false
    let hovered = false

    function paint() {
      position.current = motion.x
      frames.forEach((frame, index) => {
        // Wrap each photo on the far side of the viewport, without cloned slides.
        const distance = gsap.utils.wrap(-count / 2, count / 2, index - motion.x)
        const hidden = Math.abs(distance) > 2
        if (hidden !== frame.hidden) frame.hidden = hidden
        if (hidden) return
        const edge = Math.min(1, Math.abs(distance))
        const scale = 1 - edge * edge * (3 - 2 * edge) * 0.31
        const tilt = reducedMotion ? 0 : distance * -7
        frame.style.transform = 'translate3d(' + distance * stride + 'px,0,0) perspective(1300px) rotateY(' + tilt + 'deg) scale(' + scale + ')'
      })
    }

    function resize() {
      const width = frames.find(frame => !frame.hidden)!.offsetWidth
      stride = width * 0.87 + strip.clientWidth * 0.025
      paint()
    }

    function tick(_time: number, ms: number) {
      if (pointer !== null) return
      const dt = Math.min(ms / 1000, 0.05)
      if (performance.now() > resume && !paused && !hovered && !reducedMotion) target += dt / 9
      if (motion.x === target) return
      if (reducedMotion) motion.x = target
      else damp(motion, 'x', target, 0.19, dt, 6, undefined, 0.0001)
      paint()
    }

    function settle(next: number) {
      resume = performance.now() + 2800
      target = Math.round(next)
      if (reducedMotion) {
        motion.x = target
        paint()
      }
    }

    step.current = direction => settle(target + direction)
    function down(e: PointerEvent) {
      if (pointer !== null || !e.isPrimary || e.button !== 0) return
      pointer = e.pointerId
      strip.setPointerCapture(pointer)
      previousX = e.clientX
      lastTime = e.timeStamp
      speed = 0
      strip.dataset.dragging = ''
    }
    function move(e: PointerEvent) {
      if (pointer !== e.pointerId) return
      const delta = (previousX - e.clientX) / stride
      const elapsed = Math.max(5, e.timeStamp - lastTime)
      speed = 0.6 * speed + 0.4 * delta * 1000 / elapsed
      previousX = e.clientX
      lastTime = e.timeStamp
      motion.x += delta
      paint()
    }
    function release(e: PointerEvent) {
      if (pointer !== e.pointerId) return
      pointer = null
      delete strip.dataset.dragging
      const coast = !reducedMotion && e.type === 'pointerup' && e.timeStamp - lastTime < 110
      settle(motion.x + (coast ? gsap.utils.clamp(-2, 2, speed * 0.18) : 0))
    }
    function wheel(e: WheelEvent) {
      if (pointer !== null || e.ctrlKey) return
      const dx = e.shiftKey ? e.deltaY || e.deltaX : e.deltaX
      if (!dx || (!e.shiftKey && Math.abs(dx) <= Math.abs(e.deltaY))) return
      e.preventDefault()
      target += dx * (e.deltaMode === 1 ? 16 : 1) / stride
      resume = performance.now() + 1800
      if (reducedMotion) {
        motion.x = target
        paint()
      }
    }
    function enter() { hovered = true }
    function leave() { hovered = false }
    const observer = new IntersectionObserver(([entry]) => {
      if (visible === entry.isIntersecting) return
      visible = entry.isIntersecting
      if (visible) gsap.ticker.add(tick)
      else gsap.ticker.remove(tick)
    })
    const sizes = new ResizeObserver(resize)
    resize()
    observer.observe(strip)
    sizes.observe(strip)
    const listeners = new AbortController()
    const { signal } = listeners
    strip.addEventListener('pointerdown', down, { signal })
    strip.addEventListener('pointermove', move, { signal })
    strip.addEventListener('lostpointercapture', release, { signal })
    strip.addEventListener('pointerup', release, { signal })
    strip.addEventListener('pointercancel', release, { signal })
    strip.addEventListener('mouseenter', enter, { signal })
    strip.addEventListener('mouseleave', leave, { signal })
    strip.addEventListener('wheel', wheel, { passive: false, signal })
    return () => {
      observer.disconnect()
      sizes.disconnect()
      gsap.ticker.remove(tick)
      listeners.abort()
      delete strip.dataset.dragging
    }
  }, [paused, reducedMotion])

  return <div className={styles.reel} role="region" aria-label="Venue photos" aria-roledescription="carousel"
    onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      step.current(event.key === 'ArrowRight' ? 1 : -1)
    }}>
    <div ref={viewport} className={styles.strip} tabIndex={0} aria-label="Drag or use the left and right arrow keys to browse photos">
      {photos.map(item => <figure key={item.id}>
        <Picture src={item.src} alt={item.alt} eager={['fountain', 'rooftop', 'reception'].includes(item.id)} />
        <PhotoLabel src={item.src} />
      </figure>)}
    </div>
    <div className={styles.controls}>
      <button className={shared.circle} aria-label="Previous photo" onClick={() => step.current(-1)}><ArrowLeft /></button>
      {!reducedMotion && <button className={shared.circle} aria-label={paused ? 'Play slideshow' : 'Pause slideshow'} onClick={() => setPaused(!paused)}>
        {paused ? <Play /> : <Pause />}
      </button>}
      <button className={shared.circle} aria-label="Next photo" onClick={() => step.current(1)}><ArrowRight /></button>
    </div>
  </div>
}
