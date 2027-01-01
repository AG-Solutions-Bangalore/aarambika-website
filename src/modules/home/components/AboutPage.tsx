import { useMemo, useRef, type ReactNode } from 'react'
import { ArrowDown, ArrowUpRight, Leaf, Moon, Trees, UtensilsCrossed } from 'lucide-react'
import { DAY, FACADE, FOUNTAIN, GATE, ROOF, SITE_META } from '../../../constant/site'
import { useSiteData } from '../../../context/SiteDataContext'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { ScrollTrigger, gsap, useGSAP } from '../../../lib/gsap'
import { buildViews } from './perspective/showcaseViews'
import type { OpenForm } from './RequestForm'
import { PhotoLabel, Picture } from './Views'
import shared from './Shared.module.css'
import styles from './AboutPage.module.css'

const STORY =
  'Aarambika is thoughtfully designed as a distinctive destination where nature, elegance and celebration come together. Inspired by Bali’s serene beauty, our venue offers a refreshing atmosphere with beautiful architecture, lush greenery and thoughtfully designed spaces for weddings, family gatherings and special occasions. Located in Bengaluru, Karnataka, Aarambika brings beautiful event spaces, dining experiences and welcoming surroundings together in one destination.'

const STATS = [
  { value: '30 ft', label: 'Vaulted timber ceiling' },
  { value: '400', label: 'Guests including dining at the hall' },
  { value: 'Two', label: 'Private green rooms' },
  { value: 'Six', label: 'Distinct spaces to gather' },
]

const PILLARS = [
  {
    icon: Leaf,
    title: 'Bali-inspired calm',
    copy: 'Carved timber, warm stone and soft greenery shape every threshold — from the arrival gate to the hall’s soaring vaulted ceiling.',
  },
  {
    icon: Trees,
    title: 'Gardens between moments',
    copy: 'A water court, shaded pergola and garden paths give guests room to wander between ceremonies, photographs and conversation.',
  },
  {
    icon: UtensilsCrossed,
    title: 'Meals made part of the day',
    copy: 'Main dining sits alongside the hall, with a separate rooftop dining area for evenings under the open sky.',
  },
  {
    icon: Moon,
    title: 'One destination, day to night',
    copy: 'A convention hall, dining areas and a rooftop garden sit together, so your celebration can move through the day without leaving the grounds.',
  },
]

const CHAPTERS = [
  {
    lines: ['Arrival &', 'vows'],
    image: GATE,
    alt: 'Carved arrival gate framed by greenery',
    label: 'Arrival gate',
    copy: 'Guests arrive through two distinct entrances — the 80 Feet Road approach framed by carved teak doors, or the quieter Lake & Temple View threshold. Under the hall’s 30-foot vaulted timber ceiling, morning vows take centre stage.',
  },
  {
    lines: ['A meal', 'together'],
    image: DAY,
    alt: 'The open-air dining pavilion in daylight',
    label: 'Dining pavilion',
    copy: 'Main dining sits alongside the hall and is included with it. For smaller pauses between ceremonies, the garden pergola beneath carved timber and cascading foliage seats up to 15 guests.',
  },
  {
    lines: ['Quiet corners', 'in the garden'],
    image: FOUNTAIN,
    alt: 'Carved stone fountain and garden water court',
    label: 'Water court',
    copy: 'Between rituals, guests wander past the water court, a stone well beneath flowering vines and stepping stones threaded through tropical planting — a natural backdrop for family portraits.',
  },
  {
    lines: ['Under the', 'open sky'],
    image: ROOF,
    alt: 'Rooftop garden terrace at golden hour',
    label: 'Rooftop garden',
    copy: 'As the light softens, the rooftop garden and separate rooftop dining areas open to the sky. Lantern light carries the celebration into the evening above the gardens.',
  },
]

function MaskedLines({ lines, className }: { lines: string[]; className?: string }) {
  return (
    <span className={className} data-lines>
      <span className={styles.lineMask}>
        <span className={styles.lineInner} data-line>
          {lines.map((line, index) => (
            <span key={line + index}>
              {index === lines.length - 1 ? <em>{line}</em> : line}
              {index < lines.length - 1 ? ' ' : null}
            </span>
          ))}
        </span>
      </span>
    </span>
  )
}

function StoryCopy({ text }: { text: string }) {
  const words = text.split(/\s+/)
  return (
    <>
      {words.map((word, index) => (
        <span key={index}>
          <span className={styles.storyWord} data-story-word>{word}</span>
          {index < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </>
  )
}

function ActionLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return <a href={href} className={className}>{children}</a>
}

export function AboutPage({ open }: { open: OpenForm }) {
  const root = useRef<HTMLDivElement>(null)
  const { reducedMotion } = useMotionPrefs()
  const { halls } = useSiteData()
  const spaces = useMemo(() => buildViews(halls), [halls])

  useGSAP(() => {
    const page = root.current
    if (!page || reducedMotion) return

    const intro = gsap.timeline({ defaults: { ease: 'power3.out' } })
    intro
      .from('[data-hero-line] > span', { yPercent: 140, duration: 1.05, stagger: 0.12 }, 0)
      .from('[data-hero-kicker]', { y: 18, opacity: 0, duration: 0.7 }, 0.1)
      .from('[data-hero-copy] > *', { y: 22, opacity: 0, duration: 0.8, stagger: 0.09 }, 0.3)
      .from('[data-hero-cue]', { opacity: 0, y: 12, duration: 0.7 }, 0.75)

    const storyWords = page.querySelectorAll<HTMLElement>('[data-story-word]')
    if (storyWords.length) {
      gsap.fromTo(storyWords, { color: '#bbbfbb' }, {
        color: '#46524c',
        ease: 'none',
        stagger: 0.32,
        scrollTrigger: { trigger: '[data-story-copy]', start: 'top 72%', end: 'top 18%', scrub: 0.15 },
      })
    }

    page.querySelectorAll<HTMLElement>('[data-lines]').forEach(group => {
      const lines = group.querySelectorAll<HTMLElement>('[data-line]')
      gsap.fromTo(lines, { yPercent: 140 }, {
        yPercent: 0,
        duration: 0.95,
        ease: 'power3.out',
        stagger: 0.09,
        scrollTrigger: { trigger: group, start: 'top 88%' },
      })
    })

    page.querySelectorAll<HTMLElement>('[data-rise]').forEach(el => {
      gsap.fromTo(el, { y: 26, opacity: 0 }, {
        y: 0,
        opacity: 1,
        duration: 0.85,
        ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 92%' },
      })
    })

    const stats = page.querySelectorAll<HTMLElement>('[data-stat]')
    if (stats.length) {
      gsap.fromTo(stats, {
        y: 44, rotationX: 38, opacity: 0.25, transformPerspective: 800, transformOrigin: '50% 100%',
      }, {
        y: 0, rotationX: 0, opacity: 1, duration: 0.8, ease: 'power2.out', stagger: 0.08,
        scrollTrigger: { trigger: '[data-stats]', start: 'top 86%' },
      })
    }

    const portrait = page.querySelector<HTMLElement>('[data-portrait]')
    if (portrait) {
      gsap.fromTo(portrait, { clipPath: 'inset(10% 10% 10% 10% round 48% 48% 0 0)' }, {
        clipPath: 'inset(0% 0% 0% 0% round 48% 48% 0 0)',
        ease: 'none',
        scrollTrigger: { trigger: portrait, start: 'top 92%', end: 'top 48%', scrub: 0.3 },
      })
      const photo = portrait.querySelector<HTMLElement>('[data-picture], img')
      if (photo) {
        gsap.fromTo(photo, { yPercent: -6, scale: 1.14 }, {
          yPercent: 6, scale: 1.14, ease: 'none',
          scrollTrigger: { trigger: portrait, start: 'top bottom', end: 'bottom top', scrub: 0.3 },
        })
      }
    }

    page.querySelectorAll<HTMLElement>('[data-chapter]').forEach(chapter => {
      const items = chapter.querySelectorAll<HTMLElement>('[data-chapter-item]')
      gsap.fromTo(items, { y: 28, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.85, ease: 'power2.out', stagger: 0.08,
        scrollTrigger: { trigger: chapter, start: 'top 78%' },
      })
      const picture = chapter.querySelector<HTMLElement>('[data-frame] > [data-picture], [data-frame] > img')
      if (picture) {
        gsap.fromTo(picture, { yPercent: -4, scale: 1.09 }, {
          yPercent: 4, scale: 1.09, ease: 'none',
          scrollTrigger: { trigger: chapter, start: 'top bottom', end: 'bottom top', scrub: 0.35 },
        })
      }
    })

    const cards = page.querySelectorAll<HTMLElement>('[data-space-card]')
    if (cards.length) {
      gsap.fromTo(cards, {
        y: 46, rotationX: 10, opacity: 0, transformPerspective: 1100, transformOrigin: '50% 100%',
      }, {
        y: 0, rotationX: 0, opacity: 1, duration: 0.85, ease: 'power3.out', stagger: 0.075,
        scrollTrigger: { trigger: '[data-space-grid]', start: 'top 84%' },
      })
    }

    const drift = page.querySelector<HTMLElement>('[data-drift-text]')
    if (drift && drift.parentElement) {
      gsap.fromTo(drift, { xPercent: -3 }, {
        xPercent: 3, ease: 'none',
        scrollTrigger: { trigger: drift.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
      })
    }

    let disposed = false
    document.fonts.ready.then(() => { if (!disposed) ScrollTrigger.refresh() })
    return () => { disposed = true }
  }, { scope: root, dependencies: [reducedMotion], revertOnUpdate: true })

  return <div ref={root} className={styles.about}>
    <section data-cover className={styles.hero + ' ' + shared.dark}>
      <div data-landscape><Picture src={FACADE} alt="The Aarambika facade at dusk" eager /></div>
      <div className={styles.heroShade} aria-hidden="true" />
      <div className={shared.wrap + ' ' + styles.heroInner}>
        <p className={styles.kicker} data-hero-kicker>About {SITE_META.brand}</p>
        <h1 className={styles.heroTitle} aria-label="A beginning in the green.">
          <span className={styles.heroLine} data-hero-line><span>A beginning</span></span>
          <span className={styles.heroLine} data-hero-line><span>in the <em>green.</em></span></span>
        </h1>
        <div className={styles.heroCopy} data-hero-copy>
          <p>A Bali-inspired convention hall and rooftop garden in {SITE_META.location}, made for weddings, family gatherings and every occasion in between.</p>
          <div className={styles.heroActions}>
            <button type="button" className={shared.btn} onClick={() => open({ kind: 'booking' })}>
              Book the venue <ArrowUpRight />
            </button>
            <a href="#story" className={shared.link}>Read our story <ArrowDown /></a>
          </div>
        </div>
      </div>
      <a className={styles.cue} href="#story" data-hero-cue aria-label="Scroll to our story"><ArrowDown /></a>
      <PhotoLabel src={FACADE} />
    </section>

    <section id="story" className={shared.wrap + ' ' + styles.story}>
      <div className={styles.storyCopy} data-story-copy>
        <p className={styles.eyebrow}>Our story</p>
        <h2 className={styles.storyHeading}>Where nature <em>celebrates with you.</em></h2>
        <p className={styles.storyText}><StoryCopy text={STORY} /></p>
      </div>
      <div className={styles.storyVisual}>
        <figure className={styles.portrait} data-portrait>
          <Picture src="/images/ref-well.jpeg" alt="A flowering canopy over a stone well" />
          <PhotoLabel src="/images/ref-well.jpeg" />
        </figure>
        <div className={styles.floatingCard + " border-none!" } data-rise>
          <span className={styles.floatingNumber}>06</span>
          <span>spaces woven through one garden estate</span>
        </div>
      </div>
    </section>

    <section className={styles.statsSection} aria-label="Aarambika at a glance">
      <div className={shared.wrap}>
        <div className={styles.statsHead} data-rise>
          <p className={styles.eyebrow}>At a glance</p>
          <h2>Plan your day <em>at a glance.</em></h2>
        </div>
        <div className={styles.stats} data-stats>
          {STATS.map(stat => <div key={stat.label} className={styles.stat} data-stat>
            <strong>{stat.value}</strong>
            <span>{stat.label}</span>
          </div>)}
        </div>
      </div>
    </section>

    <section className={styles.driftBand} aria-hidden="true">
      <p className={styles.driftText} data-drift-text>Nature <span>·</span> Elegance <span>·</span> Celebration</p>
    </section>

    <section className={shared.wrap + ' ' + styles.pillarsSection}>
      <div className={styles.sectionHead} data-rise>
        <p className={styles.eyebrow}>The feeling</p>
        <h2>Thoughtful by <em>design.</em></h2>
      </div>
      <div className={styles.pillars}>
        {PILLARS.map(({ icon: Icon, title, copy }) => <article key={title} className={styles.pillar} data-rise>
          <span className={styles.pillarIcon} aria-hidden="true"><Icon /></span>
          <h3>{title}</h3>
          <p>{copy}</p>
        </article>)}
      </div>
    </section>

    <section className={styles.daySection}>
      <div className={shared.wrap}>
        <div className={styles.sectionHead} data-rise>
          <p className={styles.eyebrow}>A day at Aarambika</p>
          <h2>From morning vows <em>to evening light.</em></h2>
        </div>
        <div className={styles.chapters}>
          {CHAPTERS.map((chapter, index) => <article key={chapter.label} id={'chapter-' + (index + 1)} className={styles.chapter} data-chapter>
            <figure className={styles.chapterFigure} data-depth>
              <div data-frame className={shared.frame}>
                <Picture src={chapter.image} alt={chapter.alt} />
              </div>
              <PhotoLabel src={chapter.image} />
            </figure>
            <div className={styles.chapterCopy}>
              <h3 className={styles.chapterTitle} data-chapter-item>
                <MaskedLines lines={chapter.lines} />
              </h3>
              <p className={styles.chapterText} data-chapter-item>{chapter.copy}</p>
              <span className={styles.chapterLabel} data-chapter-item>{chapter.label}</span>
            </div>
          </article>)}
        </div>
      </div>
    </section>

    <section className={shared.wrap + ' ' + styles.spacesSection}>
      <div className={styles.spacesHead} data-rise>
        <div>
          <p className={styles.eyebrow}>The spaces</p>
          <h2>Six spaces. <em>One destination.</em></h2>
        </div>
        <ActionLink href="/spaces" className={shared.link}>Explore all spaces <ArrowUpRight /></ActionLink>
      </div>
      <div className={styles.spaceGrid} data-space-grid>
        {spaces.map(view => <a key={view.id} href={'/spaces#space-' + view.id} className={styles.spaceCard} data-space-card>
          <figure className={styles.spaceMedia}>
            <Picture src={view.src} alt={view.imageAlt} />
            <PhotoLabel src={view.src} />
          </figure>
          <div className={styles.spaceBody}>
            <p className={styles.spaceMeta}><span>{view.number}</span>{view.label}</p>
            <h3>{view.title}</h3>
            <p className={styles.spaceText}>{view.text}</p>
            <span className={styles.spaceMore}>View space <ArrowUpRight /></span>
          </div>
        </a>)}
      </div>
    </section>

    <section className={styles.cta + ' ' + shared.dark}>
      <div data-landscape><Picture src="/images/celebration-reception.jpg" alt="An evening celebration beneath lanterns" /></div>
      <div className={styles.ctaShade} aria-hidden="true" />
      <div className={shared.wrap + ' ' + styles.ctaInner}>
        <p className={styles.eyebrow} data-rise>Visit us</p>
        <h2 data-rise>Come walk the grounds <em>with us.</em></h2>
        <p data-rise>Share your preferred date and our team will call you to plan a visit.</p>
        <div className={shared.actions} data-rise>
          <button type="button" className={shared.btn} onClick={() => open({ kind: 'booking' })}>Book the venue <ArrowUpRight /></button>
          <button type="button" className={shared.link} onClick={() => open({ kind: 'enquire' })}>Make an enquiry <ArrowUpRight /></button>
        </div>
      </div>
      <PhotoLabel src="/images/celebration-reception.jpg" />
    </section>
  </div>
}
