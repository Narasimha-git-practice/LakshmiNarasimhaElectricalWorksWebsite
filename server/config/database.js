import mongoose from 'mongoose'
import * as models from '../models/index.js'
export async function database(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, sanitizeFilter: false })
  await Promise.all(Object.values(models).filter(model => typeof model.init === 'function').map(model => model.init()))
}
