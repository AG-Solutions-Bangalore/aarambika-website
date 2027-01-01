import clsx from 'clsx'
import sharedStyles from './Shared.module.css'
import styles from './Views.module.css'
import { ViewTransition, startTransition, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Expand, X } from 'lucide-react'
import { DAY, FACADE, GALLERY_CATEGORIES, GALLERY_ITEMS, GATE, NIGHT, FOUNTAIN, type GalleryItem } from '../../../constant/site'
import { getLenis } from '../../../hooks/useSmoothScroll'
import { gsap, ScrollTrigger, useGSAP } from '../../../lib/gsap'
import { useMotionPrefs } from '../../../hooks/useMotionPrefs'

// Keep the supplied files intact. Frame the artwork inside each reference sheet.
const frames: Record<string, [number, number, number, number, number, number]> = {
  [FACADE]: [28, 28, 1544, 1000, 1600, 1328],
  [DAY]: [1, 290, 689, 474, 712, 1600],
  [NIGHT]: [1, 791, 689, 474, 712, 1600],
  [FOUNTAIN]: [45, 156, 680, 962, 774, 1280],
  '/images/ref-path.jpeg': [2, 162, 587, 650, 591, 1280],
  '/images/ref-well.jpeg': [4, 247, 745, 1000, 755, 1280],
  '/images/ref-sculpture.jpeg': [3, 175, 855, 928, 862, 1280],
}

export function Picture({ src, alt, eager = false, contain = false }: {src: string; alt: string; eager?: boolean; contain?: boolean}) {
  // Nested SVG images don't inherit native img lazy loading.
  const loadImage = useCallback((image: SVGImageElement | null) => {
    if (!image) return
    const load = () => image.setAttribute('href', src.split('#')[0])
    if (eager || !window.IntersectionObserver) return load()
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      load()
    }, { rootMargin: '600px 0px' })
    observer.observe(image.ownerSVGElement!)
    return () => observer.disconnect()
  }, [src, eager])
  const frame = frames[src]
  if (!frame && src !== GATE) return <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" fetchPriority={eager ? 'high' : 'low'} />
  const [x,y,w,h,width,height] = frame || [0,0,1280,856,856,1280]
  return <svg data-picture style={contain ? { aspectRatio: w + ' / ' + h, width: 'auto', maxWidth: '100%', marginInline: 'auto' } : undefined} className={sharedStyles.picture} viewBox={[x,y,w,h].join(' ')} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={!alt} preserveAspectRatio={contain ? 'xMidYMid meet' : 'xMidYMid slice'}>
    <image ref={loadImage} width={width} height={height} transform={src === GATE ? 'translate(0 856) rotate(-90)' : undefined}/>
  </svg>
}

export function Dialog({ className, label, close, children }: {className: string; label: string; close: () => void; children: ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const previous = document.activeElement as HTMLElement | null
    const y = window.scrollY
    document.documentElement.classList.add('is-modal-open')
    getLenis()?.stop()
    dialog.showModal()
    return () => {
      dialog.close()
      document.documentElement.classList.remove('is-modal-open')
      const lenis = getLenis()
      lenis?.start()
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true })
      else window.scrollTo(0, y)
      previous?.focus({ preventScroll: true })
    }
  }, [])
  return <dialog data-dialog className={className} ref={ref} aria-label={label} data-lenis-prevent onCancel={e => { e.preventDefault(); close() }}>
    {children}
  </dialog>
}

export function PhotoLabel({ src }: {src: string}) {
  const label = /^https?:|\/assets\/images\//i.test(src)
    ? 'Aarambika venue'
    : src.includes('provided-') || /ref-(well|path|sculpture|fountain)/.test(src)
      ? 'Design reference' : src.includes('ref-') ? 'Architectural render' : 'Concept render'
  return <span data-photo-label className={sharedStyles.photoLabel}>{label}</span>
}

export function Gallery({ full = false }: { full?: boolean }) {
  const [filter, setFilter] = useState(() => {
    const query = new URLSearchParams(location.search).get('category')
    return (full && GALLERY_CATEGORIES.find(name => name.toLowerCase() === query?.toLowerCase())) || 'All'
  })
  const photos = useRef<HTMLDivElement>(null)
  const { reducedMotion } = useMotionPrefs()
  // Keep the full grid tied to scroll in both directions. The home preview
  // plays a single stagger alongside the rest of the home reveals.
  useGSAP(() => {
    if (reducedMotion || !photos.current) return
    const tiles = Array.from(photos.current.children) as HTMLElement[]
    if (full) {
      tiles.forEach(tile => {
        gsap.fromTo(tile, {
          y: 32, rotationX: 12, scale: 0.95, transformPerspective: 1100, transformOrigin: '50% 100%',
        }, {
          y: 0, rotationX: 0, scale: 1, ease: 'sine.out',
          scrollTrigger: { trigger: tile, start: 'top bottom', end: 'top 65%', scrub: 0.25 },
        })
      })
      return
    }
    ScrollTrigger.batch(tiles, {
      start: 'top 92%',
      onEnter: batch => gsap.fromTo(batch,
        { y: 46, rotationX: 14, scale: 0.93, opacity: 0, transformPerspective: 1100, transformOrigin: '50% 100%' },
        { y: 0, rotationX: 0, scale: 1, opacity: 1, duration: 0.85, ease: 'power3.out', stagger: 0.075, overwrite: true, clearProps: 'transform,opacity,perspective,transformOrigin' }),
    })
  }, { scope: photos, dependencies: [full, filter, reducedMotion], revertOnUpdate: true })
  const [current, setCurrent] = useState<number | null>(null)
  const items = GALLERY_ITEMS.filter(item => filter === 'All' || item.category === filter)
  const go = (step: number) => setCurrent(index => ((index ?? 0) + step + items.length) % items.length)
  const choose = (category: typeof filter) => {
    // The transition lets React pair each tile by name so surviving photos
    // glide to their new slot while the rest fade out and in.
    startTransition(() => setFilter(category))
    if (full) history.replaceState(history.state, '', '/gallery?category=' + category.toLowerCase())
  }
  const touch = useRef(0)
  function tile(item: GalleryItem, index: number) {
    return <ViewTransition key={item.id} name={'tile-' + item.id} share="gallery-tile" update="gallery-tile" enter="gallery-tile" exit="gallery-tile">
      <button data-tile className={styles.tile} onClick={() => setCurrent(index)} aria-label={'Open ' + item.title}>
        <span className={styles.tileMedia} data-tile-media>
          <Picture src={item.src} alt={item.alt}/><PhotoLabel src={item.src}/>
        </span>
        <span className={styles.tileName}>{item.title}<Expand size={18}/></span>
      </button>
    </ViewTransition>
  }
  const visible = full ? items : items.slice(0,6)
  return <section data-wrap className={clsx(sharedStyles.wrap, sharedStyles.section)} id="gallery">
    <div className={sharedStyles.rowTitle}><h2>Take a <em>closer look.</em></h2>
      {!full && <a data-link className={sharedStyles.link} href={'/gallery?category=' + filter.toLowerCase()}>View gallery <ArrowUpRight/></a>}
    </div>
    <div data-sequence className={styles.filters} role="group" aria-label="Gallery categories">
      {GALLERY_CATEGORIES.map(name => <button key={name} aria-pressed={name === filter} onClick={() => choose(name)}>{name}</button>)}
    </div>
    <div ref={photos} className={styles.photos}>{visible.map(tile)}</div>
    {current !== null && <Dialog className={styles.lightbox} close={() => setCurrent(null)} label="Gallery image viewer">
      <div className={styles.viewer} onKeyDown={e => {
        if (e.key === 'ArrowRight') go(1)
        if (e.key === 'ArrowLeft') go(-1)
      }} onTouchStart={e => { touch.current = e.touches[0].clientX }} onTouchEnd={e => {
        const delta = e.changedTouches[0].clientX - touch.current
        if (Math.abs(delta) > 55) go(delta > 0 ? -1 : 1)
      }}>
        <button className={clsx(sharedStyles.close, sharedStyles.circle)} onClick={() => setCurrent(null)} aria-label="Close gallery"><X/></button>
        <div key={current} className={styles.enlarged}><Picture eager src={items[current].src} alt={items[current].alt}/></div>
        <div className={styles.caption} aria-live="polite">
          <div><PhotoLabel src={items[current].src}/><h3>{items[current].title}</h3><p>{items[current].caption}</p></div>
          <div data-actions className={sharedStyles.actions}><button className={sharedStyles.circle} onClick={() => go(-1)} aria-label="Previous photo"><ArrowLeft/></button>
            {current + 1} of {items.length}<button className={sharedStyles.circle} onClick={() => go(1)} aria-label="Next photo"><ArrowRight/></button></div>
        </div>
      </div>
    </Dialog>}
  </section>
}
