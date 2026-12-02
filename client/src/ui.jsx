import { useCallback, useEffect, useState, createContext, useContext } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CircleAlert, Inbox } from 'lucide-react'
import { api, errorText } from './api'
export const Session = createContext(null)
export const Toast = createContext(null)
export const useSession = () => useContext(Session)
export const useToast = () => useContext(Toast)
export function useQuery(path, interval = 0) {
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    const controller = new AbortController()
    let running = false
    const fetchData = async () => {
      if (running) return
      running = true
      try {
        const { data } = await api.get(path, { signal: controller.signal })
        if (!controller.signal.aborted) setState({ data, error: '', loading: false })
      } catch (error) {
        if (!controller.signal.aborted) setState(current => ({ ...current, error: errorText(error), loading: false }))
      } finally { running = false }
    }
    setState({ data: null, error: '', loading: true })
    fetchData()
    const timer = interval && setInterval(() => { if (!document.hidden) fetchData() }, interval)
    return () => { controller.abort(); if (timer) clearInterval(timer) }
  }, [path, interval, revision])
  return { ...state, reload }
}
export function Brand() {
  return <Link className="brand" to="/" aria-label="Lakshmi Narasimha Electrical Works home"><span className="brand-mark"><img src="/brand-mark.png" width="42" height="42" alt="" /></span><span>Lakshmi Narasimha<small>ELECTRICAL WORKS</small></span></Link>
}
export function Action({ to, children, kind = '', ...props }) {
  const className = `button ${kind}`
  return to ? <Link className={className} to={to} {...props}>{children}</Link> : <button className={className} {...props}>{children}</button>
}
export const Arrow = () => <ArrowRight size={17} aria-hidden />
export function Field({ label, children, ...props }) {
  return <label className="field">{label}{children || <input {...props} />}</label>
}
export function Status({ value }) {
  return <span className={'status ' + value.toLowerCase().replaceAll(' ', '-')}>{value}</span>
}
export function Panel({ title, children }) {
  return <section className="panel">{title && <h2>{title}</h2>}{children}</section>
}
export function Empty({ title = 'Nothing to show yet', children }) {
  return <div className="empty"><Inbox size={27} aria-hidden /><strong>{title}</strong>{children}</div>
}
export function ReadState({ query, children }) {
  if (query.loading) return <div className="skeleton" role="status" aria-label="Loading" />
  if (query.error && !query.data) return <div className="error" role="alert"><CircleAlert size={18} /> {query.error} <button onClick={query.reload}>Retry</button></div>
  return <>{query.error && <p className="error" role="alert">{query.error}</p>}{children(query.data)}</>
}
export function Pages({ data, page, setPage }) {
  if (data.total <= data.limit && page === 1) return null
  return <div className="pager"><Action kind="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Action><span>Page {page}</span><Action kind="secondary" disabled={page * data.limit >= data.total} onClick={() => setPage(page + 1)}>Next</Action></div>
}
export function useSave() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(operation, success) {
    setBusy(true)
    setError('')
    try {
      const result = await operation()
      if (success) toast(success)
      return result
    } catch (failure) {
      setError(errorText(failure))
      return null
    } finally { setBusy(false) }
  }
  return { busy, error, run }
}
export function SaveError({ save }) {
  return save.error ? <p className="error" role="alert">{save.error}</p> : null
}
