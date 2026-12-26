import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium, expect } from '@playwright/test'

const frontend = process.env.CRM_FRONTEND_URL || 'http://localhost:5173'
const api = process.env.CRM_BACKEND_URL || 'http://localhost:8000'
const password = process.env.CRM_BROWSER_PASSWORD || 'RasiDemo!2026'
const executablePath = process.env.CRM_CHROME_PATH
const launchOptions = executablePath ? { executablePath } : {}

async function login(page, account) {
  await page.goto(frontend)
  await page.getByLabel('Email address').fill(account + '@rasi.test')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByText('Total leads', { exact: true })).toBeVisible()
}

async function noOverflow(page, label) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, label)
}

test('local CRM integration, authorization and responsive layouts', { timeout: 120_000 }, async () => {
  const browser = await chromium.launch(launchOptions)
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    const runtimeErrors = []
    page.on('pageerror', error => runtimeErrors.push(error.message))
    await login(page, 'superadmin')

    const csrf = await context.request.post(api + '/api/v1/settings/data/clear', {
      headers: { Origin: frontend, Accept: 'application/json' },
      data: { confirmation: 'never-clear' },
    })
    assert.equal(csrf.status(), 419, 'Laravel must enforce CSRF even for a signed-in browser')

    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await noOverflow(page, `Dashboard at ${width}px`)
      if (width < 768) {
        await page.getByRole('button', { name: 'Open navigation' }).click()
        const drawer = page.getByRole('dialog', { name: 'Navigation' })
        await expect(drawer).toBeVisible()
        await drawer.getByRole('link', { name: 'Leads' }).click()
      } else {
        await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Leads' }).click()
      }
      await expect(page.getByRole('heading', { name: 'Leads', exact: true })).toBeVisible()
      await expect(page.getByRole('table', { name: 'Leads' })).toBeVisible()
      await noOverflow(page, `Leads at ${width}px`)
      await page.getByRole('button', { name: 'New lead' }).click()
      const form = page.getByRole('dialog', { name: 'New lead' })
      await expect(form).toBeVisible()
      const bounds = await form.boundingBox()
      assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1)
      await page.getByRole('button', { name: 'Close dialog' }).click()
      if (width < 768) {
        await page.getByRole('button', { name: 'Open navigation' }).click()
        await page.getByRole('dialog').getByRole('link', { name: 'Dashboard' }).click()
      } else {
        await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Dashboard' }).click()
      }
      await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    }

    await page.getByRole('button', { name: 'Collapse sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
    await page.getByRole('button', { name: 'Expand sidebar' }).click()
    const unique = 'BrowserCheck' + Date.now()
    const nav = page.getByRole('navigation', { name: 'Main navigation' })
    await nav.getByRole('link', { name: 'Leads' }).click()
    await page.getByRole('button', { name: 'New lead' }).click()
    await page.getByLabel('First name').fill(unique)
    await page.getByLabel('Last name').fill('Integration')
    await page.getByLabel('Company name').fill('Browser Test Company')
    await page.getByLabel('Estimated value').fill('2015.25')
    await page.getByRole('button', { name: 'Save record' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('searchbox', { name: 'Search leads' }).fill(unique)
    await page.getByRole('link', { name: unique + ' Integration' }).click()
    await expect(page.getByRole('heading', { name: unique + ' Integration' })).toBeVisible()
    const leadUrl = page.url()
    await page.getByLabel('Add a note').fill('Browser integration note')
    await page.getByRole('button', { name: 'Add note', exact: true }).click()
    await expect(page.getByText('Browser integration note', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Convert lead' }).click()
    await page.getByLabel('Also create an opportunity').check()
    await page.getByLabel('Opportunity name').fill(unique + ' Deal')
    await page.getByRole('dialog', { name: 'Convert lead' }).getByRole('button', { name: 'Convert lead' }).click()
    await expect(page.getByRole('heading', { name: 'Contact details' })).toBeVisible()
    const contactUrl = page.url()
    await page.getByRole('link', { name: unique + ' Deal' }).click()
    await page.getByRole('button', { name: 'Change stage' }).click()
    await page.getByLabel('Stage', { exact: true }).selectOption({ label: 'Closed Won' })
    await page.getByRole('button', { name: 'Save stage' }).click()
    await expect(page.getByRole('dialog').getByText('Closed Won', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('searchbox', { name: 'Search leads' })).toHaveValue(unique)

    await nav.getByRole('link', { name: 'Opportunities' }).click()
    await page.getByRole('searchbox', { name: 'Search opportunities' }).fill(unique)
    await page.getByRole('button', { name: 'Kanban' }).click()
    const board = page.getByRole('region', { name: 'Opportunity pipeline' })
    await expect(board.locator('.kanban-column')).toHaveCount(7)
    const wonColumn = board.getByRole('region', { name: 'Closed Won' })
    const needsColumn = board.getByRole('region', { name: 'Needs Analysis' })
    await wonColumn.getByRole('button', { name: 'Move' }).click()
    await page.getByLabel('Stage', { exact: true }).selectOption({ label: 'Qualification' })
    await page.getByRole('button', { name: 'Save stage' }).click()
    const card = board.getByRole('region', { name: 'Qualification' }).getByRole('article')
    await expect(card).toContainText(unique + ' Deal')
    await card.dragTo(needsColumn, { targetPosition: { x: 105, y: 65 } })
    const moved = needsColumn.getByRole('link', { name: unique + ' Deal' })
    await expect(moved).toBeVisible()
    await moved.click()
    await expect(page.getByRole('dialog').getByText('Needs Analysis', { exact: true })).toBeVisible()
    await page.setViewportSize({ width: 390, height: 900 })
    await noOverflow(page, 'Kanban and record dialog at 390px')
    await expect(page.getByRole('dialog', { name: unique + ' Deal' })).toBeVisible()
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('button', { name: 'Delete record' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(board).toBeVisible()
    await expect(page.getByRole('searchbox', { name: 'Search opportunities' })).toHaveValue(unique)
    for (const url of [contactUrl, leadUrl]) {
      await page.goto(url)
      await page.getByRole('button', { name: 'Delete', exact: true }).click()
      await page.getByRole('button', { name: 'Delete record' }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    await nav.getByRole('link', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Data management' }).click()
    await page.getByRole('button', { name: 'Clear CRM data' }).click()
    const clear = page.getByRole('dialog')
    await expect(clear.getByRole('button', { name: 'Clear CRM data' })).toBeDisabled()
    await clear.getByLabel('Type CLEAR to confirm').fill('CLEAR')
    await expect(clear.getByRole('button', { name: 'Clear CRM data' })).toBeEnabled()
    await clear.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'Generate sample data' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Generate sample data' }).click()
    await expect(page.locator('.operation-result')).toContainText('already exist')

    if (process.env.CRM_BROWSER_TEST_CLEAR === '1') {
      await page.getByRole('button', { name: 'Clear CRM data' }).click()
      await page.getByRole('dialog').getByLabel('Type CLEAR to confirm').fill('CLEAR')
      await page.getByRole('dialog').getByRole('button', { name: 'Clear CRM data' }).click()
      await expect(page.locator('.operation-result')).toContainText('CRM data cleared')
      await nav.getByRole('link', { name: 'Dashboard' }).click()
      await expect(page.getByText('Total leads', { exact: true }).locator('..').locator('strong')).toHaveText('0')
      await nav.getByRole('link', { name: 'Settings' }).click()
      await page.getByRole('button', { name: 'Data management' }).click()
      await page.getByRole('button', { name: 'Generate sample data' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Generate sample data' }).click()
      await expect(page.locator('.operation-result')).toContainText('Sample data generated')
      await nav.getByRole('link', { name: 'Dashboard' }).click()
      await expect(page.getByText('Total leads', { exact: true }).locator('..').locator('strong')).toHaveText('100')
    }

    await page.getByLabel('User profile').click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    for (const [role, settings] of [['admin', true], ['manager1', false], ['rep1', false]]) {
      const roleContext = await browser.newContext()
      const rolePage = await roleContext.newPage()
      await login(rolePage, role)
      const settingsLink = rolePage.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Settings' })
      await expect(settingsLink).toHaveCount(settings ? 1 : 0)
      if (settings) {
        await settingsLink.click()
        await expect(rolePage.getByRole('button', { name: 'Data management' })).toHaveCount(0)
        await rolePage.getByRole('button', { name: 'Opportunity stages' }).click()
        await rolePage.getByRole('button', { name: 'Add stage' }).click()
        await rolePage.getByLabel('Stage name').fill(unique + ' stage')
        await rolePage.getByLabel('Description').fill('Browser pipeline configuration test')
        await rolePage.getByRole('button', { name: 'Save stage' }).click()
        await rolePage.getByRole('button', { name: 'Move ' + unique + ' stage up' }).click()
        const stages = rolePage.locator('.stage-settings-list h3')
        await expect(stages.nth(6)).toHaveText(unique + ' stage')
        await rolePage.getByRole('button', { name: 'Edit ' + unique + ' stage' }).click()
        await rolePage.getByLabel('Stage name').fill(unique + ' revised')
        await rolePage.getByRole('button', { name: 'Save stage' }).click()
        await rolePage.getByRole('button', { name: 'Remove ' + unique + ' revised' }).click()
        await rolePage.getByRole('button', { name: 'Remove stage', exact: true }).click()
        await expect(stages).toHaveCount(7)
      } else {
        await rolePage.goto(frontend + '/settings')
        await expect(rolePage.getByRole('alert')).toContainText('permission')
      }
      await roleContext.close()
    }
    assert.deepEqual(runtimeErrors, [])
  } finally {
    await browser.close()
  }
})
