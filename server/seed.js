import mongoose from 'mongoose'
import bcrypt from 'bcrypt'
import { config } from './config/index.js'
import { database } from './config/database.js'
import { Service, User, catalog } from './models/index.js'
import { email, password } from './validators/index.js'
const cfg = config()
try {
  await database(cfg.mongo)
  for (const [slug, name, description] of catalog) await Service.updateOne({ slug }, { $setOnInsert: { name, description, active: true } }, { upsert: true })
  if (process.argv.includes('--admin')) {
    const address = email.parse(process.env.ADMIN_EMAIL)
    const secret = password.parse(process.env.ADMIN_PASSWORD)
    if (await User.exists({ email: address })) throw new Error('That email is already registered.')
    await User.create({ name: 'Administrator', email: address, password: await bcrypt.hash(secret, 12), role: 'admin' })
    console.log('Administrator created.')
  }
  console.log('Service catalog initialized.')
} finally { await mongoose.disconnect() }
