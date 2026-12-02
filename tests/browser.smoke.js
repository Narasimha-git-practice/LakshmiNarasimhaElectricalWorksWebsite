import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'

test('customer books with a saved address and sees the admin assignment', async () => {
  const base = process.env.BROWSER_BASE_URL || 'http://localhost:3000'
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
  try {
    const customer = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const admin = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    const warnings = []
    for (const page of [customer, admin]) {
      page.on('pageerror', error => warnings.push(error.message))
      page.setDefaultTimeout(12000)
    }
    await customer.goto(base)
    await customer.getByRole('heading', { name: '25 Years of Trust. Powering the Future.' }).waitFor()
    assert.equal(await customer.evaluate(() => document.documentElement.scrollWidth), 390)
    await customer.getByRole('link', { name: 'Book a Technician' }).filter({ visible: true }).first().click()
    await customer.waitForURL('**/login')
    await customer.getByRole('link', { name: 'Create an account' }).click()
    await customer.getByLabel('Full name').fill('Browser Customer')
    await customer.getByLabel('Mobile number').fill('+919999999999')
    await customer.getByLabel('Email address').fill(`customer-${randomUUID()}@example.test`)
    await customer.getByLabel('Password', { exact: true }).fill('Browser test password!')
    await customer.getByRole('button', { name: 'Create your account' }).click()
    await customer.waitForURL('**/book')
    await customer.getByRole('link', { name: 'Profile & Addresses' }).click()
    await customer.getByRole('button', { name: 'Add address' }).click()
    await customer.getByLabel('Street address').fill('12 Test Road')
    await customer.getByLabel('City or town').fill('Test City')
    await customer.getByLabel('Postal code').fill('123456')
    await customer.getByRole('button', { name: 'Save address' }).click()
    await customer.getByText('Home · Default').waitFor()
    await customer.getByRole('link', { name: 'Book a Technician' }).click()
    await customer.getByText('12 Test Road, Test City, 123456').waitFor()
    await customer.getByRole('button', { name: 'Confirm booking' }).click()
    await customer.getByText(/Booking confirmed/).waitFor()
    const requestUrl = customer.url()
    const complaintId = new URL(requestUrl).pathname.split('/').at(-1)

    await admin.goto(base + '/login')
    await admin.getByLabel('Email address').fill(process.env.ADMIN_EMAIL)
    await admin.getByLabel('Password', { exact: true }).fill(process.env.ADMIN_PASSWORD)
    await admin.getByRole('button', { name: 'Sign in' }).click()
    await admin.waitForURL('**/admin')
    await admin.getByRole('link', { name: 'Technicians' }).click()
    await admin.getByRole('button', { name: 'Add technician' }).click()
    await admin.getByLabel('Name', { exact: true }).fill('Browser Technician')
    await admin.getByLabel('Mobile number').fill('+919888888888')
    await admin.getByLabel('Specialization').fill('Electrical repairs')
    await admin.getByRole('button', { name: 'Save technician' }).click()
    await admin.getByText('Browser Technician · Active').waitFor()
    await admin.goto(base + '/admin/complaints/' + complaintId)
    await admin.getByLabel('Assign or reassign technician').selectOption({ label: 'Browser Technician · Electrical repairs · Available' })
    await admin.getByRole('button', { name: 'Save changes' }).click()
    await admin.getByText('Service request updated.').waitFor()

    await customer.reload()
    await customer.getByText('Technician assigned: Browser Technician').waitFor()
    await customer.getByRole('link', { name: 'Notifications' }).click()
    await customer.getByText(/LNEW-.*Technician assigned: Browser Technician/).waitFor()
    assert.deepEqual(warnings, [])
  } finally {
    await browser.close()
  }
})
