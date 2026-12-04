import jwt from 'jsonwebtoken'
import { User } from '../models/index.js'
import { fail } from '../utils/http.js'
export function protect(cfg, ...roles) {
  return async (req, _res, next) => {
    const tabMode = req.get('x-tab-session') === '1'
    const bearer = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
    const raw = tabMode ? bearer : (bearer || req.cookies.access)
    let claims
    try { claims = jwt.verify(raw, cfg.secret, { algorithms: ['HS256'], audience: 'access' }) }
    catch { return fail(401, 'Please sign in.') }
    const user = await User.findById(claims.sub)
    if (!user?.active || user.sessionVersion !== claims.ver) fail(401, 'Please sign in.')
    if (roles.length && !roles.includes(user.role)) fail(403, 'You do not have access to this action.')
    req.user = user
    next()
  }
}
export function csrf(cfg) {
  const allowed = cfg.origins || [cfg.origin]
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
    const origin = req.get('origin')
    const xrw = req.get('x-requested-with')
    if (!allowed.includes(origin) || xrw !== 'LNEW') {
      console.warn('CSRF rejected', { origin: origin || null, expected: allowed, hasXrw: xrw === 'LNEW' })
      fail(403, 'Request origin could not be verified.')
    }
    next()
  }
}
