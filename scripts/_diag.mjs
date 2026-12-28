import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const baseURL = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 } })
await page.route('**/aarambika-concept.glb', r => r.abort())
await page.goto('/')
await page.waitForSelector('[data-loading=false]', { timeout: 90000 })
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(2500)

const info = await page.evaluate(() => {
  const rooms = document.querySelector('#spaces')
  const panel = rooms.firstElementChild
  const top = rooms.getBoundingClientRect().top + scrollY
  return { top, travel: rooms.offsetHeight - panel.getBoundingClientRect().height, header: document.querySelector('header').offsetHeight }
})
console.log('rooms', JSON.stringify(info))

async function probe(label, y, step) {
  await page.evaluate(([y]) => window.scrollTo(0, y), [y])
  await page.waitForTimeout(1000)
  const out = await page.evaluate(async ([label, step]) => {
    const longs = []
    const po = new PerformanceObserver(l => { for (const e of l.getEntries()) longs.push([Math.round(e.startTime), Math.round(e.duration), e.name]) })
    po.observe({ entryTypes: ['longtask'] })
    const events = []
    const t0 = performance.now()
    const mo = new MutationObserver(ms => { for (const m of ms) events.push(Math.round(performance.now() - t0) + ' ' + m.attributeName + '=' + m.target.getAttribute(m.attributeName)) })
    mo.observe(document.querySelector('[data-room-visual]'), { attributes: true })
    await new Promise(r => requestAnimationFrame(() => { window.scrollBy(0, step); r() }))
    await new Promise(r => setTimeout(r, 900))
    po.disconnect(); mo.disconnect()
    return { longs: longs.map(l => (l[0] - Math.round(t0)) + '+' + l[1]), events }
  }, [label, step])
  console.log(label, JSON.stringify(out))
}

// approach the roof switch
const switchY = Math.round(info.top + info.travel * 0.5 - info.header)
await probe('spaces-before', switchY - 150, 60)
await probe('spaces-cross1', switchY - 90, 200)
await probe('spaces-cross2', switchY - 90, 200)
// footer
const foot = await page.evaluate(() => Math.round(document.querySelector('footer').getBoundingClientRect().top + scrollY))
await page.evaluate(() => window.scrollTo(0, 0))
await page.waitForTimeout(500)
console.log('footer top', foot)
await probe('footer-near', foot - 1000, 60)
await probe('footer-near2', foot - 1000, 60)
await probe('footer-enter', foot - 500, 100)
await browser.close(); await server.close()
