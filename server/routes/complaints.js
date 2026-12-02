import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import multer from 'multer'
import { protect } from '../middleware/security.js'
import * as controller from '../controllers/complaints.js'
export function complaintRoutes(cfg) {
  const router = Router()
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 3, fields: 1, fieldSize: 10000, parts: 5 } })
  router.get('/', protect(cfg), controller.listComplaints)
  router.post('/', protect(cfg, 'customer'), rateLimit({ windowMs: 60000, limit: 30 }), upload.array('images', 3), controller.createComplaint)
  router.get('/:id', protect(cfg), controller.details)
  router.get('/:id/images/:index', protect(cfg), controller.image)
  router.post('/:id/cancel', protect(cfg, 'customer'), controller.cancel)
  router.post('/:id/review', protect(cfg, 'customer'), controller.review)
  router.patch('/:id', protect(cfg, 'admin'), controller.manage)
  return router
}
