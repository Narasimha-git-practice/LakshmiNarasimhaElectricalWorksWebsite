import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { ZodError } from 'zod'
import mongoose from 'mongoose'
import { fileURLToPath } from 'node:url'
import { authRoutes } from './routes/auth.js'
import { customerRoutes } from './routes/customer.js'
import { complaintRoutes } from './routes/complaints.js'
import { adminRoutes } from './routes/admin.js'
import { csrf } from './middleware/security.js'
import { Business, Product, Review, Service } from './models/index.js'
import { HttpError, fail, id } from './utils/http.js'
const dist = fileURLToPath(new URL('../client/dist/', import.meta.url))
export function createApp(cfg) {
  const app = express()
  if (cfg.proxy) app.set('trust proxy', cfg.proxy)
  app.disable('x-powered-by')
  app.use(helmet({ strictTransportSecurity: cfg.production ? undefined : false, contentSecurityPolicy: { directives: { imgSrc: ["'self'", 'data:', 'blob:'], upgradeInsecureRequests: cfg.production ? [] : null } } }))
  app.use('/api', cors({ origin: cfg.origins || cfg.origin, credentials: true }))
  app.use('/api', rateLimit({ windowMs: 60000, limit: 240, message: { message: 'Too many requests. Try again shortly.' } }))
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  app.use('/api', csrf(cfg), express.json({ limit: '32kb' }), cookieParser())
  app.get('/api/health', (_req, res) => res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({ database: mongoose.connection.readyState === 1 ? 'connected' : 'unavailable' }))
  app.get('/api/public', async (_req, res) => {
    const [services, products, business, reviews] = await Promise.all([
      Service.find({ active: true }).select('slug name category price description imageUrl hasImage updatedAt').sort('createdAt').limit(100).lean(),
      Product.find({ active: true }).select('slug name category brand price description imageUrl hasImage inStock updatedAt').sort('createdAt').limit(100).lean(),
      Business.findOne({ key: 'website' }).select('phone email address hours about headline intro').lean(),
      Review.find({ published: true, publishConsent: true }).select('rating text').sort({ createdAt: -1 }).limit(6).lean(),
    ])
    res.json({ services, products, business, reviews })
  })
  const serveImage = (Model) => async (req, res) => {
    const record = await Model.findById(id(req.params.id)).select('image')
    if (!record?.image) fail(404, 'Image not found.')
    res.set('Cross-Origin-Resource-Policy', 'cross-origin')
    res.set('Cache-Control', 'public, max-age=300')
    res.type('jpeg').send(record.image)
  }
  app.get('/api/products/:id/image', serveImage(Product))
  app.get('/api/services/:id/image', serveImage(Service))
  app.use('/api/auth', authRoutes(cfg))
  app.use('/api/customer', customerRoutes(cfg))
  app.use('/api/complaints', complaintRoutes(cfg))
  app.use('/api/admin', adminRoutes(cfg))
  app.use('/api', (_req, res) => res.status(404).json({ message: 'Endpoint not found.' }))
  app.use(express.static(dist, { index: false }))
  app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: dist }))
  app.use((error, _req, res, _next) => {
    if (error instanceof HttpError) return res.status(error.status).json({ message: error.message })
    if (error instanceof ZodError) {
      const first = error.issues[0]
      return res.status(422).json({ message: `${first.path.join('.') || 'Input'}: ${first.message}` })
    }
    if (error.code === 11000 || error.name === 'VersionError') return res.status(409).json({ message: 'This record already exists or has changed. Refresh and try again.' })
    if (error.name === 'MulterError') return res.status(400).json({ message: 'Upload up to three images of 3 MB each.' })
    if (error.status === 413 || error.status === 400) return res.status(error.status).json({ message: 'Request body is invalid or too large.' })
    if (error.status === 404) return res.status(404).json({ message: 'Page not found.' })
    console.error('Unexpected request failure', error.name)
    res.status(500).json({ message: 'Something went wrong. Please try again.' })
  })
  return app
}
