import { chromium } from 'playwright-core'
import { preview } from 'vite'
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const baseURL = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ baseURL, viewport: { width: 900, height: 844 } })
  await page.route('**/aarambika-concept.glb', route => route.abort())
  await page.goto('/')
  await page.waitForSelector('[data-loading=false]')
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.evaluate(() => document.fonts.ready)
  await page.waitForSelector('[data-website-intro] [role="alert"]', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(150)
  const storyAt = async fraction => {
    await page.evaluate(q => {
      const section = document.querySelector('#entrances')
      const top = section.getBoundingClientRect().top + scrollY
      window.scrollTo(0, top - innerHeight + section.offsetHeight * q)
    }, fraction)
    await page.waitForTimeout(200)
  }
  await storyAt(0.3); await storyAt(0.8); await storyAt(0.3)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(200)
  console.log('after story', await page.evaluate(() => {
    const s = document.querySelector('#celebrations'); const row = s.querySelector('[data-occasion-row]')
    return { track: s.hasAttribute('data-track'), sw: row.scrollWidth, cw: row.clientWidth, travel: s.style.getPropertyValue('--travel'), h: s.offsetHeight, arts: row.querySelectorAll('article').length, docH: document.documentElement.scrollHeight }
  }))
  await page.evaluate(() => document.querySelector('#celebrations').scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(500)
  console.log('after prewarm', await page.evaluate(() => {
    const s = document.querySelector('#celebrations'); const row = s.querySelector('[data-occasion-row]'); const panel = s.querySelector('[data-occasion-panel]')
    return { track: s.hasAttribute('data-track'), sw: row.scrollWidth, cw: row.clientWidth, travel: s.style.getPropertyValue('--travel'), h: s.offsetHeight, scrollY: Math.round(scrollY), panelTop: Math.round(panel.getBoundingClientRect().top), header: document.querySelector('header').offsetHeight }
  }))
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(150)
  for (const progress of [0, 0.35, 1, 0.5]) {
    const pre = await page.evaluate(fraction => {
      const section = document.querySelector('#celebrations')
      const row = section.querySelector('[data-occasion-row]')
      const distance = (row.scrollWidth - row.clientWidth) * fraction
      const top = section.getBoundingClientRect().top + scrollY
      window.scrollTo(0, top - document.querySelector('header').offsetHeight + distance)
      return { fraction, top: Math.round(top), distance: Math.round(distance), targetY: Math.round(top - 76 + distance), sw: row.scrollWidth, cw: row.clientWidth, h: section.offsetHeight }
    }, progress)
    await page.waitForTimeout(400)
    const post = await page.evaluate(fraction => {
      const panel = document.querySelector('[data-occasion-panel]')
      const row = panel.querySelector('[data-occasion-row]')
      const section = document.querySelector('#celebrations')
      return { scrollY: Math.round(scrollY), top: Math.round(panel.getBoundingClientRect().top), scrollLeft: Math.round(row.scrollLeft), target: Math.round((row.scrollWidth - row.clientWidth) * fraction), sw: row.scrollWidth, h: section.offsetHeight, travel: section.style.getPropertyValue('--travel') }
    }, progress)
    console.log(progress, JSON.stringify(pre), JSON.stringify(post))
  }
} finally { await browser.close(); await server.close() }
