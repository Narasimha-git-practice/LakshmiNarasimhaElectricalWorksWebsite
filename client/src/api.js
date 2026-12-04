import axios from 'axios'

const TAB_SESSION_KEY = 'lnew_tab_session'
export const IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000

function readRawSession() {
  try {
    const raw = window.sessionStorage.getItem(TAB_SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
export function clearTabSession() {
  try { window.sessionStorage.removeItem(TAB_SESSION_KEY) } catch {}
}
export function getTabSession() {
  const session = readRawSession()
  if (!session?.accessToken || !session?.refreshToken) return null
  const now = Date.now()
  if (now >= (session.sessionExpiresAt || 0) || now - (session.lastActiveAt || 0) >= IDLE_TIMEOUT_MS) {
    clearTabSession()
    window.dispatchEvent(new Event('session-ended'))
    return null
  }
  return session
}
export function setTabSession(data, { preserveIdle = false } = {}) {
  const previous = readRawSession()
  const now = Date.now()
  const next = {
    accessToken: data.accessToken ?? previous?.accessToken,
    refreshToken: data.refreshToken ?? previous?.refreshToken,
    accessExpiresAt: data.accessExpiresAt ?? previous?.accessExpiresAt ?? now + 15 * 60 * 1000,
    sessionExpiresAt: data.sessionExpiresAt ?? previous?.sessionExpiresAt ?? now + 12 * 60 * 60 * 1000,
    lastActiveAt: preserveIdle ? (previous?.lastActiveAt || now) : now,
    user: {
      _id: data._id ?? previous?.user?._id,
      name: data.name ?? previous?.user?.name,
      email: data.email ?? previous?.user?.email,
      mobile: data.mobile ?? previous?.user?.mobile,
      role: data.role ?? previous?.user?.role,
      defaultAddress: data.defaultAddress !== undefined ? data.defaultAddress : previous?.user?.defaultAddress,
    },
  }
  if (!next.accessToken || !next.refreshToken) return
  try { window.sessionStorage.setItem(TAB_SESSION_KEY, JSON.stringify(next)) } catch {}
}
export function touchTabSession() {
  const session = getTabSession()
  if (!session) return
  const now = Date.now()
  if (now - (session.lastActiveAt || 0) < 15000) return
  try { window.sessionStorage.setItem(TAB_SESSION_KEY, JSON.stringify({ ...session, lastActiveAt: now })) } catch {}
}

export const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '') + '/api'
export const api = axios.create({ baseURL: apiBase, withCredentials: true, headers: { 'X-Requested-With': 'LNEW', 'X-Tab-Session': '1' } })
api.interceptors.request.use(config => {
  const session = getTabSession()
  if (session?.accessToken) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${session.accessToken}`
    if (config.method && config.method !== 'get' && !/\/auth\/refresh$/.test(config.url || '')) touchTabSession()
  }
  return config
})
let refresh
api.interceptors.response.use(response => response, async error => {
  const request = error.config
  if (error.response?.status === 401 && request && !request.retried && !/\/auth\/(login|register|refresh|logout|forgot|reset)$/.test(request.url)) {
    request.retried = true
    const session = getTabSession()
    if (!session?.refreshToken) {
      clearTabSession()
      window.dispatchEvent(new Event('session-ended'))
      throw error
    }
    refresh ||= api.post('/auth/refresh', { refreshToken: session.refreshToken }).then(res => {
      setTabSession(res.data, { preserveIdle: true })
      return res
    }).finally(() => { refresh = undefined })
    try { await refresh } catch (failure) {
      if (failure.response?.status === 401) {
        clearTabSession()
        window.dispatchEvent(new Event('session-ended'))
      }
      throw error
    }
    return api(request)
  }
  throw error
})
export const errorText = error => error.response?.data?.message || 'The service is temporarily unavailable. Please try again.'
