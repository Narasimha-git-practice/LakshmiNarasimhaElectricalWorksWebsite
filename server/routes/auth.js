import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { User, RefreshToken } from '../models/index.js'
import { protect } from '../middleware/security.js'
import { clearSession, issueSession, publicUser, resetSender } from '../services/accounts.js'
import { fail, hash, token } from '../utils/http.js'
import { email, mobile, password, text } from '../validators/index.js'
const fakePassword = bcrypt.hashSync('unusable-placeholder-password', 12)
export function authRoutes(cfg) {
  const router = Router()
  const deliver = cfg.sendReset || resetSender(cfg)
  const limited = rateLimit({ windowMs: 15 * 60000, limit: 30, message: { message: 'Too many attempts. Try again later.' } })
  router.post('/register', limited, async (req, res) => {
    const data = z.object({ name: text(100), email, mobile, password }).parse(req.body)
    const user = await User.create({ ...data, password: await bcrypt.hash(data.password, 12) })
    const session = await issueSession(res, user, cfg, { tabMode: req.get('x-tab-session') === '1' })
    res.status(201).json(session)
  })
  router.post('/login', limited, async (req, res) => {
    const data = z.object({ email, password: z.string().max(72) }).parse(req.body)
    const user = await User.findOne({ email: data.email }).select('+password')
    const valid = await bcrypt.compare(data.password, user?.password || fakePassword)
    if (!user?.active || !valid) fail(401, 'Email or password is incorrect.')
    const session = await issueSession(res, user, cfg, { tabMode: req.get('x-tab-session') === '1' })
    res.json(session)
  })
  router.get('/me', protect(cfg), (req, res) => res.json(publicUser(req.user)))
  router.post('/refresh', rateLimit({ windowMs: 60000, limit: 60 }), async (req, res) => {
    const tabMode = req.get('x-tab-session') === '1'
    const raw = tabMode ? req.body?.refreshToken : req.cookies.refresh
    if (typeof raw !== 'string' || !raw) fail(401, 'Please sign in again.')
    let claims
    try { claims = jwt.verify(raw, cfg.secret, { algorithms: ['HS256'], audience: 'refresh' }) }
    catch { fail(401, 'Please sign in again.') }
    const stored = await RefreshToken.findOneAndDelete({ hash: hash(raw), user: claims.sub, expires: { $gt: new Date() } })
    if (!stored) fail(401, 'Please sign in again.')
    const user = await User.findById(stored.user)
    if (!user?.active || user.sessionVersion !== stored.sessionVersion) fail(401, 'Please sign in again.')
    const session = await issueSession(res, user, cfg, { tabMode })
    res.json(session)
  })
  router.post('/logout', async (req, res) => {
    const tabMode = req.get('x-tab-session') === '1'
    const raw = tabMode ? req.body?.refreshToken : req.cookies.refresh
    if (typeof raw === 'string' && raw) await RefreshToken.deleteOne({ hash: hash(raw) })
    if (!tabMode) clearSession(res, cfg)
    res.sendStatus(204)
  })
  router.post('/forgot', limited, async (req, res) => {
    const { email: recipient } = z.object({ email }).parse(req.body)
    const raw = token()
    const result = await User.updateOne({ email: recipient, active: true }, { resetHash: hash(raw), resetUntil: new Date(Date.now() + 1800000) })
    res.json({ message: 'If that address is registered, a reset link will be sent.' })
    if (result.matchedCount) deliver(recipient, raw).catch(() => console.error('Password reset email could not be delivered'))
  })
  router.post('/reset', limited, async (req, res) => {
    const data = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password }).parse(req.body)
    const updated = await User.findOneAndUpdate(
      { resetHash: hash(data.token), resetUntil: { $gt: new Date() }, active: true },
      { $set: { password: await bcrypt.hash(data.password, 12) }, $unset: { resetHash: 1, resetUntil: 1 }, $inc: { sessionVersion: 1 } },
    )
    if (!updated) fail(400, 'This reset link is invalid or expired.')
    await RefreshToken.deleteMany({ user: updated.id, sessionVersion: updated.sessionVersion })
    clearSession(res, cfg)
    res.sendStatus(204)
  })
  return router
}
