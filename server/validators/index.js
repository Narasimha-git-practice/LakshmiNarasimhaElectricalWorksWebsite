import { z } from 'zod'
export const text = (max, min = 1) => z.string().trim().min(min).max(max)
export const email = z.email().max(254).transform((value) => value.toLowerCase())
export const mobile = text(22).regex(/^\+?[0-9][0-9 ()-]{6,20}$/, 'Enter a valid mobile number.').refine(value => {
  const digits = value.replace(/\D/g, '').length
  return digits >= 7 && digits <= 15
}, 'Enter a valid mobile number.')
export const password = z.string().min(12).refine((value) => Buffer.byteLength(value) <= 72, 'Password must fit within 72 bytes.')
export const profile = z.object({ name: text(100), mobile })
export const address = z.object({ label: text(40).default('Home'), line: text(240), city: text(100), postalCode: text(15) })
export const objectId = z.string().regex(/^[0-9a-f]{24}$/i)
export const parse = (schema, data) => schema.parse(data)
