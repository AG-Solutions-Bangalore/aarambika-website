// Run after pnpm build, with Chrome installed or CHROME_PATH set.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const baseURL = server.resolvedUrls.local[0]

async function checkAmenities(page, width) {
  const section = page.locator('#amenities')
  const map = section.locator('#facility-map')
  const clouds = map.locator('[data-clouds]')
  const scroll = async fraction => {
    await section.evaluate((track, progress) => {
      const panel = track.querySelector('[data-facility-panel]')
      scrollTo(0, scrollY + track.getBoundingClientRect().top + (track.offsetHeight - panel.offsetHeight) * progress)
    }, fraction)
    await page.waitForTimeout(180)
  }
  const cloudState = () => clouds.evaluate(layer => {
    const dx = name => {
      const bank = layer.querySelector('[data-cloud="' + name + '"]')
      return new DOMMatrix(getComputedStyle(bank).transform).m41
    }
    return { opacity: Number(getComputedStyle(layer).opacity), back: dx('back'), front: dx('front-left') }
  })
  const checkPin = async id => {
    await page.waitForFunction(id => {
      const pin = document.querySelector('#amenities [aria-pressed="true"]')
      if (pin?.dataset.pin !== id) return false
      const rect = pin.getBoundingClientRect()
      const top = document.querySelector('[data-facility-panel]').getBoundingClientRect().top
      return Math.abs(top) < 1 && rect.left >= 0 && rect.right <= innerWidth
        && rect.top > document.querySelector('header').offsetHeight && rect.bottom < innerHeight
        && pin.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    }, id, { timeout: 3500 })
  }
  const snapshot = async name => {
    if (process.env.MOTION_SNAPSHOTS) {
      await page.waitForTimeout(800)
      await page.screenshot({ path: `artifacts/amenities-${width}-${name}.png` })
    }
  }
  assert.equal(await section.locator('[data-route], [data-percent], #facility-progress').count(), 0)
  assert.equal(await map.locator('[data-pin]').count(), 4)
  if (await page.locator('[data-journey]').count()) {
    await scroll(-0.2)
    await snapshot('transition')
  }
  await scroll(0)
  await snapshot('entry')
  await clouds.evaluate(async layer => {
    const bank = layer.querySelector('[data-cloud="back"]')
    const texture = new Image()
    texture.src = getComputedStyle(bank, '::before').backgroundImage.slice(5, -2)
    await texture.decode()
  })
  assert.equal((await cloudState()).opacity, 1)
  assert.equal(await map.evaluate(el => el.inert), true)
  await scroll(0.2)
  const half = await cloudState()
  assert.ok(half.opacity > 0 && half.opacity < 1, 'Clouds fade gradually')
  assert.ok(half.back > 0 && -half.front > half.back * 2, 'Foreground moves out faster')
  const bounds = await map.boundingBox()
  assert.ok(Math.abs(bounds.y) < 1 && bounds.height === page.viewportSize().height, 'Aerial view stays full screen')
  await snapshot('reveal')
  await scroll(0.475)
  assert.equal((await cloudState()).opacity, 0)
  assert.equal(await map.evaluate(el => el.inert), false)
  await checkPin('parking')
  await snapshot('parking')
  await map.getByRole('button', { name: 'Next facility' }).click({ timeout: 3000 })
  await checkPin('green-rooms')
  if (width >= 1200) {
    await map.getByRole('button', { name: 'Show Parking' }).click({ timeout: 3000 })
    await checkPin('parking')
  }
  await scroll(0.93)
  await checkPin('pergola')
  await scroll(0.775)
  await checkPin('restrooms')
  await snapshot('restrooms')
  const overlap = await map.evaluate(figure => {
    const title = document.createRange()
    title.selectNodeContents(figure.querySelector('h3'))
    return [...figure.querySelectorAll('[data-pin]')].some(pin => {
      const rect = pin.getBoundingClientRect()
      return [...title.getClientRects()].some(line => rect.left < line.right && rect.right > line.left
        && rect.top < line.bottom && rect.bottom > line.top)
    })
  })
  assert.equal(overlap, false, 'Facility names should clear every visible pin')
  await scroll(0.2)
  const reversed = await cloudState()
  assert.ok(Math.abs(reversed.opacity - half.opacity) < 0.01 && Math.abs(reversed.front - half.front) < 1,
    'Reverse scroll restores cloud density and position')
  await scroll(0)
  assert.equal((await cloudState()).opacity, 1)
  await scroll(0.475)
  await checkPin('parking')
}

let browser
try {
  browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' })
  for (const width of [390, 900, 1366]) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 844 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    // Use the existing still fallback so this test also runs without a GPU.
    await page.route('**/aarambika-concept.glb', route => route.abort())
    // A section URL skips the loading gate so its error dialog cannot lock sticky scrolling.
    await page.goto('/#entrances')
    await page.waitForSelector('[data-loading=false]')
    await page.waitForLoadState('networkidle').catch(() => {})
    await page.evaluate(() => document.fonts.ready)
    await checkAmenities(page, width)
    // Property Highlights: pinned story switches from entrance 01 to 02 and reverses.
    const storyAt = async fraction => {
      await page.evaluate(q => {
        const section = document.querySelector('#entrances')
        const top = section.getBoundingClientRect().top + scrollY
        const panel = section.querySelector('[data-highlights-panel]')
        window.scrollTo(0, top + (section.offsetHeight - panel.offsetHeight) * q)
      }, fraction)
      await page.waitForTimeout(200)
      return page.evaluate(() => {
        const section = document.querySelector('#entrances')
        const clip = i => getComputedStyle(section.querySelector(`[data-image-layer="${i}"]`)).clipPath
        const y = i => Math.round(new DOMMatrixReadOnly(getComputedStyle(section.querySelector(`[data-heading-layer="${i}"] [data-line]`)).transform).m42)
        return { active: section.getAttribute('data-active'), clip0: clip(0), clip1: clip(1), y0: y(0), y1: y(1) }
      })
    }
    const reveal = await storyAt(0.295)
    assert.ok(reveal.y0 === 0 && reveal.clip1 !== 'inset(0%)', 'First heading should arrive inside the expanding circle')
    const first = await storyAt(0.41)
    assert.equal(first.active, '0', 'Highlight 01 should be active')
    assert.equal(first.y0, 0, 'Highlight 01 heading should be in view')
    assert.equal(first.clip0, 'none', 'Highlight 01 image should be visible')
    assert.notEqual(first.clip1, 'inset(0%)', 'Highlight 02 image should still be masked')
    const middle = await storyAt(0.653)
    assert.ok(middle.y0 < -15 && middle.y1 > 10, 'Heading lines should move through their masks')
    const halfWipe = await storyAt(0.715)
    const rightInset = Number(halfWipe.clip1.split(' ')[1].replace('%', ''))
    assert.ok(Math.abs(rightInset - 50) < 2, 'The incoming photograph should cover half the frame during the wipe')
    const second = await storyAt(0.9)
    assert.equal(second.active, '1', 'Highlight 02 should be active')
    assert.equal(second.y1, 0, 'Highlight 02 heading should be in view')
    assert.equal(second.clip1, 'inset(0%)', 'Highlight 02 image should be visible')
    assert.ok(second.y0 < -15, 'Highlight 01 heading should have exited upward')
    const back = await storyAt(0.41)
    assert.equal(back.active, '0', 'Reverse scroll should restore highlight 01')
    assert.equal(back.y0, 0, 'Reverse scroll should restore highlight 01 heading')
    assert.notEqual(back.clip1, 'inset(0%)', 'Reverse scroll should mask highlight 02 image again')

    // Signature spaces opens with two rows of three, then settles on one per stop.
    const scrollShowcase = fraction => page.locator('#showcase').evaluate((section, q) => {
      const top = section.getBoundingClientRect().top + scrollY
      window.scrollTo(0, top + (section.offsetHeight - innerHeight) * q)
    }, fraction)
    const showcaseAt = async (fraction, index) => {
      await scrollShowcase(fraction)
      await page.waitForFunction(i => {
        const section = document.querySelector('#showcase')
        const visible = [...section.querySelectorAll('[data-card]')]
          .filter(card => getComputedStyle(card).visibility === 'visible')
        const copy = section.querySelector('[data-copy]')
        if (i === -1) {
          const boxes = visible.map(card => card.getBoundingClientRect())
          return boxes.length === 6 && boxes.every((box, j) =>
            box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight
            && (j % 3 === 0 || boxes[j - 1].right < box.left)
            && (j < 3 || (boxes[j - 3].bottom < box.top && Math.abs(boxes[j - 3].left - box.left) < 1)))
            && getComputedStyle(copy).opacity === '0'
        }
        if (visible.length !== 1 || Number(visible[0].dataset.card) !== i) return false
        const rect = visible[0].getBoundingClientRect()
        const heading = copy.querySelector('[data-heading-layer][aria-hidden="false"]')
        const description = copy.querySelector('[data-desc-layer][aria-hidden="false"]')
        return Math.abs(rect.left + rect.width / 2 - innerWidth / 2) < 1
          && heading?.dataset.headingLayer === String(i) && heading.checkVisibility({ opacityProperty: true, visibilityProperty: true })
          && description?.dataset.descLayer === String(i) && description.checkVisibility({ opacityProperty: true, visibilityProperty: true })
          && Number(section.dataset.active) === i && getComputedStyle(copy).opacity === '1'
      }, index, { timeout: 3000 })
    }
    await showcaseAt(0, -1)
    await showcaseAt(0.1, 0)
    // A second scroll during spring recovery must never clear both captions.
    await scrollShowcase(0.25)
    await page.waitForFunction(() => {
      const section = document.querySelector('#showcase')
      const card = section.querySelector('[data-card="1"]')
      const rect = card.getBoundingClientRect()
      return getComputedStyle(card).visibility === 'visible'
        && Math.abs(rect.left + rect.width / 2 - innerWidth / 2) < rect.width * 0.1
    }, null, { timeout: 3000 })
    assert.equal(await page.locator('#showcase [data-heading-layer="1"]').isVisible(), true)
    assert.equal(await page.locator('#showcase [data-desc-layer="1"]').isVisible(), true)
    for (let i = 2; i < 6; i++) await showcaseAt((i + 0.6) / 6, i)
    await showcaseAt(0.25, 1)
    await showcaseAt(0, -1)

    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(200)

    // Let lazy media above the rail settle before measuring its travel distance.
    await page.evaluate(() => document.querySelector('#celebrations').scrollIntoView({ block: 'start' }))
    await page.waitForTimeout(500)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(150)

    for (const progress of [0, 0.35, 1, 0.5]) {
      await page.evaluate(fraction => {
        const section = document.querySelector('#celebrations')
        const row = section.querySelector('[data-occasion-row]')
        const distance = (row.scrollWidth - row.clientWidth) * fraction
        const top = section.getBoundingClientRect().top + scrollY
        window.scrollTo(0, top - document.querySelector('header').offsetHeight + distance)
      }, progress)
      await page.waitForFunction(fraction => {
        const panel = document.querySelector('[data-occasion-panel]')
        const row = panel.querySelector('[data-occasion-row]')
        return Math.abs(panel.getBoundingClientRect().top - document.querySelector('header').offsetHeight) < 2
          && Math.abs(row.scrollLeft - (row.scrollWidth - row.clientWidth) * fraction) < 2
      }, progress, { timeout: 3000 })
    }

    if (width > 1050) {
      for (const selector of ['header nav a', 'footer a[href="/about"]']) {
        const link = page.locator(selector).first()
        await link.evaluate(el => el.scrollIntoView({ block: 'center' }))
        await page.waitForTimeout(350)
        await link.hover({ timeout: 3000 })
        await page.waitForFunction(selector => {
          const back = document.querySelector(selector).querySelector('span [aria-hidden]')
          return getComputedStyle(back).transform === 'none'
        }, selector, { timeout: 3000 })
      }
    }
    await page.goto('/about')
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    const dark = () => page.evaluate(() => {
      const story = document.querySelector('[data-story-copy]')
      const letters = [...story.querySelectorAll('[data-story-word]')]
      const ink = getComputedStyle(story.querySelector('p:last-of-type')).color
      return letters.filter(letter => getComputedStyle(letter).color === ink).length / letters.length
    })
    assert.equal(await dark(), 0)
    await page.evaluate(() => {
      const story = document.querySelector('[data-story-copy]')
      window.scrollTo(0, story.getBoundingClientRect().top + scrollY - innerHeight * 0.12)
    })
    await page.waitForFunction(() => {
      const story = document.querySelector('[data-story-copy]')
      const words = [...story.querySelectorAll('[data-story-word]')]
      const ink = getComputedStyle(story.querySelector('p:last-of-type')).color
      return words.every(word => getComputedStyle(word).color === ink)
    }, null, { timeout: 4000 })
    assert.equal(await dark(), 1)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForFunction(() => {
      const story = document.querySelector('[data-story-copy]')
      const words = [...story.querySelectorAll('[data-story-word]')]
      const ink = getComputedStyle(story.querySelector('p:last-of-type')).color
      return words.every(word => getComputedStyle(word).color !== ink)
    }, null, { timeout: 4000 })
    assert.equal(await dark(), 0)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(() => {
      const story = document.querySelector('[data-story-copy]')
      const words = [...story.querySelectorAll('[data-story-word]')]
      const ink = getComputedStyle(story.querySelector('p:last-of-type')).color
      return words.every(word => getComputedStyle(word).color === ink)
    }, null, { timeout: 3000 })
    assert.equal(await dark(), 1)
    await page.goto('/amenities#green-rooms')
    const amenities = page.locator('#amenities')
    await amenities.locator('[data-pin="green-rooms"][aria-pressed="true"]').waitFor({ timeout: 3000 })
    assert.equal(await page.title(), 'Amenities | Aarambika')
    assert.equal(await amenities.locator('[data-facility-panel]').evaluate(el => getComputedStyle(el).position), 'relative')
    assert.equal(await amenities.locator('[data-clouds]').isVisible(), false)
    // On portrait screens the aerial view pans to the selected point.
    await amenities.getByRole('button', { name: width < 1000 ? 'Previous facility' : 'Show Parking' }).click({ timeout: 3000 })
    assert.equal(await amenities.locator('figcaption h3').innerText(), 'Parking')
    if (width !== 900) {
      const viewport = width === 390 ? { width: 844, height: 390 } : { width: 1898, height: 864 }
      await page.setViewportSize(viewport)
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.goto('/amenities#pergola')
      await amenities.locator('[data-pin="pergola"][aria-pressed="true"]').waitFor({ timeout: 3000 })
      await page.evaluate(() => document.fonts.ready)
      await checkAmenities(page, viewport.width)
    }
    assert.deepEqual(errors, [])
    await page.close()
    console.log('Motion checks passed at', width, 'px')
  }
} finally {
  await browser?.close()
  await server.close()
}
