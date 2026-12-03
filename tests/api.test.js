import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { createApp } from '../server/app.js'
import { database } from '../server/config/database.js'
import { User, Service } from '../server/models/index.js'
import bcrypt from 'bcrypt'
import sharp from 'sharp'
const uri = process.env.TEST_MONGODB_URI
const origin = 'http://localhost:3000'
const resetLinks = new Map()
const cfg = {
  origin, secret: randomBytes(32).toString('hex'), production: false, proxy: 0,
  sendReset: async (email, token) => resetLinks.set(email, token),
}
let server, base
before(async () => {
  if (uri) await database(uri + (uri.includes('?') ? '&' : '?') + 'appName=lnew-test-' + randomUUID())
  server = createApp(cfg).listen(0, '127.0.0.1')
  await new Promise(resolve => server.on('listening', resolve))
  base = 'http://127.0.0.1:' + server.address().port + '/api'
})
after(async () => { await new Promise(resolve => server?.close(resolve) || resolve()); await mongoose.disconnect() })
function client() {
  const jar = new Map()
  async function request(path, method = 'GET', body, extra = {}) {
    const headers = { Origin: origin, 'X-Requested-With': 'LNEW', ...extra }
    if (jar.size) headers.Cookie = [...jar].map(([name, value]) => name + '=' + value).join('; ')
    if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
    const response = await fetch(base + path, { method, headers, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) })
    const cookies = response.headers.getSetCookie()
    for (const cookie of cookies) {
      const [name, value] = cookie.split(';')[0].split('=')
      if (value) jar.set(name, value)
      else jar.delete(name)
    }
    const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null
    return { status: response.status, data, cookies }
  }
  return { request, jar }
}
test('API rejects cross-origin mutations and unauthenticated access', async () => {
  const { request } = client()
  assert.equal((await request('/auth/register', 'POST', {}, { Origin: 'https://wrong.example' })).status, 403)
  assert.equal((await request('/auth/register', 'POST', {})).status, 422)
  assert.equal((await request('/admin/summary')).status, 401)
  assert.equal((await request('/complaints')).status, 401)
})
test('registration, rotation, ownership, idempotent booking and manual service lifecycle', { skip: !uri && 'Set TEST_MONGODB_URI to run MongoDB integration checks' }, async () => {
  const run = randomUUID()
  const password = 'a strong test password'
  const first = client(), second = client(), admin = client()
  const register = account => ({ name: 'Test Customer', email: `${account}-${run}@example.test`, mobile: '+919999999999', password, role: 'admin' })
  const firstRegistration = await first.request('/auth/register', 'POST', register('first'))
  assert.equal(firstRegistration.status, 201)
  assert.equal(firstRegistration.data.role, 'customer')
  assert.ok(firstRegistration.cookies.every(cookie => /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie)))
  assert.equal(firstRegistration.data.password, undefined)
  const stale = first.jar.get('refresh')
  assert.equal((await first.request('/auth/refresh', 'POST')).status, 200)
  const replay = client()
  replay.jar.set('refresh', stale)
  assert.equal((await replay.request('/auth/refresh', 'POST')).status, 401)
  assert.equal((await first.request('/admin/summary')).status, 403)
  assert.equal((await second.request('/auth/register', 'POST', register('second'))).status, 201)
  const adminEmail = `admin-${run}@example.test`
  await User.create({ name: 'Test Admin', email: adminEmail, password: await bcrypt.hash(password, 12), role: 'admin' })
  assert.equal((await admin.request('/auth/login', 'POST', { email: adminEmail, password: 'wrong password' })).status, 401)
  assert.equal((await admin.request('/auth/login', 'POST', { email: adminEmail, password })).status, 200)
  await Service.updateOne({ slug: 'general' }, { $setOnInsert: { name: 'General assistance', description: 'General electrical help' } }, { upsert: true })
  const address = await first.request('/customer/addresses', 'POST', { line: 'Test Street', city: 'Test City', postalCode: '123456' })
  assert.equal(address.status, 201)
  const header = { 'Idempotency-Key': randomUUID() }
  const bookings = await Promise.all([first.request('/complaints', 'POST', {}, header), first.request('/complaints', 'POST', {}, header)])
  assert.deepEqual(bookings.map(result => result.status).sort(), [200, 201], JSON.stringify(bookings))
  const booking = bookings[0].data
  assert.match(booking.reference, /^LNEW-/)
  const complaint = '/complaints/' + booking._id
  assert.equal((await first.request('/complaints', 'POST', { description: 'Different request' }, header)).status, 409)
  assert.equal((await second.request(complaint)).status, 404)
  assert.equal((await second.request(complaint + '/cancel', 'POST')).status, 404)
  assert.equal((await first.request(complaint, 'PATCH', { status: 'Completed' })).status, 403)
  assert.equal((await admin.request(complaint, 'PATCH', { status: 'Completed' })).status, 409)
  const technician = await admin.request('/admin/technicians', 'POST', { name: 'Test Technician', mobile: '+919888888888', specialization: 'Wiring', experience: 3, active: true, availability: 'Available' })
  assert.equal(technician.status, 201)
  assert.equal((await admin.request(complaint, 'PATCH', { technician: technician.data._id, note: 'Internal note' })).status, 204)
  const assigned = await first.request(complaint)
  assert.equal(assigned.data.status, 'Assigned')
  assert.equal(assigned.data.technician.name, 'Test Technician')
  assert.equal(assigned.data.internalNotes, undefined)
  assert.equal((await first.request('/customer/notifications')).data.total, 1)
  assert.equal((await admin.request(complaint, 'PATCH', { status: 'In Progress' })).status, 204)
  assert.equal((await first.request(complaint + '/cancel', 'POST')).status, 409)
  assert.equal((await admin.request(complaint, 'PATCH', { status: 'Completed', completionRemarks: 'Resolved' })).status, 204)
  assert.equal((await first.request(complaint + '/review', 'POST', { rating: 5, text: 'Integration fixture', publishConsent: true })).status, 201)
  assert.equal((await first.request(complaint + '/review', 'POST', { rating: 5 })).status, 409)
  const image = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'white' } }).png().toBuffer()
  function attachment(bytes) {
    const form = new FormData()
    form.set('payload', JSON.stringify({ description: 'Attachment test' }))
    form.append('images', new Blob([bytes], { type: 'image/png' }), 'test.png')
    return form
  }
  const badImage = await first.request('/complaints', 'POST', attachment('not really an image'), { 'Idempotency-Key': randomUUID() })
  assert.equal(badImage.status, 400)
  const withImage = await first.request('/complaints', 'POST', attachment(image), { 'Idempotency-Key': randomUUID() })
  assert.equal(withImage.status, 201)
  const imagePath = '/complaints/' + withImage.data._id + '/images/0'
  assert.equal((await first.request(imagePath)).status, 200)
  assert.equal((await second.request(imagePath)).status, 404)

  const email = register('first').email
  assert.equal((await first.request('/auth/forgot', 'POST', { email })).status, 200)
  const reset = { token: resetLinks.get(email), password: 'new strong test password' }
  assert.match(reset.token, /^[a-f0-9]{64}$/)
  const resetClient = client()
  assert.equal((await resetClient.request('/auth/reset', 'POST', reset)).status, 204)
  assert.equal((await resetClient.request('/auth/reset', 'POST', reset)).status, 400)
  assert.equal((await first.request('/auth/me')).status, 401)
  assert.equal((await first.request('/auth/refresh', 'POST')).status, 401)
  assert.equal((await first.request('/auth/login', 'POST', { email, password })).status, 401)
  assert.equal((await first.request('/auth/login', 'POST', { email, password: reset.password })).status, 200)
  assert.equal((await first.request('/auth/logout', 'POST')).status, 204)
  assert.equal((await first.request('/auth/me')).status, 401)

  assert.equal((await second.request('/admin/products')).status, 403)
  const productForm = new FormData()
  productForm.set('payload', JSON.stringify({ name: 'Test Stabilizer ' + run.slice(0, 6), category: 'Power Backup', brand: 'V-Guard', price: 2999, description: 'Voltage stabilizer for home appliances.', inStock: true, active: true }))
  productForm.append('image', new Blob([image], { type: 'image/png' }), 'product.png')
  const createdProduct = await admin.request('/admin/products', 'POST', productForm)
  assert.equal(createdProduct.status, 201)
  assert.equal(createdProduct.data.hasImage, true)
  assert.equal((await second.request('/products/' + createdProduct.data._id + '/image')).status, 200)
  const pub = await second.request('/public')
  assert.ok(pub.data.products.some(p => p._id === createdProduct.data._id))
  const updatedProduct = await admin.request('/admin/products/' + createdProduct.data._id, 'PATCH', { name: createdProduct.data.name, category: 'Power Backup', brand: 'V-Guard', price: 3199, description: 'Updated stabilizer.', inStock: false, active: true })
  assert.equal(updatedProduct.status, 200)
  assert.equal(updatedProduct.data.price, 3199)
  assert.equal((await admin.request('/admin/products/' + createdProduct.data._id, 'DELETE')).status, 204)
  assert.equal((await admin.request('/admin/products/' + createdProduct.data._id, 'DELETE')).status, 404)

  const serviceForm = new FormData()
  serviceForm.set('payload', JSON.stringify({ name: 'Test Inverter Service ' + run.slice(0, 6), category: 'Power Backup', price: 350, description: 'UPS and battery check.', active: true }))
  serviceForm.append('image', new Blob([image], { type: 'image/png' }), 'service.png')
  const createdService = await admin.request('/admin/services', 'POST', serviceForm)
  assert.equal(createdService.status, 201)
  assert.equal(createdService.data.hasImage, true)
  assert.equal((await second.request('/services/' + createdService.data._id + '/image')).status, 200)
  const updatedService = await admin.request('/admin/services/' + createdService.data._id, 'PATCH', { name: createdService.data.name, category: 'Power Backup', price: 450, description: 'Updated UPS check.', active: true })
  assert.equal(updatedService.status, 200)
  assert.equal(updatedService.data.price, 450)
  assert.equal((await admin.request('/admin/services/' + createdService.data._id, 'DELETE')).status, 204)
  const generalService = (await admin.request('/admin/services')).data.items.find(item => item.slug === 'general')
  assert.equal((await admin.request('/admin/services/' + generalService._id, 'DELETE')).status, 422)

  // Isolated per-tab sessions (X-Tab-Session: 1)
  const tab1Login = await first.request('/auth/login', 'POST', { email, password: reset.password }, { 'X-Tab-Session': '1' })
  assert.equal(tab1Login.status, 200)
  assert.ok(tab1Login.data.accessToken && tab1Login.data.refreshToken)
  assert.ok(tab1Login.data.sessionExpiresAt > Date.now() && tab1Login.data.accessExpiresAt > Date.now())
  assert.equal(tab1Login.cookies.length, 0)

  const tab2Login = await first.request('/auth/login', 'POST', { email: adminEmail, password }, { 'X-Tab-Session': '1' })
  assert.equal(tab2Login.status, 200)
  assert.equal(tab2Login.data.role, 'admin')

  // Fresh tab with X-Tab-Session: 1 and no Bearer does not inherit cookies
  assert.equal((await first.request('/auth/me', 'GET', undefined, { 'X-Tab-Session': '1' })).status, 401)
  // Tab 1 remains customer while Tab 2 remains admin
  assert.equal((await first.request('/auth/me', 'GET', undefined, { 'X-Tab-Session': '1', Authorization: 'Bearer ' + tab1Login.data.accessToken })).data.role, 'customer')
  assert.equal((await first.request('/auth/me', 'GET', undefined, { 'X-Tab-Session': '1', Authorization: 'Bearer ' + tab2Login.data.accessToken })).data.role, 'admin')

  // Tab 1 refreshes independently; Tab 2 logout does not revoke Tab 1
  const tab1Refresh = await first.request('/auth/refresh', 'POST', { refreshToken: tab1Login.data.refreshToken }, { 'X-Tab-Session': '1' })
  assert.equal(tab1Refresh.status, 200)
  assert.equal((await first.request('/auth/refresh', 'POST', { refreshToken: tab1Login.data.refreshToken }, { 'X-Tab-Session': '1' })).status, 401)
  assert.equal((await first.request('/auth/logout', 'POST', { refreshToken: tab2Login.data.refreshToken }, { 'X-Tab-Session': '1' })).status, 204)
  assert.equal((await first.request('/auth/refresh', 'POST', { refreshToken: tab2Login.data.refreshToken }, { 'X-Tab-Session': '1' })).status, 401)
  assert.equal((await first.request('/auth/me', 'GET', undefined, { 'X-Tab-Session': '1', Authorization: 'Bearer ' + tab1Refresh.data.accessToken })).status, 200)
})
