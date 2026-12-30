import { useId } from 'react'
import { BrandMark } from '../../../components/BrandMark'
import { ArrowDown } from 'lucide-react'
import type { gsap } from '../../../lib/gsap'
import styles from './HeroScrollTransition.module.css'

export function ScrollCue() {
  const arc = useId()
  return <>
    <span className={styles.cue} data-scroll-cue aria-hidden="true">
      <ArrowDown size={17} strokeWidth={1.8} />
    </span>
    <div data-scroll-arc className={styles.inscription} aria-hidden="true">
      <svg className={styles.arc} aria-hidden="true" viewBox="0 0 1000 500">
        <defs>
          <path id={arc} d="M 150 500 A 350 350 0 0 1 850 500" />
        </defs>
        <text>
          <textPath href={`#${arc}`} startOffset="50%" textAnchor="middle">Discover the experience</textPath>
        </text>
      </svg>
      <BrandMark className={styles.signature} />
    </div>
  </>
}

// The SVG and the panel mask share a bottom-centre origin and one live radius.
export function revealFromHero(timeline: ReturnType<typeof gsap.timeline>, panel: HTMLElement) {
  const hero = panel.closest('main')!.querySelector('[data-hero]')!
  const content = panel.querySelector<HTMLElement>('[data-highlights-content]')!
  const arc = panel.querySelector<HTMLElement>('[data-scroll-arc]')!
  const cover = () => Math.ceil(Math.hypot(panel.offsetWidth / 2, panel.offsetHeight)) + 2

  timeline.fromTo(panel, { '--radius': '36px' },
    { '--radius': () => Math.round(panel.offsetHeight * 0.96) + 'px', duration: 0.21 }, 0)
    .to(panel, { '--radius': () => cover() + 'px', duration: 0.13 }, 0.21)
    .to(panel.querySelector('[data-scroll-cue]'), { autoAlpha: 0, duration: 0.035 }, 0)
    .to(hero.querySelectorAll('[data-hero-content], [data-tour-link]'),
      { autoAlpha: 0, y: -24, duration: 0.105 }, 0.015)
    // SVG font sizes are in viewBox units. Limit the arc length on portrait screens.
    .fromTo(arc.querySelector('text'), { fontSize: 22 },
      { fontSize: () => Math.min(22, 23 * panel.offsetWidth / panel.offsetHeight), duration: 0.15 }, 0.065)
    .fromTo(arc,
      { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.055 }, 0.055)
    .to(arc, { yPercent: -85, autoAlpha: 0, duration: 0.092, ease: 'power1.in' }, 0.19)
    .fromTo(content, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.026 }, 0.213)
    .from(content, { yPercent: 110, duration: 0.127, ease: 'power1.out' }, 0.213)
    .fromTo(content.querySelectorAll('[data-heading-layer="0"] [data-line]'),
      { yPercent: 110 }, { yPercent: 0, duration: 0.061, stagger: 0.007, ease: 'power2.out' }, 0.208)
    .from(content.querySelectorAll('[data-image-inner="0"]'),
      { scale: 1.055, duration: 0.11 }, 0.23)
}
