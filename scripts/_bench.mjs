// Temporary benchmark: measures main-thread frame times while wheel-scrolling the built site.
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const still = process.argv.includes('--still')
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const baseURL = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await browser.newPage({ baseURL, viewport: { width, height } })
    if (still) await page.route('**/aarambika-concept.glb', r => r.abort())
    await page.goto('/')
    await page.waitForSelector('[data-loading=false]', { timeout: 90000 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1500)
    const marks = await page.evaluate(() => {
      window.__f = []; window.__long = []
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push([Math.round(e.duration), Math.round(scrollY)]) }).observe({ entryTypes: ['longtask'] })
      let last = performance.now()
      const loop = (now) => {
        const dt = now - last
        window.__f.push([Math.round(scrollY), dt])
        last = now
        window.__raf = requestAnimationFrame(loop)
      }
      window.__raf = requestAnimationFrame(loop)
      const at = sel => { const el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().top + scrollY) : -1 }
      return { hero: at('[data-hero]'), entrances: at('#entrances'), venue: at('#venue'), spaces: at('#spaces'), details: at('#details'), celebrations: at('#celebrations'), dining: at('#dining'), amenities: at('#amenities'), gallery: at('#gallery'), location: at('#location'), invitation: at('#invitation'), footer: at('footer'), total: document.documentElement.scrollHeight - innerHeight }
    })
    await page.mouse.move(width / 2, height / 2)
    let scrolled = 0
    const step = Math.round(height * 0.45)
    while (scrolled < marks.total) {
      await page.mouse.wheel(0, step)
      scrolled += step
      await page.waitForTimeout(40)
    }
    await page.waitForTimeout(900)
    const result = await page.evaluate(() => {
      cancelAnimationFrame(window.__raf)
      const f = window.__f.slice(5)
      const d = f.map(x => x[1]).sort((a, b) => a - b)
      const q = p => d[Math.min(d.length - 1, Math.floor(d.length * p))]
      const slow = f.filter(x => x[1] > 28).map(x => x[0] + ':' + Math.round(x[1]))
      return { frames: f.length, avg: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(2), p50: +q(.5).toFixed(1), p90: +q(.9).toFixed(1), p99: +q(.99).toFixed(1), max: +d[d.length - 1].toFixed(1), over33: d.filter(v => v > 33).length, slow: slow.join(' '), long: JSON.stringify(window.__long), endY: Math.round(scrollY) }
    })
    console.log(width + 'x' + height, JSON.stringify(marks))
    console.log(width + 'x' + height, JSON.stringify(result))
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
