import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Plus } from 'lucide-react'
import { FACILITIES, OVERVIEW } from '../../../constant/site'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { gsap, ScrollTrigger, useGSAP } from '../../../lib/gsap'
import { jumpTo } from './useJourney'
import { PhotoLabel, Picture } from './Views'
import shared from './Shared.module.css'
import styles from './Amenities.module.css'

// The first viewport of scroll clears the clouds. The remaining travel
// is split evenly between the existing points on the property.
const mapStart = 0.4
const stepSize = (1 - mapStart) / FACILITIES.length
const number = (n: number) => String(n).padStart(2, '0')

function travel(section: HTMLElement) {
  return section.offsetHeight - section.firstElementChild!.clientHeight
}

function stopOffset(section: HTMLElement, index: number) {
  return travel(section) * (mapStart + (index + 0.5) * stepSize)
}

export function Amenities({ full = false }: { full?: boolean }) {
  const { reducedMotion } = useMotionPrefs()
  const section = useRef<HTMLElement>(null)
  const [step, setStep] = useState(-1)
  const index = Math.max(0, step)
  const active = FACILITIES[index]

  useGSAP(() => {
    if (reducedMotion) return
    const track = section.current!
    // Finish the zoom before navigation so selecting a pin never jumps the camera.
    const reveal = gsap.timeline({ paused: true, defaults: { ease: 'none', duration: 1 } })
    reveal.fromTo('[data-facility-stage]', { scale: 1.09 }, { scale: 1, ease: 'power1.out' }, 0)
      .to('[data-cloud="back"]', { xPercent: 6, yPercent: -18 }, 0)
      .to('[data-cloud="left"]', { xPercent: -33, yPercent: -26 }, 0)
      .to('[data-cloud="right"]', { xPercent: 38, yPercent: -32 }, 0)
      .to('[data-cloud="front-left"]', { xPercent: -68, yPercent: 23 }, 0)
      .to('[data-cloud="front-right"]', { xPercent: 76, yPercent: 32 }, 0)
      .to('[data-clouds]', { opacity: 0, duration: 0.85, ease: 'sine.inOut' }, 0.15)
      .from('[data-pin]', { opacity: 0, stagger: 0.03, duration: 0.16 }, 0.75)
      .from('[data-facility-details], [data-photo-label]', { opacity: 0, y: 16, duration: 0.22 }, 0.78)

    let current: number | undefined
    const sync = ({ progress }: { progress: number }) => {
      const exposure = Math.min(1, progress / mapStart)
      reveal.progress(exposure)
      const next = Math.floor((progress - mapStart) / stepSize)
      const visible = exposure < 0.8 ? -1 : Math.max(0, Math.min(next, FACILITIES.length - 1))
      if (visible !== current) setStep(visible)
      current = visible
    }
    ScrollTrigger.create({
      trigger: track, start: 'top top', end: () => '+=' + travel(track),
      onUpdate: sync, onRefresh: sync,
    })
  }, { scope: section, dependencies: [reducedMotion], revertOnUpdate: true })

  useEffect(() => {
    if (!full) return
    function openHash() {
      const target = FACILITIES.findIndex(item => '#' + item.id === location.hash)
      if (target < 0) return
      const track = section.current!
      setStep(target)
      jumpTo(track, reducedMotion ? 0 : stopOffset(track, target))
    }
    const frame = requestAnimationFrame(openHash)
    window.addEventListener('hashchange', openHash)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('hashchange', openHash)
    }
  }, [full, reducedMotion])

  function select(target: number) {
    const next = (target + FACILITIES.length) % FACILITIES.length
    if (reducedMotion) setStep(next)
    else jumpTo(section.current!, stopOffset(section.current!, next))
  }

  return <section id="amenities" ref={section} className={styles.track} aria-label="Property amenities">
    <div className={styles.panel} data-facility-panel>
      <figure id="facility-map" className={styles.map} inert={!reducedMotion && step < 0}>
        <div data-facility-stage className={styles.stage}>
          <div className={styles.photo} style={{ '--focus-x': active.x + '%' } as CSSProperties}>
            <Picture src={OVERVIEW} alt="Illustrative aerial view of the Aarambika grounds" eager={full} />
            {FACILITIES.map((item, i) => <button key={item.id} data-pin={item.id} className={styles.pin}
              style={{ left: item.x + '%', top: item.y + '%' }} aria-label={'Show ' + item.label}
              tabIndex={index === i ? 0 : -1} aria-pressed={index === i} onClick={() => select(i)}>
              <Plus aria-hidden="true" />
            </button>)}
          </div>
        </div>
        <div className={styles.clouds} data-clouds aria-hidden="true">
          <div data-cloud="back" />
          <div data-cloud="left" />
          <div data-cloud="right" />
          <div data-cloud="front-left" />
          <div data-cloud="front-right" />
        </div>
        <PhotoLabel src={OVERVIEW} />
        <figcaption className={styles.details} data-facility-details>
          <div aria-live="polite" aria-atomic="true">
            <div key={active.id} className={styles.description}>
              <h3>{active.label}</h3>
              <p>{active.summary}</p>
            </div>
          </div>
          <div className={styles.controls}>
            <button className={shared.circle} aria-label="Previous facility" onClick={() => select(index - 1)}><ArrowLeft /></button>
            <span>{number(index + 1)} / {number(FACILITIES.length)}</span>
            <button className={shared.circle} aria-label="Next facility" onClick={() => select(index + 1)}><ArrowRight /></button>
          </div>
          <a className={shared.link} href={full ? '/contact' : '/amenities#' + active.id}>
            {full ? 'Plan a visit' : 'View all amenities'} <ArrowUpRight />
          </a>
        </figcaption>
      </figure>
    </div>
  </section>
}
