import { chromium } from 'playwright-core'

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:5173'
const outDir = 'C:/Users/ADITYA/AppData/Local/Temp/opencode/aarambika-shots'
import { mkdirSync } from 'node:fs'
mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const results = []
const errors = []

function log(name, value) {
  results.push({ name, value })
  console.log(name, JSON.stringify(value))
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push('console: ' + msg.text()) })

  await page.goto(baseURL + '/', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-hero-transition]', { timeout: 10000 })
  log('intro-present-at-start', await page.locator('[data-website-intro]').count())
  // Wait for intro overlay to finish and hero transition to arm.
  await page.waitForFunction(() => !document.querySelector('[data-website-intro]'), null, { timeout: 30000 })
  await page.waitForFunction(() => document.querySelector('[data-hero-transition]')?.querySelector('circle')?.getAttribute('r') !== null, null, { timeout: 5000 })
  await page.waitForTimeout(400)
  log('intro-finished', true)
  log('canvases', await page.locator('canvas').count())

  // Mark the canvas so we can prove the WebGL renderer is never recreated.
  await page.evaluate(() => { document.querySelector('canvas').dataset.keepMarker = 'same-canvas' })

  const geo = await page.evaluate(() => {
    const hero = document.querySelector('[data-hero]')
    const stage = document.querySelector('[data-hero-stage]')
    const section = document.querySelector('#entrances')
    const disk = document.querySelector('[data-hero-transition] circle')
    const sectionBg = getComputedStyle(section).backgroundColor
    const diskFill = getComputedStyle(disk).fill
    return {
      heroHeight: hero.offsetHeight,
      vh: innerHeight,
      heroTravel: hero.offsetHeight - innerHeight,
      sectionTop: section.getBoundingClientRect().top + scrollY,
      sectionHeight: section.offsetHeight,
      sectionBg,
      diskFill,
      circleR: Number(disk.getAttribute('r')),
      circleCx: Number(disk.getAttribute('cx')),
      circleCy: Number(disk.getAttribute('cy')),
      stageTop: stage.getBoundingClientRect().top,
    }
  })
  log('geometry', geo)
  await page.screenshot({ path: outDir + '/01-hero-initial.png' })

  const heroStates = [0, 0.12, 0.25, 0.5, 0.75, 1]
  for (const p of heroStates) {
    await page.evaluate(y => window.scrollTo(0, y), geo.heroTravel * p)
    await page.waitForTimeout(180)
    const s = await page.evaluate(() => {
      const stage = document.querySelector('[data-hero-stage]')
      const hero = document.querySelector('[data-hero]')
      const disk = document.querySelector('[data-hero-transition] circle')
      const r = Number(disk.getAttribute('r'))
      const cx = Number(disk.getAttribute('cx'))
      const cy = Number(disk.getAttribute('cy'))
      const w = innerWidth, h = innerHeight
      const corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy))
      const text = document.querySelector('[data-hero-transition] text')
      const arc = document.querySelector('[data-hero-transition] defs path')
      const cue = document.querySelector('[data-hero-transition] span[class*="cueInner"]')
      return {
        scrollY: Math.round(scrollY),
        stageTop: Math.round(stage.getBoundingClientRect().top),
        heroBottom: Math.round(hero.getBoundingClientRect().bottom),
        r: +r.toFixed(1),
        coverageRatio: +(r / Math.max(...corners)).toFixed(3),
        allCornersCovered: r >= Math.max(...corners),
        textOpacity: +Number(text.style.opacity || 1).toFixed(2),
        arcLength: (arc.getAttribute('d') || '').length,
        cueOpacity: +Number(cue.style.opacity || 1).toFixed(2),
      }
    })
    log('hero@' + p, s)
    if ([0.25, 0.5, 0.75, 1].includes(p)) {
      await page.screenshot({ path: `${outDir}/02-hero-${Math.round(p * 100)}.png` })
    }
  }

  // ---- Property highlights story states ----
  const story = []
  const qs = [0.15, 0.30, 0.40, 0.50, 0.57, 0.68, 0.80, 0.95, 1.0]
  for (const q of qs) {
    await page.evaluate(({ top, vh, height, q }) => window.scrollTo(0, top - vh + height * q), {
      top: geo.sectionTop, vh: geo.vh, height: geo.sectionHeight, q,
    })
    await page.waitForTimeout(180)
    const s = await page.evaluate(() => {
      const section = document.querySelector('#entrances')
      const panel = section.querySelector('[data-highlights-panel]')
      const headingViewport = section.querySelector('[data-highlights-content] > div')
      const imageViewport = section.querySelector('figure')
      const lines = i => [...section.querySelectorAll(`[data-heading-layer="${i}"] [data-line]`)].map(el => {
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform)
        const mask = el.parentElement.getBoundingClientRect()
        const inner = el.getBoundingClientRect()
        return { y: Math.round(m.m42), top: Math.round(inner.top - mask.top), h: Math.round(inner.height) }
      })
      const clip = i => getComputedStyle(section.querySelector(`[data-image-layer="${i}"]`)).clipPath
      const desc = i => [...section.querySelectorAll(`[data-desc-layer="${i}"] [data-desc-line]`)].map(el => Math.round(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42))
      const meta = i => [...section.querySelectorAll(`[data-meta-layer="${i}"] [data-meta-line]`)].map(el => Math.round(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42))
      const progress = section.querySelector('[data-progress-fill]')
      const pm = new DOMMatrixReadOnly(getComputedStyle(progress).transform)
      return {
        scrollY: Math.round(scrollY),
        panelTop: Math.round(panel.getBoundingClientRect().top),
        panelHeight: Math.round(panel.getBoundingClientRect().height),
        active: section.getAttribute('data-active'),
        headingViewportH: Math.round(headingViewport.getBoundingClientRect().height),
        headingViewportTop: Math.round(headingViewport.getBoundingClientRect().top),
        imageRect: (() => { const r = imageViewport.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] })(),
        heading0: lines(0), heading1: lines(1),
        clip0: clip(0), clip1: clip(1),
        desc0: desc(0), desc1: desc(1),
        meta0: meta(0), meta1: meta(1),
        progressScaleY: +pm.d.toFixed(3),
        progressScaleX: +pm.a.toFixed(3),
        ariaHidden: [0, 1].map(i => section.querySelector(`[data-heading-layer="${i}"]`).getAttribute('aria-hidden')),
        contentBottom: Math.round(section.querySelector('[data-highlights-content]').getBoundingClientRect().bottom),
        panelBottom: Math.round(panel.getBoundingClientRect().bottom),
        actionsBottom: Math.round(section.querySelector('a[href="#spaces"]').getBoundingClientRect().bottom),
      }
    })
    log('story@' + q, s)
    story.push({ q, s })
    if ([0.30, 0.50, 0.57, 0.80].includes(q)) {
      await page.screenshot({ path: `${outDir}/03-story-${Math.round(q * 100)}.png` })
    }
  }

  // Reverse scrolling check
  for (const q of [0.80, 0.57, 0.30]) {
    await page.evaluate(({ top, vh, height, q }) => window.scrollTo(0, top - vh + height * q), {
      top: geo.sectionTop, vh: geo.vh, height: geo.sectionHeight, q,
    })
    await page.waitForTimeout(180)
    const s = await page.evaluate(() => {
      const section = document.querySelector('#entrances')
      const y = i => [...section.querySelectorAll(`[data-heading-layer="${i}"] [data-line]`)].map(el => Math.round(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42))
      const clip = i => getComputedStyle(section.querySelector(`[data-image-layer="${i}"]`)).clipPath
      return { active: section.getAttribute('data-active'), h0: y(0), h1: y(1), clip0: clip(0), clip1: clip(1) }
    })
    log('reverse@' + q, s)
  }

  // Normal scrolling into following section
  await page.evaluate(({ top, height, vh }) => window.scrollTo(0, top + height - vh + 120), { top: geo.sectionTop, height: geo.sectionHeight, vh: geo.vh })
  await page.waitForTimeout(250)
  const after = await page.evaluate(() => {
    const facts = document.querySelector('#venue')
    const section = document.querySelector('#entrances')
    const canvas = document.querySelector('canvas')
    return {
      scrollY: Math.round(scrollY),
      factsTop: Math.round(facts.getBoundingClientRect().top),
      factsVisible: facts.getBoundingClientRect().top < innerHeight,
      sectionBottom: Math.round(section.getBoundingClientRect().bottom),
      canvasMarker: canvas?.dataset.keepMarker,
      canvasCount: document.querySelectorAll('canvas').length,
    }
  })
  log('after-story', after)
  await page.screenshot({ path: outDir + '/04-after-story.png' })

  // ---- Mobile ----
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  mobile.on('pageerror', e => errors.push('mobile pageerror: ' + e.message))
  mobile.on('console', msg => { if (msg.type() === 'error') errors.push('mobile console: ' + msg.text()) })
  await mobile.goto(baseURL + '/', { waitUntil: 'domcontentloaded' })
  await mobile.waitForFunction(() => !document.querySelector('[data-website-intro]'), null, { timeout: 30000 })
  await mobile.waitForTimeout(400)
  const mgeo = await mobile.evaluate(() => {
    const hero = document.querySelector('[data-hero]')
    const section = document.querySelector('#entrances')
    return {
      vw: innerWidth, vh: innerHeight,
      docWidth: document.documentElement.scrollWidth,
      heroHeight: hero.offsetHeight,
      heroTravel: hero.offsetHeight - innerHeight,
      sectionTop: section.getBoundingClientRect().top + scrollY,
      sectionHeight: section.offsetHeight,
    }
  })
  log('mobile-geo', mgeo)
  await mobile.screenshot({ path: outDir + '/05-mobile-hero.png' })
  await mobile.evaluate(y => window.scrollTo(0, y), mgeo.heroTravel * 0.5)
  await mobile.waitForTimeout(200)
  const mh = await mobile.evaluate(() => {
    const disk = document.querySelector('[data-hero-transition] circle')
    const r = Number(disk.getAttribute('r')), cx = Number(disk.getAttribute('cx')), cy = Number(disk.getAttribute('cy'))
    const w = innerWidth, h = innerHeight
    const corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy))
    const text = document.querySelector('[data-hero-transition] text')
    return { r: +r.toFixed(1), coverageRatio: +(r / Math.max(...corners)).toFixed(3), textOpacity: +Number(text.style.opacity || 1).toFixed(2) }
  })
  log('mobile-hero@0.5', mh)
  await mobile.screenshot({ path: outDir + '/06-mobile-hero-50.png' })
  await mobile.evaluate(y => window.scrollTo(0, y), mgeo.heroTravel)
  await mobile.waitForTimeout(200)
  const mh1 = await mobile.evaluate(() => {
    const disk = document.querySelector('[data-hero-transition] circle')
    const r = Number(disk.getAttribute('r')), cx = Number(disk.getAttribute('cx')), cy = Number(disk.getAttribute('cy'))
    const w = innerWidth, h = innerHeight
    const corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy))
    return { r: +r.toFixed(1), allCovered: r >= Math.max(...corners) }
  })
  log('mobile-hero@1', mh1)
  for (const q of [0.30, 0.80]) {
    await mobile.evaluate(({ top, vh, height, q }) => window.scrollTo(0, top - vh + height * q), { top: mgeo.sectionTop, vh: mgeo.vh, height: mgeo.sectionHeight, q })
    await mobile.waitForTimeout(220)
    const ms = await mobile.evaluate(() => {
      const section = document.querySelector('#entrances')
      const panel = section.querySelector('[data-highlights-panel]')
      const content = section.querySelector('[data-highlights-content]')
      const actions = section.querySelector('a[href="#spaces"]')
      const heading = section.querySelector('[data-heading-layer="0"] h2')
      const img = section.querySelector('figure')
      return {
        scrollY: Math.round(scrollY),
        active: section.getAttribute('data-active'),
        docWidth: document.documentElement.scrollWidth,
        vw: innerWidth,
        panelTop: Math.round(panel.getBoundingClientRect().top),
        contentBottom: Math.round(content.getBoundingClientRect().bottom),
        panelBottom: Math.round(panel.getBoundingClientRect().bottom),
        actionsBottom: Math.round(actions.getBoundingClientRect().bottom),
        headingRect: (() => { const r = heading.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] })(),
        imageRect: (() => { const r = img.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] })(),
      }
    })
    log('mobile-story@' + q, ms)
    await mobile.screenshot({ path: `${outDir}/07-mobile-story-${Math.round(q * 100)}.png` })
  }

  // ---- Reduced motion ----
  const reduced = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  reduced.on('pageerror', e => errors.push('reduced pageerror: ' + e.message))
  await reduced.goto(baseURL + '/', { waitUntil: 'domcontentloaded' })
  await reduced.waitForTimeout(1500)
  const rinfo = await reduced.evaluate(() => {
    const section = document.querySelector('#entrances')
    return {
      introPresent: !!document.querySelector('[data-website-intro]'),
      staticMode: section.hasAttribute('data-highlights-static'),
      sectionHeight: section.offsetHeight,
      h2Count: section.querySelectorAll('h2').length,
      pCount: section.querySelectorAll('p').length,
      imgs: section.querySelectorAll('svg[data-picture], img').length,
      transitionDisplay: getComputedStyle(document.querySelector('[data-hero-transition]')).display,
      overflow: document.documentElement.scrollWidth > innerWidth,
    }
  })
  log('reduced-motion', rinfo)
  await reduced.evaluate(() => document.querySelector('#entrances').scrollIntoView())
  await reduced.waitForTimeout(200)
  await reduced.screenshot({ path: outDir + '/08-reduced.png' })

  log('errors', errors)
} finally {
  await browser.close()
}
