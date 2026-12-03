import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { Business, Complaint, Product, RefreshToken, Review, Service, Technician, User } from '../models/index.js'
import { protect } from '../middleware/security.js'
import { normalizeImage } from '../services/complaints.js'
import { fail, id, paginate, token } from '../utils/http.js'
import { email, mobile, text } from '../validators/index.js'
const techSchema = z.object({
  name: text(100), mobile, specialization: text(120), experience: z.number().int().min(0).max(80),
  availability: z.enum(['Available', 'Busy', 'Unavailable']), active: z.boolean(),
})
const serviceSchema = z.object({ name: text(100), description: text(500), active: z.boolean() })
const productSchema = z.object({
  name: text(100),
  category: text(60).default('Home Care'),
  brand: text(120, 0).default(''),
  price: z.coerce.number().min(0).max(10000000).default(0),
  description: text(500),
  imageUrl: z.string().trim().max(300).refine(v => !v || v.startsWith('/products/'), 'Use an uploaded image or local product path.').optional().default(''),
  inStock: z.boolean().default(true),
  active: z.boolean().default(true),
  removeImage: z.boolean().optional(),
})
const productUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1, fields: 1, fieldSize: 10000, parts: 3 } })
function parseProductBody(req) {
  let input = req.body
  if (req.is('multipart/form-data')) {
    try { input = JSON.parse(req.body.payload) } catch { fail(400, 'Product details could not be read.') }
  }
  return productSchema.parse(input)
}
const blankEmail = z.union([email, z.literal('')])
const businessSchema = z.object({
  phone: z.union([mobile, z.literal('')]), email: blankEmail, address: text(350, 0), hours: text(150, 0),
  about: text(2500, 0), headline: text(90, 0), intro: text(400, 0),
})
export function adminRoutes(cfg) {
  const router = Router()
  router.use(protect(cfg, 'admin'))
  router.get('/summary', async (_req, res) => {
    const [customers, technicians, grouped] = await Promise.all([
      User.countDocuments({ role: 'customer' }), Technician.countDocuments(), Complaint.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ])
    res.json({ customers, technicians, complaints: grouped.reduce((total, row) => total + row.count, 0), statuses: Object.fromEntries(grouped.map(row => [row._id, row.count])) })
  })
  router.get('/technicians', async (req, res) => {
    const result = await paginate(Technician, req.query.assignable === 'true' ? { active: true, availability: { $ne: 'Unavailable' } } : {}, req.query)
    const grouped = await Complaint.aggregate([
      { $match: { technician: { $in: result.items.map(tech => tech._id) }, status: { $in: ['Assigned', 'In Progress', 'Completed'] } } },
      { $group: { _id: '$technician', activeComplaints: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 0, 1] } }, completedServices: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } } } },
    ])
    const counts = new Map(grouped.map(({ _id, ...count }) => [String(_id), count]))
    result.items = result.items.map(tech => ({ ...tech, activeComplaints: 0, completedServices: 0, ...counts.get(String(tech._id)) }))
    res.json(result)
  })
  router.post('/technicians', async (req, res) => res.status(201).json(await Technician.create(techSchema.parse(req.body))))
  router.patch('/technicians/:id', async (req, res) => {
    const tech = await Technician.findByIdAndUpdate(id(req.params.id), techSchema.parse(req.body), { returnDocument: 'after', runValidators: true })
    if (!tech) fail(404, 'Technician not found.')
    res.json(tech)
  })
  router.get('/customers', async (req, res) => res.json(await paginate(User, { role: 'customer' }, req.query, cursor => cursor.select('name email mobile active'))))
  router.patch('/customers/:id', async (req, res) => {
    const data = z.object({ name: text(100), mobile, active: z.boolean() }).parse(req.body)
    const user = await User.findOne({ _id: id(req.params.id), role: 'customer' })
    if (!user) fail(404, 'Customer not found.')
    const oldVersion = user.sessionVersion
    if (user.active && !data.active) user.sessionVersion++
    Object.assign(user, data)
    await user.save()
    if (oldVersion !== user.sessionVersion) await RefreshToken.deleteMany({ user: user.id, sessionVersion: oldVersion })
    res.json({ _id: user.id, ...data })
  })
  router.get('/services', async (req, res) => res.json(await paginate(Service, {}, req.query)))
  router.post('/services', async (req, res) => {
    const data = serviceSchema.parse(req.body)
    const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (!slug) fail(422, 'Include a letter or digit in the service name.')
    res.status(201).json(await Service.create({ ...data, slug }))
  })
  router.patch('/services/:id', async (req, res) => {
    const data = serviceSchema.parse(req.body)
    const service = await Service.findById(id(req.params.id))
    if (!service) fail(404, 'Service not found.')
    if (service.slug === 'general' && !data.active) fail(422, 'Keep general assistance enabled for quick booking.')
    Object.assign(service, data)
    await service.save()
    res.json(service)
  })
  router.get('/products', async (req, res) => res.json(await paginate(Product, {}, req.query)))
  router.post('/products', productUpload.single('image'), async (req, res) => {
    const data = parseProductBody(req)
    const baseSlug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (!baseSlug) fail(422, 'Include a letter or digit in the product name.')
    const slug = (await Product.exists({ slug: baseSlug })) ? `${baseSlug}-${token(3)}` : baseSlug
    const image = req.file ? await normalizeImage(req.file.buffer, 1000) : undefined
    const product = await Product.create({ ...data, slug, ...(image ? { image, hasImage: true, imageUrl: '' } : {}) })
    const clean = product.toObject()
    delete clean.image
    res.status(201).json(clean)
  })
  router.patch('/products/:id', productUpload.single('image'), async (req, res) => {
    const data = parseProductBody(req)
    const product = await Product.findById(id(req.params.id))
    if (!product) fail(404, 'Product not found.')
    const { removeImage, ...fields } = data
    Object.assign(product, fields)
    if (req.file) {
      product.image = await normalizeImage(req.file.buffer, 1000)
      product.hasImage = true
      product.imageUrl = ''
    } else if (removeImage) {
      product.image = undefined
      product.hasImage = false
    }
    await product.save()
    const clean = product.toObject()
    delete clean.image
    res.json(clean)
  })
  router.delete('/products/:id', async (req, res) => {
    const deleted = await Product.findByIdAndDelete(id(req.params.id))
    if (!deleted) fail(404, 'Product not found.')
    res.sendStatus(204)
  })
  router.get('/reviews', async (req, res) => res.json(await paginate(Review, {}, req.query, cursor => cursor.populate('complaint', 'reference').populate('customer', 'name'))))
  router.patch('/reviews/:id', async (req, res) => {
    const { published } = z.object({ published: z.boolean() }).parse(req.body)
    const review = await Review.findById(id(req.params.id))
    if (!review) fail(404, 'Feedback not found.')
    if (published && (!review.publishConsent || !review.text)) fail(422, 'Only written feedback with customer consent can be published.')
    review.published = published
    await review.save()
    res.json(review)
  })
  router.get('/business', async (_req, res) => res.json(await Business.findOne({ key: 'website' }) || {}))
  router.put('/business', async (req, res) => {
    const data = businessSchema.parse(req.body)
    res.json(await Business.findOneAndUpdate({ key: 'website' }, data, { upsert: true, returnDocument: 'after' }))
  })
  return router
}
