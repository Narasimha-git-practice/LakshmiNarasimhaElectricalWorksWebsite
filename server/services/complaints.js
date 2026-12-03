import { statuses, priorities } from '../models/index.js'
import { z } from 'zod'
import sharp from 'sharp'
import { fail } from '../utils/http.js'
import { address, mobile, objectId, text } from '../validators/index.js'
export const booking = z.object({
  service: z.union([objectId, z.literal('general')]).default('general'),
  addressId: objectId.optional(), address: address.optional(),
  name: text(100).optional(), mobile: mobile.optional(), description: text(2000, 0).default(''),
})
export const update = z.object({
  status: z.enum(statuses).optional(), priority: z.enum(priorities).optional(),
  technician: objectId.optional(), note: text(2000).optional(), completionRemarks: text(2000).optional(),
}).refine((value) => Object.keys(value).length > 0)
export const transitions = {
  Pending: ['Assigned', 'Cancelled'],
  Assigned: ['In Progress', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
}
export const customerCanCancel = (status) => ['Pending', 'Assigned'].includes(status)
export async function normalizeImage(buffer, max = 1400) {
  try {
    const image = sharp(buffer, { limitInputPixels: 16000000 })
    const { format } = await image.metadata()
    if (!['jpeg', 'png', 'webp'].includes(format)) throw new Error()
    return await image.rotate().resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()
  } catch { return fail(400, 'Use valid JPEG, PNG or WebP images up to 16 megapixels.') }
}
export async function normalizeImages(files) {
  return Promise.all(files.map(file => normalizeImage(file.buffer)))
}
