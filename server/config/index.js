export function config(env = process.env) {
  const production = env.NODE_ENV === 'production'
  const origins = (env.APP_ORIGIN || 'http://localhost:3000').split(',').map(s => s.trim()).filter(Boolean)
  const origin = origins[0]
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET requires at least 32 characters')
  if (production && (!env.MONGODB_URI || !origins.length || origins.some(o => !o.startsWith('https://')))) {
    throw new Error('Production requires MONGODB_URI and HTTPS APP_ORIGIN')
  }
  if (env.SMTP_URL && !env.RESET_FROM) throw new Error('RESET_FROM is required when SMTP_URL is configured')
  for (const item of origins) {
    if (new URL(item).origin !== item) throw new Error('APP_ORIGIN must be an origin without a trailing slash')
  }
  return {
    production, origin, origins, secret: env.JWT_SECRET, mongo: env.MONGODB_URI || 'mongodb://127.0.0.1:27017/lnew',
    port: Number(env.PORT || 4000), proxy: Number(env.TRUST_PROXY_HOPS || 0),
    smtp: env.SMTP_URL, from: env.RESET_FROM, captureReset: !production && env.DEV_RESET_LOG === 'true',
  }
}
