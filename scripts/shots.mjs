#!/usr/bin/env node
// Phone-size screenshots of every main screen, for design review.
//   node scripts/shots.mjs [baseUrl] [outDir]
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://localhost:5188'
const out = process.argv[3] ?? 'shots'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
})
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

const shot = async (name, wait = 500) => {
  await page.waitForTimeout(wait)
  await page.screenshot({ path: join(out, `${name}.png`) })
  console.log('shot', name)
}
const tap = (sel) => page.locator(sel).first().click()
const dock = (label) => tap(`nav button[aria-label="${label}"]`)

await page.goto(base)
await shot('01-welcome', 1500)
await page.getByText('Or look around with sample data').click()
await shot('02-today', 1500)
await page.mouse.wheel(0, 700)
await shot('03-today-scrolled')
await dock('Progress')
await shot('04-progress', 1200)
await page.locator('main').evaluate((m) => m.scrollTo(0, 700))
await shot('05-progress-scrolled')
await page.locator('main').evaluate((m) => m.scrollTo(0, 1500))
await shot('05b-progress-bottom')
await dock('Exercises')
await shot('06-library', 1500)
await page.locator('main button:has-text("Barbell Bench Press")').first().click()
await shot('07-exercise', 1500)
await page.locator('section:not([hidden])').evaluate((m) => m.scrollTo(0, 650))
await shot('08-exercise-scrolled')
await page.goBack()
await dock('You')
await shot('09-profile', 1200)
await page.locator('main').evaluate((m) => m.scrollTo(0, 800))
await shot('10-profile-scrolled')
await page.getByText(/^See all/).first().click()
await shot('11-medals', 1200)
await page.goBack()
await dock('Today')
await page.getByText('History').first().click()
await shot('12-history', 800)
await page.locator('section:not([hidden]) .rounded-card.press').first().click()
await shot('13-session', 1000)
await page.goBack()
await page.goBack()
await page.locator('nav button[aria-label="Start a workout"]').click()
await shot('14-train', 1000)
for (const m of ['Chest', 'Shoulders', 'Triceps']) await page.locator(`section:not([hidden]) button:has-text("${m}")`).first().click()
await shot('15-train-selected')
await page.getByText(/^Continue/).click()
await shot('16-train-plan', 1500)
await page.getByText('Start workout').click()
await shot('17-live', 1800)
await page.locator('button[aria-label="Mark done"]').first().click()
await shot('18-live-rest', 800)
await page.locator('button[aria-label="Minimize"]').click()
await shot('19-live-pill', 800)
await page.locator('button:has-text("Rest")').first().click()
await page.getByRole('button', { name: 'Finish' }).click()
await shot('20-finish-sheet', 800)
await page.getByText('Finish and save').click()
await shot('21-summary', 1500)

console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no console errors')
await browser.close()
