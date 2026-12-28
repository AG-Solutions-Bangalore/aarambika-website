// Temporary screenshots for visual QA.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const baseURL = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const out = process.argv[2] || 'artifacts/qa'
try {
  const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  await page.route('**/aarambika-concept.glb', r => r.abort())
  await page.goto('/')
  await page.waitForSelector('[data-loading=false]', { timeout: 90000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(600)
  await page.screenshot({ path: out + '/desktop-full.png', fullPage: true })
  const sections = [['entrances', '#entrances'], ['spaces', '#spaces'], ['details', '#details'], ['celebrations', '#celebrations'], ['dining', '#dining'], ['amenities', '#amenities'], ['gallery', '#gallery'], ['location', '#location'], ['invitation', '#invitation']]
  for (const [name, sel] of sections) {
    const el = page.locator(sel)
    await el.scrollIntoViewIfNeeded()
    await page.waitForTimeout(350)
    await page.screenshot({ path: out + '/desktop-' + name + '.png' })
  }
  await page.close()
  const m = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  await m.route('**/aarambika-concept.glb', r => r.abort())
  await m.goto('/')
  await m.waitForSelector('[data-loading=false]', { timeout: 90000 })
  await m.evaluate(() => document.fonts.ready)
  await m.waitForTimeout(600)
  await m.screenshot({ path: out + '/mobile-full.png', fullPage: true })
  await m.close()
} finally {
  await browser.close()
  await server.close()
}
