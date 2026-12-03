import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, setTabSession } from './api'
import { Action, Arrow, Field, SaveError, useSave, useSession } from './ui'
const modes = {
  login: ['Sign in', 'Access your bookings and track service updates.'],
  register: ['Create your account', 'Book a technician and keep track of your service requests.'],
  forgot: ['Forgot your password?', 'Enter your account email to request a reset link.'],
  reset: ['Set a new password', 'Use at least 12 characters.'],
}
export function Auth({ mode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, setUser } = useSession()
  const save = useSave()
  const [notice, setNotice] = useState('')
  const [resetToken] = useState(() => location.hash.slice(1))
  const [title, description] = modes[mode]
  async function submit(event) {
    event.preventDefault()
    const payload = Object.fromEntries(new FormData(event.currentTarget))
    if (mode === 'reset') payload.token = resetToken
    const result = await save.run(() => api.post('/auth/' + mode, payload))
    if (!result) return
    if (mode === 'forgot') return setNotice(result.data.message)
    if (mode === 'reset') return navigate('/login', { state: { notice: 'Password updated. Sign in with your new password.' }, replace: true })
    setTabSession(result.data)
    setUser(result.data)
    navigate(result.data.role === 'admin' ? '/admin' : location.state?.from || '/account', { replace: true })
  }
  return <section className="section auth-wrap"><div className="panel auth-panel"><h1>{title}</h1><p>{description}</p>
    {user && (mode === 'login' || mode === 'register') && <p className="notice" role="status">Signed in in this tab as <strong>{user.name}</strong> ({user.role}). <Link to={user.role === 'admin' ? '/admin' : '/account'}>Open workspace</Link> — signing in below updates only this tab.</p>}
    {(notice || location.state?.notice) && <p className="notice" role="status">{notice || location.state.notice}</p>}
    {mode === 'reset' && !/^[a-f0-9]{64}$/.test(resetToken) ? <p className="error">This reset link is invalid. <Link to="/forgot-password">Request a new link</Link></p> : <form onSubmit={submit}>
      {mode === 'register' && <><Field label="Full name" name="name" autoComplete="name" required maxLength={100} /><Field label="Mobile number" name="mobile" type="tel" autoComplete="tel" required maxLength={22} /></>}
      {mode !== 'reset' && <Field label="Email address" name="email" type="email" autoComplete="email" required />}
      {mode !== 'forgot' && <Field label="Password" name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? undefined : 12} maxLength={72} required />}
      {mode === 'register' && <p>Read our <Link to="/privacy">privacy policy</Link> and <Link to="/terms">terms</Link> before continuing.</p>}
      <SaveError save={save} /><Action disabled={save.busy}>{save.busy ? 'Please wait…' : mode === 'forgot' ? 'Send reset link' : title} <Arrow /></Action>
    </form>}
    <div className="auth-links">{mode === 'login' ? <><Link to="/register" state={location.state}>Create an account</Link><Link to="/forgot-password">Forgot password?</Link></> : <Link to="/login" state={location.state}>Back to sign in</Link>}</div>
  </div></section>
}
