import { expect, test } from '@playwright/test'

test('the full demo path works against a real API', async ({ page }) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  await page.goto('/')
  await expect(page.getByText('API connected')).toBeVisible()
  await expect(page.getByRole('button', { name: /Reimbursement for venue deposit/ })).toBeVisible()

  // Tour opens and closes.
  await page.getByRole('button', { name: 'Take the two-minute tour' }).click()
  await expect(page.getByRole('heading', { name: 'A two-minute tour' })).toBeVisible()
  await page.getByRole('button', { name: 'Got it' }).click()

  // Create from a sample: real classification and field extraction.
  await page.keyboard.press('n')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Money, always reviewed' }).click()
  await dialog.getByRole('button', { name: /Create & classify/ }).click()
  await expect(page.getByText(/REQ-1051 was classified as Finance and is waiting for review/)).toBeVisible()
  const detail = page.getByRole('complementary', { name: 'Selected request details' })
  await expect(detail.getByText('₱3,450.75', { exact: true })).toBeVisible()
  await expect(detail.getByText('OR-55120', { exact: true })).toBeVisible()
  await expect(detail.getByText('An amount was detected')).toBeVisible()

  // Correct, then walk the whole lifecycle.
  await detail.getByRole('button', { name: 'Correct route' }).click()
  await detail.getByLabel('Correct category').selectOption('Events')
  await detail.getByRole('button', { name: 'Save correction' }).click()
  await expect(detail.getByText('corrected from Finance')).toBeVisible()
  await expect(detail.getByText('Programs team', { exact: true })).toBeVisible()
  await detail.getByRole('button', { name: 'Approve & route' }).click()
  await detail.getByRole('button', { name: 'Start work' }).click()
  await detail.getByRole('button', { name: 'Mark resolved' }).click()
  await expect(detail.getByRole('button', { name: 'Reopen' })).toBeVisible()

  // Decisions persist across a reload.
  await page.reload()
  await page.getByRole('button', { name: /Reimbursement for workshop materials/ }).click()
  await expect(detail.getByRole('button', { name: 'Reopen' })).toBeVisible()
  await expect(detail.getByText('Suggestion corrected')).toBeVisible()

  // Evidence views.
  await page.getByRole('button', { name: 'Activity log' }).click()
  await expect(page.getByText('Changed status from In progress to Resolved.')).toBeVisible()
  await page.getByRole('button', { name: 'Overview' }).click()
  await expect(page.getByText('Category accuracy')).toBeVisible()
  await page.getByRole('button', { name: 'Routing rules' }).click()
  await expect(page.getByText('Finance committee')).toBeVisible()

  // A fresh sandbox forgets everything.
  await page.getByRole('button', { name: 'Request queue' }).click()
  await page.getByRole('button', { name: 'Start a fresh sandbox' }).click()
  await expect(page.getByRole('button', { name: /Reimbursement for venue deposit/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Reimbursement for workshop materials/ })).toHaveCount(0)
  expect(consoleErrors).toEqual([])
})

test('two visitors never see each other', async ({ browser, baseURL }) => {
  const [first, second] = await Promise.all([browser.newContext({ baseURL }), browser.newContext({ baseURL })])
  const [pageA, pageB] = await Promise.all([first.newPage(), second.newPage()])
  await pageA.goto('/')
  await pageA.getByRole('button', { name: /Keys for the org room/ }).click()
  await pageA.getByRole('button', { name: 'Approve & route' }).click()
  await expect(pageA.getByRole('button', { name: 'Start work' })).toBeVisible()
  await pageB.goto('/')
  await pageB.getByRole('button', { name: /Keys for the org room/ }).click()
  await expect(pageB.getByRole('button', { name: 'Approve & route' })).toBeVisible()
  await Promise.all([first.close(), second.close()])
})

test('the queue is usable on a phone', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 375, height: 760 }, hasTouch: true })
  const page = await context.newPage()
  await page.goto('/')
  await page.getByRole('button', { name: /Keys for the org room/ }).click()
  await expect(page.getByRole('heading', { name: 'Keys for the org room' })).toBeInViewport()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await page.screenshot({ path: 'test-results/phone.png' })
  await context.close()
})
