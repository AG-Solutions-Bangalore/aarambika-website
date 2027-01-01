import { lazy, Suspense, useRef, type MouseEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUpRight } from 'lucide-react'
import { DAY, FOUNTAIN, HALL, ROOF, SITE_META, VENUE_PATHS } from '../../../constant/site'
import { useSiteData } from '../../../context/SiteDataContext'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'
import { getLenis } from '../../../hooks/useSmoothScroll'
import { headerHeight } from './useJourney'
import { gsap, ScrollTrigger, useGSAP } from '../../../lib/gsap'
import { GalleryReel } from './GalleryReel'
import { Gallery, PhotoLabel, Picture } from './Views'
import type { OpenForm } from './RequestForm'
import shared from './Shared.module.css'
import styles from './VenuePage.module.css'

const RequestForm = lazy(() => import('./RequestForm').then(module => ({ default: module.RequestForm })))

type VenuePath = typeof VENUE_PATHS[number]

const spaces = [
  { title: 'Grand Convention Hall', src: HALL, href: '/spaces/hall',
    copy: 'A 30-foot timber vault frames the ceremony. Two private green rooms give families space to prepare, and the main dining area is included with the hall.' },
  { title: 'Rooftop Garden', src: ROOF, href: '/spaces/roof-garden',
    copy: 'Gather outdoors for vows or an evening reception among the plants. Tell us how many guests you expect so we can suggest a seating layout.' },
  { title: 'Dining', src: DAY, href: '/dining',
    copy: 'Choose the main dining area alongside the hall or request rooftop dining separately for a meal under the evening sky.' },
  { title: 'Garden pergola', src: '/images/pergola-detail.jpg', href: '/amenities#pergola',
    copy: 'A shaded spot for up to 15 guests. Ask about adding the pergola for a family gathering or a quiet pause between ceremonies.' },
]

const posts = [
  { title: 'A hall or a garden for your vows?', src: '/images/celebration-wedding.jpg',
    copy: 'Picture the moment your guests take their seats. Will everyone be looking towards a stage, or gathered close around the couple?',
    paragraphs: [
      'For a stage ceremony, walk to the back of the Grand Convention Hall during your visit. Check the view from both sides of the aisle and leave room for the photographer to move between rows.',
      'For a rooftop ceremony, visit at the hour you plan to exchange vows. See where the shadows fall and ask the team to sketch an indoor alternative in case of rain. Confirm which spaces your proposal includes before sending invitations.',
    ] },
  { title: 'A tasting with the seating plan in hand', src: DAY,
    copy: 'Bring a rough table plan to your menu discussion. The walk from the ceremony to the first plate can change how you serve lunch.',
    paragraphs: [
      'Trace the route a guest will take from their seat to the dining area. Mark where the queue might meet people coming back for a second serving. Put water within easy reach of the tables.',
      'If you plan several sittings, time a full meal at the tasting and leave a gap for resetting tables. Share the guest count for each sitting with the team, especially if your evening meal moves to the rooftop.',
    ] },
  { title: 'Photographs between ceremonies', src: FOUNTAIN,
    copy: 'A short walk through the garden can give you time together while guests settle in for the next part of the day.',
    paragraphs: [
      'Choose two nearby stops on your venue walk. Try a wide family portrait by the entrance, then a quieter portrait beside the water court. Look at the direction of the light at each spot.',
      'Give one relative a list of the family groups. Start with the largest group so guests can head to lunch as soon as their turn is over. Leave a few minutes for the two of you before the next ceremony.',
    ] },
]

function ContactDetails() {
  const { company } = useSiteData()
  const phones = new Set([company?.company_mobile_no?.trim(), company?.company_landline_no?.trim()])
  const address = company?.company_address?.trim()
  const email = company?.company_email?.trim()
  return <address className={styles.contact}>
    <p>{address || SITE_META.location}</p>
    {address && <a className={shared.link} href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address)}>Directions <ArrowUpRight /></a>}
    {[...phones].map(phone => phone && <a key={phone} href={'tel:' + phone.replace(/[^+0-9]/g, '')}>{phone}</a>)}
    {email && <a href={'mailto:' + email}>{email}</a>}
    <p>For a venue tour, include your preferred day and time in your message.</p>
  </address>
}

export function VenuePage({ path, open, about }: { path: VenuePath; open: OpenForm; about: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const { reducedMotion } = useMotionPrefs()
  const booking = path === '/booking'
  const form = booking || path === '/contact'

  function explore(event: MouseEvent<HTMLAnchorElement>) {
    const lenis = getLenis()
    const hash = event.currentTarget.hash
    const content = document.getElementById(hash.slice(1))
    if (!content || !lenis || reducedMotion || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    history.replaceState(history.state, '', hash)
    content.focus({ preventScroll: true })
    lenis.scrollTo(content.getBoundingClientRect().top + window.scrollY - headerHeight(), {
      duration: 1.05,
      easing: t => (1 - Math.cos(Math.PI * t)) / 2,
    })
  }

  useGSAP(() => {
    if (reducedMotion) return
    const page = root.current!
    const hero = page.querySelector('[data-cover]')
    if (hero) {
      // Start as the cover moves under the fixed header. Keep the title and
      // backdrop on one playhead so wheel, touch and keyboard input stay in sync.
      const timeline = gsap.timeline({
        defaults: { ease: 'none', force3D: true },
        scrollTrigger: {
          trigger: booking ? hero.parentElement : hero,
          start: () => 'top ' + headerHeight(),
          end: () => booking ? 'bottom bottom' : 'bottom ' + headerHeight(),
          scrub: 0.32,
        },
      })
      const landscapes = hero.querySelectorAll('[data-landscape]')
      if (landscapes.length) timeline.to(landscapes, { scale: 1.14, yPercent: 6 }, 0)
      timeline.to('h1', {
          transformPerspective: 1200, rotationX: booking ? -5 : -14,
          z: booking ? -40 : -95, yPercent: booking ? -12 : -30,
        }, 0)
    }

    page.querySelectorAll<HTMLElement>('[data-depth]').forEach((frame, index) => {
      const firstPhoto = path === '/about' && index === 0
      const section = frame.parentElement!
      gsap.fromTo(frame, {
        transformPerspective: 1400, rotationY: index % 2 ? -9 : 9, rotationX: 5, z: -80,
      }, {
        rotationY: 0, rotationX: 0, z: 0, ease: 'sine.inOut', force3D: true,
        scrollTrigger: {
          trigger: section,
          start: firstPhoto ? 'top top' : 'top 98%',
          end: firstPhoto ? '+=45%' : 'top 20%', scrub: 0.3,
        },
      })
      // Measure the static section, never the moving or sticky image.
      gsap.to(frame.firstElementChild, {
        scale: 1.12, ease: 'none', force3D: true,
        scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: 0.3 },
      })
    })

    // Expanded articles and the lazy form can move later triggers after mount.
    const content = page.querySelector('#explore')!
    let height = content.clientHeight
    const observer = new ResizeObserver(() => {
      if (height === content.clientHeight) return
      height = content.clientHeight
      ScrollTrigger.refresh()
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, { scope: root, dependencies: [path, booking, reducedMotion], revertOnUpdate: true })

  return <div className={styles.page} ref={root}>
    {about}
    {path === '/gallery' && <section data-cover className={styles.album}>
      <div className={shared.wrap + ' ' + styles.albumTitle}>
        <h1>Gallery</h1>
        <a className={shared.link} href="#explore" onClick={explore}>Browse photos <ArrowDown /></a>
      </div>
      <GalleryReel />
    </section>}
    {path === '/spaces' && <section data-cover className={styles.estate}>
      <div data-landscape><Picture src={HALL} alt="Inside the convention hall" eager /></div>
      <div className={shared.wrap}>
        <h1>Our <em>spaces</em></h1>
        <nav aria-label="Explore spaces">
          {spaces.map((space, index) => <a key={space.href} href={'#space-' + index} onClick={explore}>
            {space.title} <ArrowDown size={16} />
          </a>)}
        </nav>
      </div>
      <PhotoLabel src={HALL} />
    </section>}
    {path === '/blogs' && <div className={shared.wrap + ' ' + styles.masthead}>
      <h1>The <em>Journal</em></h1>
      <p>Blogs on ceremonies, dining and photography</p>
    </div>}
    {path === '/contact' && <section data-cover className={styles.visit}>
      <div className={shared.wrap}>
        <div><h1>Contact <em>us</em></h1>
          <ContactDetails />
          <a className={shared.link} href="#explore" onClick={explore}>Send a message <ArrowDown /></a>
        </div>
        <figure><div data-landscape><Picture src="/images/arrival-gate.jpg" alt="The entrance gate" eager /></div>
          <PhotoLabel src="/images/arrival-gate.jpg" />
        </figure>
      </div>
    </section>}
    <div id="explore" tabIndex={-1} className={styles.content}>
      {path === '/gallery' && <Gallery full />}
      {form && <section className={booking ? styles.booking : styles.message}>
        {booking && <div data-cover className={styles.invite}>
          <div data-landscape><Picture src="/images/celebration-wedding.jpg" alt="Wedding flowers in the hall" eager /></div>
          <h1>Booking</h1>
          <PhotoLabel src="/images/celebration-wedding.jpg" />
        </div>}
        <Suspense fallback={<p>Loading form...</p>}>
          <RequestForm inline source={path} selection={{ kind: booking ? 'booking' : 'enquire' }} />
        </Suspense>
      </section>}
      {path === '/about' && <section className={shared.wrap + ' ' + styles.row}>
        <figure data-depth><Picture src={FOUNTAIN} alt="The garden water court" /><PhotoLabel src={FOUNTAIN} /></figure>
        <div><h2>From the courtyard <em>to the roof</em></h2>
          <p>Carved doors open onto a garden walk. Beyond the water court, daylight falls through the hall’s timber arches. Upstairs, the rooftop garden gives guests a place to gather as the sun sets.</p>
          <a className={shared.link} href="/spaces">Explore our spaces <ArrowUpRight /></a>
        </div>
      </section>}
      {path === '/spaces' && spaces.map((space, index) => <section key={space.href} id={'space-' + index} tabIndex={-1} className={shared.wrap + ' ' + styles.row}>
        <figure data-depth><Picture src={space.src} alt={space.title} /><PhotoLabel src={space.src} /></figure>
        <div><h2>{space.title}</h2><p>{space.copy}</p>
          <a className={shared.link} href={space.href}>Explore {space.title} <ArrowUpRight /></a>
        </div>
      </section>)}
      {path === '/blogs' && <div className={shared.wrap + ' ' + styles.journal}>{posts.map(post => <article key={post.title} className={styles.story}>
        <figure data-depth><Picture src={post.src} alt="" /><PhotoLabel src={post.src} /></figure>
        <div><h2>{post.title}</h2><p>{post.copy}</p>
          <details><summary className={shared.link}>Read article</summary>
            {post.paragraphs.map(text => <p key={text}>{text}</p>)}
          </details>
        </div>
      </article>)}</div>}
    </div>
    {!form && <div className={styles.end}>
      <a className={shared.btn} href="/booking">Book the venue <ArrowUpRight /></a>
      <button className={shared.link} onClick={() => open({ kind: 'enquire', message: SITE_META.announcementPrefill })}>Request a visit <ArrowUpRight /></button>
    </div>}
  </div>
}
