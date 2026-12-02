import axios from 'axios'
export const api = axios.create({ baseURL: '/api', withCredentials: true, headers: { 'X-Requested-With': 'LNEW' } })
let refresh
api.interceptors.response.use(response => response, async error => {
  const request = error.config
  if (error.response?.status === 401 && request && !request.retried && !/\/auth\/(login|register|refresh|logout|forgot|reset)$/.test(request.url)) {
    request.retried = true
    refresh ||= api.post('/auth/refresh').finally(() => { refresh = undefined })
    try { await refresh } catch (failure) {
      if (failure.response?.status === 401) window.dispatchEvent(new Event('session-ended'))
      throw error
    }
    return api(request)
  }
  throw error
})
export const errorText = error => error.response?.data?.message || 'The service is temporarily unavailable. Please try again.'
