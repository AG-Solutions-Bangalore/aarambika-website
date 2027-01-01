import clsx from 'clsx'
import sharedStyles from './Shared.module.css'
import styles from './LandingPage.module.css'
import tourStyles from './Tour.module.css'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowUp, ArrowUpRight, Menu, X } from 'lucide-react'
import { BrandMark } from '../../../components/BrandMark'
import { FluidWordmark } from '../../../components/FluidWordmark'
import { WebsiteIntro } from '../../../components/WebsiteIntro'
import { NAV_LINKS, FACADE, HALL, ROOF, SITE_META, VENUE_PATHS } from '../../../constant/site'
import { hallCover, resolveImageUrl, sortByOrder, type SitemapEntry } from '../../../lib/api'
import { legacyHallMatcher } from '../../../lib/siteContent'
import { shouldPlayIntro, type IntroPhase } from '../../../lib/scroll'
import { useSiteData } from '../../../context/SiteDataContext'
import { SplitText, ScrollTrigger, gsap, useGSAP } from '../../../lib/gsap'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { getLenis } from '../../../hooks/useSmoothScroll'
import { VenuePage } from './VenuePage'
import { Actions, Dining, Facts, Gardens, Hero, Invitation } from './Tour'
import { Amenities } from './Amenities'
import { PropertyHighlights } from './PropertyHighlights'
import { Gallery, PhotoLabel, Picture } from './Views'
import { Occasions } from './Occasions'
import { Spaces } from './Spaces'
import { PerspectiveShowcase } from './perspective/PerspectiveShowcase'
import type { OpenForm, Selection } from './RequestForm'
import { headerHeight, jumpTo, useJourney } from './useJourney'

// The booking / enquiry dialog only loads when a visitor opens it.
const RequestForm = lazy(() => import('./RequestForm').then(module => ({ default: module.RequestForm })))

const pages = {
  '/about': { title: 'About Aarambika', src: FACADE, text: 'Aarambika brings a Bali-inspired convention hall and a rooftop garden together in Bengaluru, Karnataka. From a carved entrance to a shaded dining pavilion, each space has its own part in your day.' },
  '/spaces/hall': { title: 'Grand Convention Hall', src: HALL, areaId: 'grand-hall', text: 'A 30-foot vaulted ceiling rises over the hall. Two private green rooms with attached restrooms give families a place to prepare. The venue accommodates up to 400 guests including dining, subject to confirmation.' },
  '/spaces/roof-garden': { title: 'Rooftop Garden', src: ROOF, areaId: 'rooftop-garden', text: 'An open-air setting for ceremonies and evening gatherings. Select the rooftop garden and rooftop dining separately in your request. The team will confirm seating and dining arrangements.' },
  '/privacy': { title: 'Privacy notice', src: FACADE, text: 'We store the details you send, the request time and the page you came from so the venue team can follow up. Sending a request does not reserve a date. You can use Enquiry to ask about your information or request a correction or deletion.' },
}
const formAtPath = (): Selection | null => {
  if (location.pathname === '/enquire') return { kind: 'enquire' }
  return null
}

type FooterLink = { label: string; href?: string; selection?: Selection }

/** Backend sitemap rows become footer links; only routes this site implements are rendered. */
const SITEMAP_PAGE_PATHS = new Set([
  'about', 'blogs', 'spaces', 'spaces/hall', 'spaces/roof-garden', 'amenities', 'gallery',
  'contact', 'celebrations', 'dining', 'privacy',
])

function sitemapLink(entry: SitemapEntry): FooterLink | null {
  if (String(entry.page_two_status || 'Active').toLowerCase() !== 'active') return null
  const raw = String(entry.page_two_url || '').trim()
  if (!raw) return null
  const slug = raw
    .replace(/^https?:\/\/[^/]+\//i, '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/[?#].*$/, '')
    .replace(/\.(html?|php)$/i, '')
    .toLowerCase()
  const type = String(entry.page_two_type || '').toLowerCase()
  const label = String(entry.page_two_name || slug).trim() || slug
  if (slug === 'booking' || slug === 'book' || type === 'booking') return { label, href: '/booking' }
  if (slug === 'enquire' || slug === 'enquiry' || type === 'enquire') return { label, selection: { kind: 'enquire' } }
  if (slug === 'home') return { label, href: '/' }
  if (SITEMAP_PAGE_PATHS.has(slug)) return { label, href: '/' + slug }
  return null
}

function SpaceDetail({ areaId, fallback }: { areaId: string; fallback: { title: string; src: string; text: string } }) {
  const { halls } = useSiteData()
  const hall = useMemo(() => halls.find(item => legacyHallMatcher(areaId)(item.hall)), [halls, areaId])
  const photos = useMemo(() => {
    if (!hall) return []
    const list = sortByOrder(hall.images)
      .filter(image => String(image.hall_images_status ?? 'Active').toLowerCase() !== 'inactive')
      .map(image => resolveImageUrl(image.hall_images, 'Hall', ''))
      .filter(Boolean)
    return list.length ? list : [hallCover(hall, fallback.src)]
  }, [hall, fallback.src])
  const [active, setActive] = useState(0)
  const safeIndex = Math.min(active, Math.max(photos.length - 1, 0))
  const current = photos[safeIndex] || fallback.src
  const title = hall?.hall || fallback.title
  return <div className={styles.spaceTrack}>
    <section data-wrap className={clsx(sharedStyles.section, sharedStyles.wrap, sharedStyles.split, styles.detail, styles.spaceDetail)}>
      <figure><Picture src={current} alt={title} eager /><PhotoLabel src={current} /></figure>
      <div>
        <h1>{title}</h1>
        <p>{fallback.text}</p>
        {photos.length > 1 && <div className={styles.spaceThumbs} role="group" aria-label="Hall photos">
          {photos.map((photo, index) => <button key={photo + index} type="button" aria-pressed={safeIndex === index} aria-label={'Show photo ' + (index + 1) + ' of ' + title} onClick={() => setActive(index)}><Picture src={photo} alt="" /></button>)}
        </div>}
        <p className={styles.spaceCount}>{photos.length > 1 ? photos.length + ' photos from Aarambika' : 'Aarambika venue photo'}</p>
      </div>
    </section>
  </div>
}

function About({ title, src, text }: typeof pages['/about']) {
  const track = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLParagraphElement>(null)
  const { reducedMotion } = useMotionPrefs()

  useGSAP(() => {
    if (reducedMotion) return
    const paragraph = copy.current!
    const section = paragraph.closest('section')!
    const start = () => Math.max(0, paragraph.offsetTop - innerHeight * 0.55)
    const position = () => section.style.setProperty('--about-top', -start() + 'px')
    position()
    const split = SplitText.create(paragraph, { type: 'words,chars', tag: 'span' })
    gsap.from(split.chars, {
      color: '#babcb8',
      duration: 8,
      stagger: 1,
      ease: 'none',
      scrollTrigger: {
        trigger: track.current,
        onRefreshInit: position,
        start,
        end: () => Math.min(innerHeight, start() + track.current!.offsetHeight - section.offsetHeight),
        scrub: 0.12,
      },
    })
    return () => {
      split.revert()
      section.style.removeProperty('--about-top')
    }
  }, { scope: track, dependencies: [reducedMotion], revertOnUpdate: true })

  return <div ref={track} className={styles.aboutTrack}>
    <section className={clsx(sharedStyles.section, sharedStyles.wrap, sharedStyles.split, styles.detail)}>
      <figure data-depth data-arch><Picture src={src} alt={title} eager /><PhotoLabel src={src} /></figure>
      <div><h1>About <em>{SITE_META.brand}</em></h1><p ref={copy}>{text}</p></div>
    </section>
  </div>
}

function Details({ path, open }: { path: string; open: OpenForm }) {
  if (path === '/spaces/hall') return <SpaceDetail areaId="grand-hall" fallback={pages['/spaces/hall']} />
  if (path === '/spaces/roof-garden') return <SpaceDetail areaId="rooftop-garden" fallback={pages['/spaces/roof-garden']} />
  if (path === '/amenities') return <Amenities full />
  if (path === '/celebrations') return <Occasions full open={open} />
  if (path === '/dining') return <Dining full open={open} />
  const page = pages[path as keyof typeof pages]
  if (!page) return <section data-wrap className={clsx(sharedStyles.wrap, sharedStyles.section)}><h1>Page not found</h1><a href="/" data-link className={sharedStyles.link}>Back to Aarambika</a></section>
  return <section data-wrap className={clsx(sharedStyles.section, sharedStyles.wrap, sharedStyles.split, styles.detail)}>
    <figure><Picture src={page.src} alt={page.title} eager /><PhotoLabel src={page.src} /></figure>
    <div><h1>{page.title}</h1><p>{page.text}</p></div>
  </section>
}

function FlipText({ children }: { children: string }) {
  return <span className={styles.flip}>
    <span>{children}</span>
    <span aria-hidden="true">{children}</span>
  </span>
}

function Footer({ open, home, inert = false }: { open: OpenForm; home: boolean; inert?: boolean }) {
  const [year] = useState(() => new Date().getFullYear())
  const { company, sitemap } = useSiteData()
  const quickLinks = useMemo(() => sitemap.map(sitemapLink).filter((link): link is FooterLink => link !== null), [sitemap])
  const mobile = company?.company_mobile_no?.trim() || ''
  const landline = company?.company_landline_no?.trim() || ''
  const email = company?.company_email?.trim() || ''
  const address = company?.company_address?.trim() || ''
  const telHref = (value: string) => 'tel:' + value.replace(/[^\d+]/g, '')

  return <footer data-dark className={sharedStyles.dark} inert={inert}>
    <div data-footer-panel className={styles.footerPanel}>
      <div data-wrap className={sharedStyles.wrap}>
        <div className={styles.footTop}>
          <div><a href="/" aria-label="Aarambika home"><BrandMark /></a>
            <p>A Bali-inspired convention hall and rooftop garden in {SITE_META.location}.</p>
          </div>
          <div><h3>Venue</h3><a href="/about"><FlipText>About</FlipText></a><a href="/spaces"><FlipText>Spaces</FlipText></a><a href="/spaces/hall"><FlipText>Grand Hall</FlipText></a><a href="/spaces/roof-garden"><FlipText>Rooftop Garden</FlipText></a></div>
          <div><h3>Explore</h3><a href="/blogs"><FlipText>Blogs</FlipText></a><a href="/celebrations"><FlipText>Celebrations</FlipText></a><a href="/dining"><FlipText>Dining</FlipText></a><a href="/amenities"><FlipText>Amenities</FlipText></a><a href="/gallery"><FlipText>Gallery</FlipText></a><a href="/contact"><FlipText>Contact</FlipText></a></div>
          <div><h3>Quick links</h3>
            {quickLinks.length ? quickLinks.map(link => link.selection
              ? <button key={link.label + link.selection.kind} onClick={() => open(link.selection!)}><FlipText>{link.label}</FlipText></button>
              : <a key={link.label + link.href} href={link.href}><FlipText>{link.label}</FlipText></a>)
              : <>
                <a href="/booking"><FlipText>Booking</FlipText></a>
                <button onClick={() => open({ kind: 'enquire' })}><FlipText>Enquiry</FlipText></button>
              </>}
            <address className={styles.footContact}>
              {address && <span>{address}</span>}
              {mobile && <a href={telHref(mobile)}>{mobile}</a>}
              {landline && landline !== mobile && <a href={telHref(landline)}>{landline}</a>}
              {email && <a href={'mailto:' + email}>{email}</a>}
              {!address && !mobile && !landline && !email && <span>Bengaluru, Karnataka</span>}
            </address>
          </div>
          <a className={sharedStyles.circle} data-magnet aria-label="Back to top" href={home ? '#top' : '/'}><ArrowUp /></a>
        </div>
        <FluidWordmark text="Aarambika" />
        <div className={styles.copyright}><span>© {year} Aarambika</span><a href="/privacy"><FlipText>Privacy notice</FlipText></a></div>
      </div>
    </div>
  </footer>
}

function isVenuePage(path: string): path is typeof VENUE_PATHS[number] {
  return VENUE_PATHS.some(route => route === path)
}

export default function LandingPage() {
  const [path] = useState(() => {
    if (history.state?.request) return history.state.source || '/'
    return formAtPath() ? '/' : location.pathname.replace(/\/$/, '') || '/'
  })
  return <SitePage path={path} />
}

function SitePage({ path }: { path: string }) {
  const home = path === '/'
  const { loading } = useSiteData()
  const [initialHash] = useState(() => location.hash)
  // The events list above Dining changes the scroll distance when its data arrives.
  const waitingForEvents = (initialHash === '#dining' || initialHash === '#amenities') && loading
  const root = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState(false)
  const [selection, setSelection] = useState<Selection | null>(() => history.state?.request ? history.state : formAtPath())
  const [roof, setRoof] = useState(false)
  const canPlayIntro = home && !selection && (!location.hash || location.hash === '#top')
  const [introHandled] = useState(() => shouldPlayIntro(canPlayIntro))
  const [introActive, setIntroActive] = useState(introHandled)
  const [introPhase, setIntroPhase] = useState<IntroPhase>(() => (introHandled ? 'LOADING' : 'COMPLETE'))
  const [isSceneReady, setIsSceneReady] = useState(false)
  const [loadProgress, setLoadProgress] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  const handleSceneReady = useCallback(() => {
    setIsSceneReady(true)
  }, [])
  const handleSceneError = useCallback((message: string) => {
    setIsSceneReady(false)
    setLoadError(message)
  }, [])
  const handleRetry = useCallback(() => {
    setLoadError(null)
    setLoadProgress(null)
    setIsSceneReady(false)
    setIntroPhase('LOADING')
    setRetryKey(k => k + 1)
  }, [])
  const heroReady = introPhase === 'COMPLETE' && isSceneReady
  const { refresh } = useJourney(root, setRoof, heroReady)
  // Recalculate all scroll geometry once the intro has cleared and the scene is live.
  useEffect(() => {
    if (!heroReady) return
    let alive = true
    const kick = () => { if (alive) ScrollTrigger.refresh() }
    const frame = requestAnimationFrame(kick)
    document.fonts.ready.then(kick)
    return () => { alive = false; cancelAnimationFrame(frame) }
  }, [heroReady])
  const headerToggle = useRef<HTMLButtonElement>(null)
  const open: OpenForm = options => {
    if (menu) headerToggle.current?.focus()
    setMenu(false)
    history.pushState({ request: true, source: path, ...options }, '', '/' + options.kind)
    setSelection(options)
  }
  const close = () => {
    if (history.state?.request) history.back()
    else {
      history.replaceState(null, '', path)
      setSelection(null)
    }
  }
  useEffect(() => {
    function pop() {
      setSelection(history.state?.request ? history.state : formAtPath())
      setMenu(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && menu) { setMenu(false); headerToggle.current?.focus() }
    }
    window.addEventListener('popstate', pop)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('popstate', pop)
      window.removeEventListener('keydown', escape)
    }
  }, [menu])
  useLayoutEffect(() => {
    if (!selection) refresh()
    document.title = (selection ? selection.kind === 'booking' ? 'Booking request' : 'Make an enquiry' :
      home ? 'Where Nature Celebrates With You' :
      path === '/amenities' ? 'Amenities' : document.querySelector('h1')?.textContent) + ' | Aarambika'
  }, [selection, refresh, home, path])

  useEffect(() => {
    if (!home) return
    function navigate(hash: string, animate = false) {
      const target = document.getElementById(hash.substring(1))
      if (!target) return
      setMenu(false)
      const isTop = hash === '#top'
      if (hash === '#spaces') setRoof(false)
      let offset = isTop || hash === '#dining' || hash === '#amenities' ? 0 : -headerHeight()
      if (hash === '#entrances') {
        const panel = target.querySelector<HTMLElement>('[data-highlights-panel]')
        offset = panel ? (target.offsetHeight - panel.offsetHeight) * 0.41 : 0
      }
      const lenis = getLenis()
      if (animate && lenis && hash !== '#main') {
        const screens = Math.abs(target.getBoundingClientRect().top + offset) / window.innerHeight
        lenis.scrollTo(target, {
          offset,
          duration: Math.min(1.65, 0.45 + Math.sqrt(screens) * 0.32),
          easing: t => (1 - Math.cos(Math.PI * t)) / 2,
        })
      } else jumpTo(target, offset)
      const focus = target.matches('[data-perspective]') ? target : target.querySelector<HTMLElement>('h1,h2') || target
      focus.tabIndex = -1
      focus.focus({ preventScroll: true })
    }
    function click(e: MouseEvent) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      const link = e.target instanceof Element ? e.target.closest('a') : null
      if (!link?.hash || link.pathname !== '/' || link.origin !== location.origin) return
      e.preventDefault()
      history.replaceState(null, '', link.hash === '#top' ? '/' : '/' + link.hash)
      navigate(link.hash, true)
    }
    let live = true
    if (initialHash && !waitingForEvents && !formAtPath()) document.fonts.ready.then(() => {
      if (live && location.hash === initialHash) { getLenis()?.resize(); navigate(initialHash) }
    })
    document.addEventListener('click', click)
    return () => { live = false; document.removeEventListener('click', click) }
  }, [home, initialHash, waitingForEvents])

  const detail = pages[path as keyof typeof pages]
  const [now] = useState(() => Date.now())
  const notice = import.meta.env.VITE_PREVIEW_START && import.meta.env.VITE_PREVIEW_END &&
    now >= Date.parse(import.meta.env.VITE_PREVIEW_START) && now < Date.parse(import.meta.env.VITE_PREVIEW_END)
  return <div ref={root} data-journey={home || undefined} data-inner-page={!home || undefined} className={home ? sharedStyles.journey : sharedStyles.innerPage}>
    <a href="#main" className={sharedStyles.skip}>Skip to content</a>
    <span className="mousefollower" aria-hidden="true" />
    {home && notice && <div data-notice className={sharedStyles.notice}>{SITE_META.announcement}
      <button onClick={() => open({ kind: 'enquire', message: SITE_META.announcementPrefill })}>Request a visit <ArrowUpRight /></button></div>}
    <header className={menu ? styles.menuActive : ''} inert={introActive}>
      <a href="/#top" aria-label="Aarambika home"><BrandMark /></a>
      <nav data-lenis-prevent={menu || undefined} id="nav" aria-label="Main navigation">
        {NAV_LINKS.map(item => <a key={item.href} href={'/' + item.href} aria-current={path === '/' + item.href ? 'page' : undefined}><FlipText>{item.label}</FlipText></a>)}
        <a className={styles.mobileLink} href="/amenities"><FlipText>Amenities</FlipText></a>
        <a className={styles.mobileLink} href="/booking"><FlipText>Booking</FlipText></a>
        <a className={styles.mobileLink} href="/enquire"><FlipText>Enquiry</FlipText></a>
      </nav>
      <div className={styles.quick}>
        <button onClick={() => open({ kind: 'enquire' })}><FlipText>Enquiry</FlipText></button>
        <a data-btn className={sharedStyles.btn} href="/booking"><FlipText>Booking</FlipText> <ArrowUpRight /></a>
      </div>
      <button ref={headerToggle} className={styles.burger} aria-controls="nav" aria-expanded={menu} aria-label={menu ? 'Close menu' : 'Open menu'} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
    </header>
    <main id="main" inert={menu || introActive}>
      {home ? <>
        <Hero
          introActive={introActive}
          suppressArrival={introHandled}
          revealed={introPhase === 'COMPLETE'}
          retryKey={retryKey}
          onSceneReady={handleSceneReady}
          onPhase={setIntroPhase}
          onProgress={setLoadProgress}
          onError={handleSceneError}
        />
        <PropertyHighlights open={open} />
        <Facts />
        <PerspectiveShowcase />
        <Spaces roof={roof} refresh={refresh} />
        <Gardens />
        <Occasions open={open} />
        <Dining open={open} />
        <Amenities />
        <Gallery />

        <Invitation open={open} />
      </> : isVenuePage(path) ? (
        <VenuePage path={path} open={open} about={path === '/about' && <About {...pages['/about']} />} />
      ) : <>
        <Details path={path} open={open} />
        <div data-wrap className={clsx(sharedStyles.wrap, tourStyles.innerActions, tourStyles.invitation)}><Actions open={open} areaId={detail && 'areaId' in detail ? detail.areaId : undefined} /></div>
      </>}
    </main>
    <Footer home={home} open={open} inert={introActive} />
    <WebsiteIntro
      isSceneReady={isSceneReady}
      phase={introPhase}
      progress={loadProgress}
      error={loadError}
      onRetry={handleRetry}
      enabled={canPlayIntro}
      onPhaseChange={setIntroPhase}
      onActiveChange={setIntroActive}
    />
    {selection && <Suspense fallback={null}><RequestForm selection={selection} close={close} source={path} /></Suspense>}
  </div>
}
