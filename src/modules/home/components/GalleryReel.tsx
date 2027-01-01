import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Pause, Play, X } from 'lucide-react'
import Matter from 'matter-js'
import { GALLERY_ITEMS } from '../../../constant/site'
import { gsap } from '../../../lib/gsap'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { Dialog, PhotoLabel, Picture } from './Views'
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
  const [fullscreen, setFullscreen] = useState(false)
  const [current, setCurrent] = useState(0)
  const position = useRef(0)
  const step = useRef<(direction: number) => void>(() => {})

  useLayoutEffect(() => {
    const strip = viewport.current!
    const frames = Array.from(strip.querySelectorAll('figure'))
    const count = frames.length
    // One slide is one world unit. The spring pulls the track toward the
    // selected photo and air resistance dissipates the release velocity.
    const engine = Matter.Engine.create({ gravity: { x: 0, y: 0, scale: 0 } })
    const body = Matter.Bodies.rectangle(position.current, 0, 1, 1, { frictionAir: 0.34 })
    Matter.Composite.add(engine.world, body)
    const motion = body.position
    const wrap = gsap.utils.wrap(0, count)
    const distanceFromCenter = gsap.utils.wrap(-count / 2, count / 2)
    const interval = 1000 / 120
    let accumulator = 0
    let hit = -1
    let originX = 0
    let originY = 0
    let dragged = false
    let wheelEnd = 0
    let activeIndex = -1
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
      const centered = wrap(Math.round(motion.x))
      if (fullscreen && centered !== activeIndex) {
        activeIndex = centered
        setCurrent(centered)
      }
      frames.forEach((frame, index) => {
        // Wrap each photo on the far side of the viewport, without cloned slides.
        const distance = distanceFromCenter(index - motion.x)
        const hidden = Math.abs(distance) > 2
        if (hidden !== frame.hidden) frame.hidden = hidden
        if (hidden) return
        if (fullscreen) {
          frame.style.transform = 'translate3d(' + distance * stride + 'px,0,0)'
          return
        }
        const edge = Math.min(1, Math.abs(distance))
        const scale = 1 - edge * edge * (3 - 2 * edge) * 0.31
        const tilt = reducedMotion ? 0 : distance * -7
        frame.style.transform = 'translate3d(' + distance * stride + 'px,0,0) perspective(1300px) rotateY(' + tilt + 'deg) scale(' + scale + ')'
      })
    }

    function resize() {
      const width = frames.find(frame => !frame.hidden)!.offsetWidth
      stride = fullscreen ? strip.clientWidth : width * 0.87 + strip.clientWidth * 0.025
      paint()
    }

    function tick(_time: number, ms: number) {
      if (pointer !== null) return
      const now = performance.now()
      const elapsed = Math.min(ms, 50)
      if (wheelEnd && now >= wheelEnd) {
        wheelEnd = 0
        settle(target)
      }
      if (!fullscreen && now > resume && !paused && !hovered && !reducedMotion) target += elapsed / 9000
      if (motion.x === target && body.speed === 0) return
      if (reducedMotion) {
        place(target)
        return
      }
      accumulator += elapsed
      while (accumulator >= interval) {
        const acceleration = (target - motion.x) * 0.000135
        Matter.Body.applyForce(body, motion, { x: body.mass * acceleration, y: 0 })
        Matter.Engine.update(engine, interval)
        accumulator -= interval
      }
      if (Math.abs(target - motion.x) < 0.0001 && body.speed < 0.0001) place(target)
      else paint()
    }

    function place(x: number) {
      Matter.Body.setPosition(body, { x, y: 0 })
      Matter.Body.setVelocity(body, { x: 0, y: 0 })
      paint()
    }

    function settle(next: number) {
      resume = performance.now() + 2800
      target = Math.round(next)
      if (reducedMotion) place(target)
    }

    step.current = direction => settle(target + direction)
    function down(e: PointerEvent) {
      if (pointer !== null || !e.isPrimary || e.button !== 0) return
      pointer = e.pointerId
      strip.setPointerCapture(pointer)
      const frame = e.target instanceof Element ? e.target.closest('figure') : null
      hit = frame ? frames.indexOf(frame) : -1
      originX = previousX = e.clientX
      originY = e.clientY
      dragged = false
      wheelEnd = 0
      lastTime = e.timeStamp
      speed = 0
      strip.dataset.dragging = ''
    }
    function move(e: PointerEvent) {
      if (pointer !== e.pointerId) return
      if (!dragged && Math.hypot(e.clientX - originX, e.clientY - originY) < 7) return
      dragged = true
      const delta = (previousX - e.clientX) / stride
      const elapsed = Math.max(5, e.timeStamp - lastTime)
      speed = 0.6 * speed + 0.4 * delta * 1000 / elapsed
      previousX = e.clientX
      lastTime = e.timeStamp
      place(motion.x + delta)
    }
    function release(e: PointerEvent) {
      if (pointer !== e.pointerId) return
      pointer = null
      delete strip.dataset.dragging
      if (!dragged && !fullscreen && hit >= 0 && e.type === 'pointerup') {
        position.current = hit
        setCurrent(hit)
        setFullscreen(true)
        return
      }
      const coast = !reducedMotion && e.type === 'pointerup' && e.timeStamp - lastTime < 110
      const velocity = coast ? gsap.utils.clamp(-5, 5, speed) : 0
      Matter.Body.setVelocity(body, { x: velocity / 60, y: 0 })
      const destination = motion.x + velocity * 0.16
      if (fullscreen && dragged) {
        const direction = Math.sign(originX - e.clientX)
        const passed = Math.abs(originX - e.clientX) > Math.min(75, stride * 0.2)
        const nearest = Math.round(target)
        settle(passed && Math.round(destination) === nearest ? nearest + direction : destination)
      } else settle(destination)
    }
    function wheel(e: WheelEvent) {
      if (pointer !== null || e.ctrlKey) return
      const dx = e.shiftKey ? e.deltaY || e.deltaX : e.deltaX
      if (!dx || (!e.shiftKey && Math.abs(dx) <= Math.abs(e.deltaY))) return
      e.preventDefault()
      wheelEnd = performance.now() + 170
      target += dx * (e.deltaMode === 1 ? 16 : 1) / stride
      resume = performance.now() + 1800
      if (reducedMotion) place(target)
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
      Matter.Engine.clear(engine)
      listeners.abort()
      delete strip.dataset.dragging
    }
  }, [fullscreen, paused, reducedMotion])

  function close() {
    position.current = current
    setFullscreen(false)
    requestAnimationFrame(() => viewport.current?.focus({ preventScroll: true }))
  }

  const active = photos[current]
  const previous = <button className={shared.circle} aria-label="Previous photo" onClick={() => step.current(-1)}><ArrowLeft /></button>
  const next = <button className={shared.circle} aria-label="Next photo" onClick={() => step.current(1)}><ArrowRight /></button>
  const track = <div ref={viewport} className={fullscreen ? styles.slides : styles.strip} tabIndex={0}
    aria-label="Drag or use the arrow keys to browse photos">
    {photos.map(item => <figure key={item.id}>
      <Picture src={item.src} alt={item.alt} contain={fullscreen} eager={item === active || ['fountain', 'reception'].includes(item.id)} />
      <PhotoLabel src={item.src} />
    </figure>)}
  </div>

  return <div className={styles.reel} role="region" aria-label="Venue photos" aria-roledescription="carousel"
    onKeyDown={event => {
      if (!fullscreen && event.target === viewport.current && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault()
        position.current = gsap.utils.wrap(0, photos.length, Math.round(position.current))
        setCurrent(position.current)
        setFullscreen(true)
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      step.current(event.key === 'ArrowRight' ? 1 : -1)
    }}>
    {fullscreen ? <div className={styles.strip} aria-hidden="true" /> : track}
    <div className={styles.controls}>
      {previous}
      {!reducedMotion && <button className={shared.circle} aria-label={paused ? 'Play slideshow' : 'Pause slideshow'} onClick={() => setPaused(!paused)}>
        {paused ? <Play /> : <Pause />}
      </button>}
      {next}
    </div>
    {fullscreen && <Dialog className={styles.fullscreen} label="Fullscreen photos" close={close}>
      <button className={shared.circle + ' ' + styles.dismiss} onClick={close} aria-label="Close gallery"><X /></button>
      {track}
      <div className={styles.toolbar}>
        {previous}
        <div aria-live="polite"><strong>{active.title}</strong><span>{current + 1} / {photos.length}</span></div>
        {next}
      </div>
    </Dialog>}
  </div>
}
