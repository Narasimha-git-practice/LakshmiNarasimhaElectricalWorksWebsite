import mongoose from 'mongoose'
import { createApp } from './app.js'
import { config } from './config/index.js'
import { database } from './config/database.js'
const settings = config()
await database(settings.mongo)
const server = createApp(settings).listen(settings.port, settings.production ? '0.0.0.0' : '127.0.0.1', () => console.log(`LNEW API listening on port ${settings.port}`))
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { await mongoose.disconnect(); process.exit(0) }))
