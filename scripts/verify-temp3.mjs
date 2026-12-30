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
  await page.evaluate(() => document.fonts.ready)
  await page.waitForSelector('[data-website-intro] [role="alert"]', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(200)
  const info = async label => console.log(label, JSON.stringify(await page.evaluate(() => {
    const section = document.querySelector('#celebrations')
    const row = section.querySelector('[data-occasion-row]')
    const arts = [...row.querySelectorAll('article')]
    return {
      rowScrollWidth: row.scrollWidth, rowClientWidth: row.clientWidth,
      rowRect: [Math.round(row.getBoundingClientRect().left), Math.round(row.getBoundingClientRect().width)],
      arts: arts.map(a => ({ w: Math.round(a.getBoundingClientRect().width), left: Math.round(a.offsetLeft), t: getComputedStyle(a).transform })),
      track: section.hasAttribute('data-track'),
      travel: section.style.getPropertyValue('--travel'),
      docH: document.documentElement.scrollHeight,
      scrollY: Math.round(scrollY),
    }
  })))
  await info('initial')
  await page.evaluate(() => document.querySelector('#celebrations').scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(500)
  await info('after scroll')
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(200)
  await info('back top')
  await page.evaluate(() => document.querySelector('#celebrations').scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(500)
  await info('after scroll 2')
} finally { await browser.close(); await server.close() }
