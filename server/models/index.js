import mongoose from 'mongoose'
const { Schema, model } = mongoose
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name })
const create = (name, fields, indexes = []) => {
  const schema = new Schema(fields, { timestamps: true, optimisticConcurrency: true })
  for (const [keys, options] of indexes) schema.index(keys, options)
  return model(name, schema)
}
export const statuses = ['Pending', 'Assigned', 'In Progress', 'Completed', 'Cancelled']
export const priorities = ['Normal', 'High', 'Urgent']
export const User = create('User', {
  name: String, email: { type: String, unique: true }, mobile: String,
  password: { type: String, select: false }, role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  active: { type: Boolean, default: true }, defaultAddress: ref('Address'),
  sessionVersion: { type: Number, default: 0 },
  resetHash: { type: String, select: false, index: true }, resetUntil: { type: Date, select: false },
})
export const Address = create('Address', { customer: { ...ref('User'), index: true }, label: String, line: String, city: String, postalCode: String })
export const Technician = create('Technician', {
  name: String, mobile: String, specialization: String, experience: Number,
  availability: { type: String, enum: ['Available', 'Busy', 'Unavailable'], default: 'Available' },
  active: { type: Boolean, default: true },
})
export const Service = create('Service', { slug: { type: String, unique: true }, name: String, description: String, active: { type: Boolean, default: true } })
export const Complaint = create('Complaint', {
  reference: { type: String, unique: true }, customer: ref('User'), service: ref('Service'), serviceName: String,
  contact: { name: String, mobile: String }, address: { line: String, city: String, postalCode: String },
  description: String, technician: ref('Technician'), priority: { type: String, enum: priorities, default: 'Normal' },
  status: { type: String, enum: statuses, default: 'Pending' }, completionRemarks: String,
  history: [{ status: String, label: String, notifyPending: Boolean, at: { type: Date, default: Date.now } }],
  internalNotes: [{ text: String, at: { type: Date, default: Date.now } }],
  images: [{ type: Buffer, select: false }],
  idempotencyKey: String, requestHash: String,
}, [[{ customer: 1, idempotencyKey: 1 }, { unique: true }], [{ customer: 1, createdAt: -1 }], [{ status: 1, createdAt: -1 }], [{ technician: 1, status: 1 }], [{ customer: 1, 'history.notifyPending': 1 }]])
export const Review = create('Review', {
  complaint: { ...ref('Complaint'), unique: true }, customer: ref('User'), rating: Number, text: String,
  publishConsent: Boolean, published: { type: Boolean, default: false },
})
export const Notification = create('Notification', {
  customer: ref('User'), complaint: ref('Complaint'), eventId: { type: Schema.Types.ObjectId, unique: true, sparse: true }, message: String, read: { type: Boolean, default: false },
}, [[{ customer: 1, createdAt: -1 }]])
export const RefreshToken = create('RefreshToken', {
  user: { ...ref('User'), index: true }, hash: { type: String, unique: true },
  expires: { type: Date, expires: 0 }, sessionVersion: Number,
})
export const Business = create('Business', {
  key: { type: String, unique: true }, phone: String, email: String, address: String, hours: String,
  about: String, headline: String, intro: String,
})
export const catalog = [
  ['general', 'General electrical assistance', 'Get help identifying and resolving an electrical issue.'],
  ['wiring', 'Wiring & rewiring', 'New installations, upgrades and replacement wiring.'],
  ['repairs', 'Electrical repairs', 'Troubleshoot power issues, switches and outlets.'],
  ['lighting', 'Lighting installation', 'Indoor and outdoor lighting installation and upgrades.'],
  ['safety', 'Safety inspections', 'Identify electrical issues before they become bigger problems.'],
]
