import { expect, test, type Page } from '@playwright/test'

// Acceptance tests 2, 3, 8 and the §12.9 end-to-end path: sign-up, onboarding, checking Day 4,
// undo, persistence across reload and a second browser, a hint creating a review, and the report.

// Serial: later tests sign in with the account the first test creates.
test.describe.configure({ mode: 'serial' })
const email = `e2e-${process.env.E2E_RUN ?? Date.now()}@example.test`
const password = 'practice-123'

async function onboardTemplate(page: Page) {
  await page.getByRole('radio', { name: /Use the 40-week plan/ }).click()
  await expect(page.getByText('Original start: Monday, 21 December 2026')).toBeVisible()
  await expect(page.getByText(/Finishes Saturday, 25 September 2027/)).toBeVisible()
  // These fixtures pin Day 4 after three skipped days. Exercise the original fixed calendar.
  await page.getByRole('checkbox', { name: /Adaptive schedule/ }).uncheck()
  await page.getByRole('button', { name: 'Start the 40-week plan' }).click()
  await page.waitForURL('/')
}

const row = (page: Page, id: string) => page.locator(`[data-task="${id}"]`)
const box = (page: Page, id: string) => row(page, id).locator('input[type=checkbox]')
const count = (page: Page) => page.getByTestId('day-count')
const synced = (page: Page) => expect(page.locator('[data-sync]').first()).toHaveAttribute('data-sync', 'saved')

test('login → check Day 4 → undo → persists → hint schedules a review → report updates', async ({ page, browser }) => {
  // Register on 20 Dec 2026 (dev-only date pin) so the original start date is still ahead.
  await page.goto('/register?today=2026-12-20')
  await page.getByLabel('Name').fill('E2E Learner')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.waitForURL('**/onboarding')
  await onboardTemplate(page)

  // A new account starts at zero (acceptance 8).
  await page.goto('/reports?today=2026-12-24')
  await expect(page.locator('dt', { hasText: 'Curriculum progress' }).locator('..').getByText('0% (0 / 720)')).toBeVisible()
  await expect(page.getByText('No sessions logged', { exact: true })).toBeVisible()
  await expect(page.getByText('No attempts yet').first()).toBeVisible()

  // Day 4 fixture, pulled from the JSON.
  await page.goto('/?today=2026-12-24')
  await expect(row(page, 'd004-practice').getByRole('heading', { name: 'Contains Duplicate' })).toBeVisible()
  await expect(row(page, 'd004-practice').getByRole('link', { name: /Open on LeetCode/ })).toHaveAttribute('href', 'https://leetcode.com/problems/contains-duplicate/')
  await expect(row(page, 'd004-lesson').getByText('8:55:51 to 9:05:29')).toBeVisible()
  await expect(row(page, 'd004-lesson').getByRole('link', { name: /Play from 8:55:51/ })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=xTtL8E4LzTQ&t=32151s')
  await expect(row(page, 'd004-lesson').getByRole('link', { name: /Play from/ })).toHaveAttribute('target', '_blank')
  await expect(row(page, 'd004-build').getByRole('heading', { name: /Use HashSet\.add to detect repeats/ })).toBeVisible()

  // Acceptance 2: two checks → 2 of 3; third → Done; undo → 2 of 3.
  await box(page, 'd004-lesson').check()
  await box(page, 'd004-build').check()
  await expect(count(page)).toHaveText('2 of 3 done')
  await box(page, 'd004-practice').check()
  await expect(count(page)).toHaveText('3 of 3 done')
  await expect(page.locator('header').getByText('Done', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(count(page)).toHaveText('2 of 3 done')
  await synced(page)

  // Refresh keeps it.
  await page.reload()
  await expect(count(page)).toHaveText('2 of 3 done')

  // Another browser: sign in fresh and see the same saved progress.
  const other = await browser.newContext()
  const p2 = await other.newPage()
  await p2.goto('/login?today=2026-12-24')
  await p2.getByLabel('Email').fill(email)
  await p2.getByLabel('Password').fill(password)
  await p2.getByRole('button', { name: 'Sign in' }).click()
  await p2.waitForURL('/')
  await expect(count(p2)).toHaveText('2 of 3 done')
  await other.close()

  // Acceptance 3: hint then independent solve on Contains Duplicate.
  await row(page, 'd004-practice').getByRole('button', { name: 'Details' }).click()
  await row(page, 'd004-practice').getByRole('radio', { name: 'With hint' }).click()
  await row(page, 'd004-practice').getByLabel('What went wrong').fill('Forgot that add returns false')
  await row(page, 'd004-practice').getByRole('button', { name: 'Save outcome' }).click()
  await expect(row(page, 'd004-practice').getByText(/Task set to Revisit\. Retry due Sat 26 Dec/)).toBeVisible()
  await expect(page.locator('header').getByText('Revisit', { exact: true })).toBeVisible()
  await synced(page)

  // The review is scheduled two days later.
  await page.getByRole('link', { name: 'Reviews', exact: true }).first().click()
  await page.getByRole('tab', { name: /Upcoming/ }).click()
  await expect(page.getByText('Contains Duplicate')).toBeVisible()
  await expect(page.getByText(/Sat 26 Dec \(in 2 days\)/)).toBeVisible()

  // Two days later: fresh attempt from the queue, solved independently.
  await page.goto('/reviews?today=2026-12-26')
  await page.getByRole('tab', { name: /Today/ }).click()
  await page.getByRole('link', { name: 'Fresh attempt' }).click()
  await page.getByRole('radio', { name: 'Independent' }).click()
  await page.getByRole('button', { name: 'Save outcome' }).click()
  await expect(page.getByText(/Saved\. Task marked Done/)).toBeVisible()
  await synced(page)

  // Report: 3 blocks done (no double credit), 1 unique problem, 2 attempts, first attempt not independent.
  await page.goto('/reports?today=2026-12-26')
  await page.getByRole('button', { name: 'All time' }).click()
  await expect(page.locator('dt', { hasText: 'Curriculum progress' }).locator('..').getByText('0% (3 / 720)')).toBeVisible()
  await expect(page.getByText('1 of 240 original days complete')).toBeVisible()
  const solve = page.locator('dt', { hasText: 'Independent solve rate' }).locator('..')
  await expect(solve.getByText('100% (1 / 1)')).toBeVisible()
  const first = page.locator('dt', { hasText: 'First-attempt success' }).locator('..')
  await expect(first.getByText('0% (0 / 1)')).toBeVisible()
  await page.getByRole('button', { name: /Data structures and algorithms/ }).click()
  await expect(page.getByText('2 attempts · 1 unique problem')).toBeVisible()

  // Reviews: the retry is resolved, optional recall checks are upcoming.
  await page.goto('/reviews?today=2026-12-26')
  await page.getByRole('tab', { name: /Resolved/ }).click()
  await expect(page.getByText('Retry', { exact: true })).toHaveCount(1)
})

test('keyboard-only: sign in, reach the first checkbox, check it, and undo', async ({ page }) => {
  await page.goto('/login?today=2026-12-24')
  await page.getByLabel('Email').focus()
  await page.keyboard.type(email)
  await page.keyboard.press('Tab')
  await page.keyboard.type(password)
  await page.keyboard.press('Enter')
  await page.waitForURL('/')
  await expect(count(page)).toHaveText(/of 3 done/)
  // Focus moves into the page on navigation; Tab through the real order to the first checkbox.
  const target = box(page, 'd004-practice')
  let reached = false
  for (let i = 0; i < 25 && !reached; i++) {
    await page.keyboard.press('Tab')
    reached = await target.evaluate((el) => el === document.activeElement)
  }
  expect(reached).toBe(true)
  // The focus ring is visible on the custom checkbox.
  const ring = await row(page, 'd004-practice').locator('input[type=checkbox] + span').evaluate((el) => getComputedStyle(el).outlineStyle)
  expect(ring).not.toBe('none')
  const before = await target.isChecked()
  await page.keyboard.press('Space')
  await expect(target).toBeChecked({ checked: !before })
  await page.getByRole('button', { name: 'Undo' }).focus()
  await page.keyboard.press('Enter')
  await expect(target).toBeChecked({ checked: before })
})

test('mobile 390px: checklist comes before the rail and the bottom bar has five destinations', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await ctx.newPage()
  await page.goto('/login?today=2026-12-24')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('/')
  const nav = page.getByRole('navigation', { name: 'Main' }).last()
  await expect(nav.getByRole('link')).toHaveCount(5)
  const list = await page.getByRole('list', { name: /Tasks for/ }).boundingBox()
  const rail = await page.getByRole('complementary', { name: /Reviews, streak/ }).boundingBox()
  expect(list!.y).toBeLessThan(rail!.y)
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(scrollW).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Account menu' }).click()
  await expect(page.getByRole('menuitem', { name: 'Settings' })).toBeVisible()
  await ctx.close()
})

test('clear progress resets completions and reviews but keeps the plan', async ({ page }) => {
  await page.goto('/login?today=2026-12-24')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('/')
  await page.goto('/settings?today=2026-12-24')
  await page.getByRole('button', { name: 'Clear progress…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Clear all progress?' })
  await expect(dialog.getByRole('button', { name: 'Clear progress' })).toBeDisabled()
  await dialog.getByLabel('Type CLEAR to confirm').fill('CLEAR')
  await dialog.getByRole('button', { name: 'Clear progress' }).click()
  await expect(page.getByText('Progress cleared. Your plan keeps its original dates.')).toBeVisible()
  await page.goto('/?today=2026-12-24')
  await expect(count(page)).toHaveText('0 of 3 done')
  await page.goto('/reviews?today=2026-12-24')
  await expect(page.getByText('Record an outcome on a coding task')).toBeVisible()
})

test('week navigation, timer and quick find work with reduced motion and without WebGL', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof getContext>) {
      return args[0] === 'webgl2' ? null : getContext.apply(this, args)
    } as typeof getContext
  })
  await page.goto('/login?today=2026-12-24')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  const week = page.getByRole('navigation', { name: 'Study week' })
  await week.getByRole('link', { name: /Fri 25 Dec/ }).click()
  await expect(row(page, 'd005-practice')).toBeVisible()
  await week.getByRole('link', { name: /Thu 24 Dec/ }).click()
  await expect(row(page, 'd004-practice')).toBeVisible()
  const dial = page.getByRole('slider', { name: 'Focus goal' })
  await page.getByRole('button', { name: '25 min' }).click()
  await dial.press('ArrowRight')
  await expect(dial).toHaveAttribute('aria-valuenow', '30')
  await page.getByRole('button', { name: 'Start timer' }).click()
  await page.getByRole('link', { name: 'Roadmap' }).click()
  await page.getByRole('button', { name: 'Pause timer' }).click()
  await page.reload()
  await page.getByRole('link', { name: 'Return to Contains Duplicate' }).click()
  await expect(page.getByText(/30 min goal/)).toBeVisible()
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  await page.getByRole('button', { name: 'Discard timer' }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(dial).toBeVisible()
  await page.keyboard.press('Control+k')
  const find = page.getByRole('combobox', { name: 'Search tasks and pages' })
  await find.fill('d004-lesson')
  await find.press('Enter')
  await expect(page).toHaveURL(/practice\/d004-lesson/)
  await page.getByRole('link', { name: 'Today', exact: true }).click()
  await expect(count(page)).toHaveText('0 of 3 done')
})

test('dragging the dial sets a session goal and logging time leaves the checklist unchanged', async ({ page }) => {
  await page.goto('/login?today=2026-12-24')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  const dial = page.getByRole('slider', { name: 'Focus goal' })
  await expect(dial).toBeVisible()
  const rect = (await dial.boundingBox())!
  await page.mouse.move(rect.x + rect.width / 2, rect.y + 10)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width - 10, rect.y + rect.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(dial).toHaveAttribute('aria-valuenow', '95')
  await page.getByRole('button', { name: 'Start timer' }).click()
  await expect(page.getByText(/95 min goal/)).toBeVisible()
  await page.clock.setFixedTime(new Date(Date.now() + 61_000))
  await page.getByRole('button', { name: 'Stop & log' }).click()
  await expect(page.locator('dt', { hasText: 'Logged' }).locator('..')).toContainText('1 min')
  await expect(count(page)).toHaveText('0 of 3 done')
  await synced(page)
})
