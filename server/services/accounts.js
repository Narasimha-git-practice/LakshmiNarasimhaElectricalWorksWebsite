import jwt from 'jsonwebtoken'
import nodemailer from 'nodemailer'
import { RefreshToken } from '../models/index.js'
import { hash, token } from '../utils/http.js'
export const publicUser = (u) => ({ _id: u.id, name: u.name, email: u.email, mobile: u.mobile, role: u.role, defaultAddress: u.defaultAddress })
const options = (cfg) => ({ httpOnly: true, secure: cfg.production, sameSite: 'lax' })
export function clearSession(res, cfg) {
  res.clearCookie('access', { ...options(cfg), path: '/api' })
  res.clearCookie('refresh', { ...options(cfg), path: '/api/auth' })
}
export async function issueSession(res, user, cfg) {
  const claims = { subject: user.id, algorithm: 'HS256' }
  const access = jwt.sign({ ver: user.sessionVersion }, cfg.secret, { ...claims, audience: 'access', expiresIn: '10m' })
  const refresh = jwt.sign({ jti: token() }, cfg.secret, { ...claims, audience: 'refresh', expiresIn: '7d' })
  const expires = new Date(Date.now() + 7 * 86400000)
  await RefreshToken.create({ user: user.id, hash: hash(refresh), expires, sessionVersion: user.sessionVersion })
  res.cookie('access', access, { ...options(cfg), path: '/api', maxAge: 600000 })
  res.cookie('refresh', refresh, { ...options(cfg), path: '/api/auth', expires })
}
export function resetSender(cfg) {
  const transport = cfg.smtp ? nodemailer.createTransport(cfg.smtp) : null
  return async (recipient, value) => {
    const url = new URL('/reset-password', cfg.origin)
    url.hash = value
    if (transport) await transport.sendMail({ from: cfg.from, to: recipient, subject: 'Reset your Lakshmi Narasimha Electrical Works password', text: `Use this link within 30 minutes to reset your password: ${url}` })
    else if (cfg.captureReset) console.info('Development password reset link', url.href)
  }
}
