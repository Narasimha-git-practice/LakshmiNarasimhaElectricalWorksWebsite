import jwt from 'jsonwebtoken'
import nodemailer from 'nodemailer'
import { RefreshToken } from '../models/index.js'
import { hash, token } from '../utils/http.js'
export const ACCESS_TTL_MS = 15 * 60 * 1000
export const TAB_REFRESH_MS = 12 * 60 * 60 * 1000
export const COOKIE_REFRESH_MS = 7 * 86400000
export const publicUser = (u) => ({ _id: u.id, name: u.name, email: u.email, mobile: u.mobile, role: u.role, defaultAddress: u.defaultAddress })
const options = (cfg) => ({ httpOnly: true, secure: cfg.production, sameSite: 'lax' })
export function clearSession(res, cfg) {
  res.clearCookie('access', { ...options(cfg), path: '/api' })
  res.clearCookie('refresh', { ...options(cfg), path: '/api/auth' })
}
export async function issueSession(res, user, cfg, { tabMode = false } = {}) {
  const claims = { subject: user.id, algorithm: 'HS256' }
  const access = jwt.sign({ ver: user.sessionVersion }, cfg.secret, { ...claims, audience: 'access', expiresIn: '15m' })
  const refreshTtlMs = tabMode ? TAB_REFRESH_MS : COOKIE_REFRESH_MS
  const refresh = jwt.sign({ jti: token() }, cfg.secret, { ...claims, audience: 'refresh', expiresIn: tabMode ? '12h' : '7d' })
  const expires = new Date(Date.now() + refreshTtlMs)
  await RefreshToken.create({ user: user.id, hash: hash(refresh), expires, sessionVersion: user.sessionVersion })
  const profile = publicUser(user)
  if (tabMode) {
    return {
      ...profile,
      accessToken: access,
      refreshToken: refresh,
      accessExpiresAt: Date.now() + ACCESS_TTL_MS,
      sessionExpiresAt: expires.getTime(),
    }
  }
  res.cookie('access', access, { ...options(cfg), path: '/api', maxAge: ACCESS_TTL_MS })
  res.cookie('refresh', refresh, { ...options(cfg), path: '/api/auth', expires })
  return profile
}
export function resetSender(cfg) {
  const transport = cfg.smtp && cfg.from ? nodemailer.createTransport(cfg.smtp) : null
  return async (recipient, value) => {
    const url = new URL('/reset-password', cfg.origin)
    url.hash = value
    if (transport) await transport.sendMail({ from: cfg.from, to: recipient, subject: 'Reset your Lakshmi Narasimha Electrical Works password', text: `Use this link within 30 minutes to reset your password: ${url}` })
    else if (cfg.captureReset) console.info('Development password reset link', url.href)
  }
}
