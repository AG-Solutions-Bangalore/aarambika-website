import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { AREAS, HALL, SITE_META } from '../../../constant/site'
import { useSiteData } from '../../../context/SiteDataContext'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { getLenis } from '../../../hooks/useSmoothScroll'
import { ScrollTrigger, gsap, useGSAP } from '../../../lib/gsap'
import { buildViews } from './perspective/showcaseViews'
import type { OpenForm } from './RequestForm'
import { headerHeight, jumpTo } from './useJourney'
import { PhotoLabel, Picture } from './Views'
import shared from './Shared.module.css'
import styles from './SpacesPage.module.css'

const DETAIL_ROUTES: Record<string, string> = {
  'grand-hall': '/spaces/hall',
  'rooftop-garden': '/spaces/roof-garden',
}

const ENTIRE_PROPERTY_NOTE = 'The whole estate — hall, dining areas, gardens and rooftop — subject to availability.'

export function SpacesPage({ open }: { open: OpenForm }) {
  const root = useRef<HTMLDivElement>(null)
  const { halls } = useSiteData()
  const { reducedMotion } = useMotionPrefs()
  const views = useMemo(() => buildViews(halls), [halls])
  const [activeId, setActiveId] = useState(views[0]?.id ?? 'grand-hall')

  function scrollToSpace(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById('space-' + id)
    if (!target) return
    event.preventDefault()
    history.replaceState(null, '', '#space-' + id)
    target.focus({ preventScroll: true })
    const lenis = getLenis()
    if (lenis && !reducedMotion) {
      lenis.scrollTo(target, {
        offset: -headerHeight() - 12,
        duration: 1.05,
        easing: t => (1 - Math.cos(Math.PI * t)) / 2,
      })
    } else jumpTo(target, -headerHeight() - 12)
  }

  // Direct visits to /spaces#space-... arrive from the home and about previews.
  useEffect(() => {
    const hash = location.hash
    if (!hash.startsWith('#space-')) return
    let live = true
    document.fonts.ready.then(() => {
      if (!live) return
      const target = document.getElementById(hash.slice(1))
      if (target) jumpTo(target, -headerHeight() - 12)
    })
    return () => { live = false }
  }, [])

  useGSAP(() => {
    const page = root.current
    if (!page || reducedMotion) return

    const intro = gsap.timeline({ defaults: { ease: 'power3.out' } })
    intro
      .from('[data-spaces-line] > span', { yPercent: 140, duration: 1.05, stagger: 0.12 }, 0)
      .from('[data-spaces-intro]', { y: 22, opacity: 0, duration: 0.8 }, 0.28)
      .from('[data-index-item]', { y: 24, opacity: 0, duration: 0.7, stagger: 0.055 }, 0.42)

    page.querySelectorAll<HTMLElement>('[data-space-row]').forEach(row => {
      const body = row.querySelectorAll<HTMLElement>('[data-row-item]')
      gsap.fromTo(body, { y: 30, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.85, ease: 'power2.out', stagger: 0.08,
        scrollTrigger: { trigger: row, start: 'top 76%' },
      })
      const lines = row.querySelectorAll<HTMLElement>('[data-line]')
      if (lines.length) {
        gsap.fromTo(lines, { yPercent: 140 }, {
          yPercent: 0, duration: 0.95, ease: 'power3.out', stagger: 0.09,
          scrollTrigger: { trigger: row, start: 'top 74%' },
        })
      }
      const picture = row.querySelector<HTMLElement>('[data-frame] > [data-picture], [data-frame] > img')
      if (picture) {
        gsap.fromTo(picture, { yPercent: -4, scale: 1.08 }, {
          yPercent: 4, scale: 1.08, ease: 'none',
          scrollTrigger: { trigger: row, start: 'top bottom', end: 'bottom top', scrub: 0.35 },
        })
      }
      const ghost = row.querySelector<HTMLElement>('[data-row-number]')
      if (ghost) {
        gsap.fromTo(ghost, { yPercent: 26, xPercent: 2 }, {
          yPercent: -18, xPercent: -2, ease: 'none',
          scrollTrigger: { trigger: row, start: 'top bottom', end: 'bottom top', scrub: 0.4 },
        })
      }
      ScrollTrigger.create({
        trigger: row,
        start: 'top 55%',
        end: 'bottom 55%',
        onToggle: self => { if (self.isActive) setActiveId(row.dataset.spaceRow || '') },
      })
    })

    const cta = page.querySelectorAll<HTMLElement>('[data-spaces-cta] > *')
    if (cta.length) {
      gsap.fromTo(cta, { y: 26, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.85, ease: 'power2.out', stagger: 0.08,
        scrollTrigger: { trigger: '[data-spaces-cta]', start: 'top 86%' },
      })
    }

    let disposed = false
    document.fonts.ready.then(() => { if (!disposed) ScrollTrigger.refresh() })
    return () => { disposed = true }
  }, { scope: root, dependencies: [reducedMotion], revertOnUpdate: true })

  return <div ref={root} className={styles.spaces}>
    <section data-cover className={styles.hero}>
      <div data-landscape><Picture src={HALL} alt="Daylight across the vaulted timber ceiling of the convention hall" eager /></div>
      <div className={styles.heroShade} aria-hidden="true" />
      <div className={shared.wrap + ' ' + styles.heroInner}>
        <p className={styles.kicker}>Aarambika · {SITE_META.location}</p>
        <h1 className={styles.heroTitle} aria-label="Our spaces">
          <span className={styles.heroLine} data-spaces-line><span>Our</span></span>
          <span className={styles.heroLine} data-spaces-line><span><em>spaces.</em></span></span>
        </h1>
        <p className={styles.heroIntro} data-spaces-intro>
          Six spaces woven through the hall, gardens and rooftop. Explore each one, then tell us which belong in your celebration.
        </p>
      </div>
      <div className={shared.wrap + ' ' + styles.indexWrap}>
        <nav className={styles.index} aria-label="Explore spaces">
          {views.map(view => <a key={view.id} href={'#space-' + view.id} data-index-item onClick={event => scrollToSpace(event, view.id)}>
            <span className={styles.indexNumber}>{view.number}</span>
            <span className={styles.indexLabel}>{view.label}</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>)}
        </nav>
      </div>
      <PhotoLabel src={HALL} />
    </section>

    <div className={shared.wrap + ' ' + styles.rowsWrap}>
      <aside className={styles.rail} aria-label="Space index">
        <p className={styles.railTitle}>Six spaces</p>
        <ol className={styles.railList}>
          {views.map(view => <li key={view.id}>
            <a
              href={'#space-' + view.id}
              className={styles.railLink}
              aria-current={activeId === view.id ? 'true' : undefined}
              onClick={event => scrollToSpace(event, view.id)}
            >
              <span className={styles.railNumber}>{view.number}</span>
              <span className={styles.railLine} aria-hidden="true" />
              <span className={styles.railName}>{view.label}</span>
            </a>
          </li>)}
        </ol>
      </aside>

      <div className={styles.rows}>
        {views.map((view, index) => {
          const area = AREAS.find(item => item.id === view.id)
          const note = area ? area.publicNote : ENTIRE_PROPERTY_NOTE
          const detail = DETAIL_ROUTES[view.id]
          return <article
            key={view.id}
            id={'space-' + view.id}
            data-space-row={view.id}
            className={styles.row}
            tabIndex={-1}
          >
            <span className={styles.ghostNumber} aria-hidden="true" data-row-number>{view.number}</span>
            <figure className={styles.media} data-depth>
              <div data-frame className={shared.frame}>
                <Picture src={view.src} alt={view.imageAlt} eager={index < 2} />
              </div>
              <PhotoLabel src={view.src} />
            </figure>
            <div className={styles.body}>
              <div className={styles.meta} data-row-item>
                <span className={styles.metaNumber}>{view.number}</span>
                <span className={styles.metaRule} aria-hidden="true" />
                <span>{view.label}</span>
                {area?.badge && <span className={styles.badge}>{area.badge}</span>}
              </div>
              <h2 className={styles.title} data-row-item>
                <span className={styles.lineMask}><span className={styles.lineInner} data-line>{view.lines[0].text}</span></span>
                <span className={styles.lineMask}><span className={styles.lineInner} data-line><em>{view.lines[1].text}</em></span></span>
              </h2>
              <p className={styles.text} data-row-item>{view.text}</p>
              <p className={styles.note} data-row-item>{note}</p>
              <div className={styles.actions} data-row-item>
                {detail
                  ? <a href={detail} className={shared.link}>Explore {view.label} <ArrowUpRight /></a>
                  : <button type="button" className={shared.link} onClick={() => open({ kind: 'enquire', message: 'I’d like to know more about the ' + view.title + '.' })}>Ask about this space <ArrowUpRight /></button>}
                <button
                  type="button"
                  className={shared.btn}
                  onClick={() => open({ kind: 'booking', areaId: area ? view.id : undefined })}
                >
                  Book the venue <ArrowUpRight />
                </button>
              </div>
            </div>
          </article>
        })}
      </div>
    </div>

    <section className={styles.cta + ' ' + shared.dark}>
      <div className={shared.wrap + ' ' + styles.ctaInner} data-spaces-cta>
        <p className={styles.kicker}>Plan your day</p>
        <h2>Let’s find your <em>space.</em></h2>
        <p>Tell us how you’d like the day to flow and our team will suggest the right combination of hall, gardens and dining.</p>
        <div className={shared.actions}>
          <button type="button" className={shared.btn} onClick={() => open({ kind: 'booking' })}>Book the venue <ArrowUpRight /></button>
          <button type="button" className={shared.link} onClick={() => open({ kind: 'enquire' })}>Make an enquiry <ArrowUpRight /></button>
        </div>
      </div>
    </section>
  </div>
}
