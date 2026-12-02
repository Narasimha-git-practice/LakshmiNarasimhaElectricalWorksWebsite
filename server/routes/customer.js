import { Router } from 'express'
import { Address, Notification } from '../models/index.js'
import { deliverCustomerEvents } from '../services/notifications.js'
import { publicUser } from '../services/accounts.js'
import { protect } from '../middleware/security.js'
import { fail, id, paginate } from '../utils/http.js'
import { address, profile } from '../validators/index.js'
export function customerRoutes(cfg) {
  const router = Router()
  router.use(protect(cfg, 'customer'))
  router.patch('/profile', async (req, res) => {
    Object.assign(req.user, profile.parse(req.body))
    await req.user.save()
    res.json(publicUser(req.user))
  })
  router.get('/addresses', async (req, res) => {
    const items = await Address.find({ customer: req.user.id }).sort('createdAt')
    res.json({ items, defaultAddress: req.user.defaultAddress })
  })
  router.post('/addresses', async (req, res) => {
    if (await Address.countDocuments({ customer: req.user.id }) >= 20) fail(422, 'You can save up to 20 addresses.')
    const entry = await Address.create({ ...address.parse(req.body), customer: req.user.id })
    if (!req.user.defaultAddress) await req.user.constructor.updateOne({ _id: req.user.id, defaultAddress: null }, { defaultAddress: entry.id })
    res.status(201).json(entry)
  })
  async function ownedAddress(req) {
    const item = await Address.findOne({ _id: id(req.params.id), customer: req.user.id })
    if (!item) fail(404, 'Address not found.')
    return item
  }
  router.patch('/addresses/:id', async (req, res) => {
    const item = await ownedAddress(req)
    Object.assign(item, address.parse(req.body))
    await item.save()
    res.json(item)
  })
  router.post('/addresses/:id/default', async (req, res) => {
    req.user.defaultAddress = (await ownedAddress(req)).id
    await req.user.save()
    res.sendStatus(204)
  })
  router.delete('/addresses/:id', async (req, res) => {
    const item = await ownedAddress(req)
    await item.deleteOne()
    await req.user.constructor.updateOne({ _id: req.user.id, defaultAddress: item.id }, { $unset: { defaultAddress: 1 } })
    res.sendStatus(204)
  })
  router.get('/notifications', async (req, res) => {
    await deliverCustomerEvents(req.user.id)
    res.json(await paginate(Notification, { customer: req.user.id }, req.query, cursor => cursor.select('-eventId')))
  })
  router.post('/notifications/read', async (req, res) => {
    await Notification.updateMany({ customer: req.user.id, read: false }, { read: true })
    res.sendStatus(204)
  })
  return router
}
