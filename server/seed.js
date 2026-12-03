import mongoose from 'mongoose'
import bcrypt from 'bcrypt'
import { config } from './config/index.js'
import { database } from './config/database.js'
import { Product, Service, User, catalog, equipmentCatalog } from './models/index.js'
import { email, password } from './validators/index.js'
const cfg = config()
try {
  await database(cfg.mongo)
  for (const [slug, name, category, price, description, imageUrl] of catalog) {
    await Service.updateOne({ slug }, { $setOnInsert: { name, category, price, description, imageUrl, hasImage: false, active: true } }, { upsert: true })
    await Service.updateOne({ slug, hasImage: { $ne: true }, $or: [{ imageUrl: { $exists: false } }, { imageUrl: '' }] }, { $set: { category, price, imageUrl } })
  }
  for (const [slug, name, category, brand, price, description, imageUrl] of equipmentCatalog) {
    await Product.updateOne({ slug }, { $setOnInsert: { name, category, brand, price, description, imageUrl, hasImage: false, inStock: true, active: true } }, { upsert: true })
  }
  if (process.argv.includes('--admin')) {
    const address = email.parse(process.env.ADMIN_EMAIL)
    const secret = password.parse(process.env.ADMIN_PASSWORD)
    if (await User.exists({ email: address })) throw new Error('That email is already registered.')
    await User.create({ name: 'Administrator', email: address, password: await bcrypt.hash(secret, 12), role: 'admin' })
    console.log('Administrator created.')
  }
  console.log('Service catalog initialized.')
} finally { await mongoose.disconnect() }
