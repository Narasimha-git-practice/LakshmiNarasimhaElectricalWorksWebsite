import { Address, Complaint, Review, Service, Technician, User, statuses } from '../models/index.js'
import { fail, hash, id, paginate, token } from '../utils/http.js'
import { booking, customerCanCancel, normalizeImages, transitions, update } from '../services/complaints.js'
import { deliverComplaintEvents } from '../services/notifications.js'
import { z } from 'zod'
import { text } from '../validators/index.js'
const privateFields = '-images -requestHash -idempotencyKey -history.notifyPending'
const decorate = (cursor, admin) => {
  cursor.select(`${privateFields} ${admin ? '' : '-internalNotes'}`).populate('technician', 'name mobile specialization')
  if (admin) cursor.populate('customer', 'name email mobile')
  return cursor
}
export async function createComplaint(req, res) {
  const key = req.get('idempotency-key')
  if (!key || !/^[a-zA-Z0-9-]{16,80}$/.test(key)) fail(400, 'A valid Idempotency-Key header is required.')
  let input = req.body
  if (req.is('multipart/form-data')) {
    try { input = JSON.parse(req.body.payload) } catch { fail(400, 'Complaint details could not be read.') }
  }
  const data = booking.parse(input)
  const requestHash = hash(JSON.stringify([data, (req.files || []).map(file => hash(file.buffer))]))
  const filter = { customer: req.user.id, idempotencyKey: key }
  const send = (record, replay = false) => {
    if (record.requestHash !== requestHash) fail(409, 'This booking key was already used for a different request.')
    res.status(replay ? 200 : 201).json({ _id: record.id, reference: record.reference, status: record.status })
  }
  const previous = await Complaint.findOne(filter)
  if (previous) return send(previous, true)
  const selected = data.addressId || req.user.defaultAddress
  const address = data.address || (selected && await Address.findOne({ _id: selected, customer: req.user.id }))
  const contact = { name: data.name || req.user.name, mobile: data.mobile || req.user.mobile }
  if (!address || !contact.name || !contact.mobile) fail(422, 'Enter your name, mobile number and service address.')
  const service = await Service.findOne(data.service === 'general' ? { slug: 'general', active: true } : { _id: data.service, active: true })
  if (!service) fail(422, 'Choose an available service.')
  const images = await normalizeImages(req.files || [])
  try {
    const record = await Complaint.create({
      ...filter, requestHash, reference: 'LNEW-' + token(7).toUpperCase(),
      contact, address: { line: address.line, city: address.city, postalCode: address.postalCode },
      service: service.id, serviceName: service.name, description: data.description, images,
      history: [{ status: 'Pending', label: 'Request received' }],
    })
    send(record)
  } catch (error) {
    if (error.code !== 11000) throw error
    const record = await Complaint.findOne(filter)
    if (!record) throw error
    send(record, true)
  }
}
function literalSearch(value) {
  const escaped = value.trim().slice(0, 100).replace(/[.*+?^$${}()|[\]\\]/g, '\\$&')
  return new RegExp(escaped, 'i')
}
export async function listComplaints(req, res) {
  const admin = req.user.role === 'admin'
  const { status, technician, customer, from, to, q, technicianName } = req.query
  const filter = admin ? {} : { customer: req.user.id }
  if (statuses.includes(status)) filter.status = status
  if (admin && technician) filter.technician = id(technician)
  if (admin && customer) filter.customer = id(customer)
  if (admin && (from || to)) {
    filter.createdAt = {}
    for (const [value, operator] of [[from, '$gte'], [to, '$lte']]) {
      if (!value) continue
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(400, 'Enter a valid date.')
      const date = new Date(value + (operator === '$lte' ? 'T23:59:59.999Z' : 'T00:00:00.000Z'))
      if (Number.isNaN(+date)) fail(400, 'Enter a valid date.')
      filter.createdAt[operator] = date
    }
  }
  if (admin && typeof technicianName === 'string' && technicianName.trim()) {
    const tech = await Technician.find({ name: literalSearch(technicianName) }).select('_id')
    const matches = tech.map(item => item._id)
    filter.technician = filter.technician ? { $eq: filter.technician, $in: matches } : { $in: matches }
  }
  if (admin && typeof q === 'string' && q.trim()) {
    const search = literalSearch(q)
    const customers = await User.find({ role: 'customer', $or: [{ name: search }, { email: search }] }).select('_id').limit(100)
    filter.$or = [{ reference: search }, { 'contact.name': search }, { customer: { $in: customers.map(item => item._id) } }]
  }
  res.json(await paginate(Complaint, filter, req.query, cursor => decorate(cursor, admin)))
}
function ownership(req) {
  const filter = { _id: id(req.params.id) }
  if (req.user.role !== 'admin') filter.customer = req.user.id
  return filter
}
export async function details(req, res) {
  const filter = ownership(req)
  const complaint = await decorate(Complaint.findOne(filter), req.user.role === 'admin').lean()
  if (!complaint) fail(404, 'Service request not found.')
  const [images, review] = await Promise.all([
    Complaint.aggregate([{ $match: { _id: complaint._id } }, { $project: { count: { $size: { $ifNull: ['$images', []] } } } }]),
    Review.findOne({ complaint: complaint._id }).select('rating text').lean(),
  ])
  res.json({ ...complaint, imageCount: images[0]?.count || 0, review })
}
export async function image(req, res) {
  const index = z.coerce.number().int().min(0).max(2).parse(req.params.index)
  const complaint = await Complaint.findOne(ownership(req)).select('images')
  if (!complaint?.images[index]) fail(404, 'Image not found.')
  res.type('jpeg').send(complaint.images[index])
}
export async function cancel(req, res) {
  const record = await Complaint.findOne(ownership(req))
  if (!record) fail(404, 'Service request not found.')
  if (!customerCanCancel(record.status)) fail(409, 'This service request can no longer be cancelled.')
  record.status = 'Cancelled'
  record.history.push({ status: record.status, label: 'Cancelled by customer' })
  await record.save()
  res.sendStatus(204)
}
export async function manage(req, res) {
  const data = update.parse(req.body)
  const record = await Complaint.findById(id(req.params.id))
  if (!record) fail(404, 'Service request not found.')
  const changedTech = data.technician && data.technician !== String(record.technician)
  let message
  if (changedTech) {
    if (!transitions[record.status].length || data.status === 'Cancelled') fail(409, 'A closed request cannot be assigned.')
    const technician = await Technician.findOne({ _id: data.technician, active: true, availability: { $ne: 'Unavailable' } })
    if (!technician) fail(422, 'Select an active technician who can take assignments.')
    record.technician = technician.id
    if (record.status === 'Pending' && (!data.status || data.status === 'Pending')) data.status = 'Assigned'
    message = `Technician assigned: ${technician.name}`
  }
  if (data.status && data.status !== record.status) {
    if (!transitions[record.status].includes(data.status)) fail(409, 'That status change is not allowed.')
    if (data.status === 'Assigned' && !record.technician) fail(422, 'Select a technician first.')
    record.status = data.status
    message = message ? `${message} · ${record.status}` : `Status updated to ${record.status}`
  }
  if (message) record.history.push({ status: record.status, label: message, notifyPending: true })
  if (data.priority) record.priority = data.priority
  if (data.note) record.internalNotes.push({ text: data.note })
  if (data.completionRemarks) {
    if (record.status !== 'Completed') fail(422, 'Completion remarks require a completed request.')
    record.completionRemarks = data.completionRemarks
  }
  await record.save()
  if (message) await deliverComplaintEvents(record).catch(() => console.error('Complaint notification delivery deferred'))
  res.sendStatus(204)
}
export async function review(req, res) {
  const data = z.object({ rating: z.number().int().min(1).max(5), text: text(1000, 0).default(''), publishConsent: z.boolean().default(false) }).parse(req.body)
  const complaint = await Complaint.findOne({ ...ownership(req), status: 'Completed' })
  if (!complaint) fail(404, 'Completed service request not found.')
  const review = await Review.create({ ...data, complaint: complaint.id, customer: req.user.id })
  res.status(201).json({ rating: review.rating, text: review.text })
}
