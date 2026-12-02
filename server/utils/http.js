import { createHash, randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
export const fail = (status, message) => { throw new HttpError(status, message) }
export const hash = (value) => createHash('sha256').update(value).digest('hex')
export const token = (length = 32) => randomBytes(length).toString('hex')
export function id(value) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) fail(400, 'Invalid record identifier.')
  return value
}
export async function paginate(model, filter, query, decorate = (cursor) => cursor) {
  const page = Math.max(1, Math.min(10000, parseInt(query.page, 10) || 1))
  const limit = Math.max(1, Math.min(50, parseInt(query.limit, 10) || 20))
  const [items, total] = await Promise.all([
    decorate(model.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit)).lean(),
    model.countDocuments(filter),
  ])
  return { items, total, page, limit }
}
