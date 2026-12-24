#!/usr/bin/env node
// Phone-size screenshots of every main screen, for design review.
//   node scripts/shots.mjs [baseUrl] [outDir]
// Run against `wrangler pages dev dist` to include the coach endpoint; without an API key
// the coach is "unavailable" and the app's offline fallbacks show instead.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://localhost:8788'
const out = process.argv[3] ?? 'shots'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
})
const errors = []

async function run(name, steps) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/api\/coach|503|status of 4/.test(m.text()) && errors.push(`${name}: ${m.text()}`))
  const shot = async (file, wait = 600) => {
    await page.waitForTimeout(wait)
    await page.screenshot({ path: join(out, `${file}.png`) })
    console.log('shot', file)
  }
  await page.goto(base)
  await page.waitForTimeout(1200)
  await steps(page, shot)
  await ctx.close()
}

const tab = (page, label) => page.locator(`nav button[aria-label="${label}"]`).first().click()
const scroll = (page, y, sel = 'main') => page.locator(sel).evaluate((m, y) => m.scrollTo(0, y), y)
const top = 'section:not([hidden])'

// ---- A new person setting up with the coach ----
await run('coach', async (page, shot) => {
  await shot('01-welcome')
  await page.getByText('Build my plan').click()
  await shot('02-goal', 900)
  await page.getByText('Lose weight').click()
  await shot('03-body')
  await page.getByRole('button', { name: 'Next' }).click()
  await page.locator(`${top} button:has-text("Home")`).first().click()
  await page.getByRole('button', { name: 'Dumbbells', exact: true }).click()
  await shot('04-training')
  await page.getByRole('button', { name: 'Next' }).click()
  await page.locator(`${top} button:has-text("Dumbbell Incline Bench Press")`).first().click()
  await page.locator('textarea').fill('Bad left knee, no jumping')
  await shot('05-likes')
  await page.getByRole('button', { name: 'Build my plan' }).click()
  await shot('06-building', 300)
  await page.getByText('Start this plan').waitFor({ timeout: 30000 })
  await shot('07-preview', 800)
  await page.getByText('Start this plan').click()
  await shot('08-plan-training', 1400)
  await page.getByRole('button', { name: 'Meals', exact: true }).click()
  await shot('09-plan-meals', 900)
  await page.getByText('Write my meal plan').click()
  await shot('10-meals-unavailable', 1500)
  await tab(page, 'Today')
  await shot('11-today', 1000)
  await page.getByText("Log today's weight").click().catch(() => page.getByText('today').first().click())
  await shot('12-weight-sheet', 700)
  await page.getByRole('button', { name: 'Save' }).click()
  await tab(page, 'Progress')
  await shot('13-progress', 1200)
})

// ---- Someone with a few weeks of history ----
await run('sample', async (page, shot) => {
  await page.getByText('Or look around with sample data').click()
  await shot('20-today-sample', 1600)
  await tab(page, 'Plan')
  await shot('21-plan-sample', 1000)
  await tab(page, 'Progress')
  await shot('22-progress-sample', 1200)
  await scroll(page, 700)
  await shot('23-progress-sample-scrolled')
  await tab(page, 'You')
  await shot('24-you', 1000)
  await scroll(page, 700)
  await shot('25-you-scrolled')
  await page.getByText('Exercise library').click()
  await shot('26-library', 1200)
  await page.goBack()
  await tab(page, 'Today')
  await page.locator('nav button[aria-label="Start a workout"]').click()
  await shot('27-live', 1800)
  await page.locator('button[aria-label="Mark done"]').first().click()
  await shot('28-live-rest', 800)
})

console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no console errors')
await browser.close()
