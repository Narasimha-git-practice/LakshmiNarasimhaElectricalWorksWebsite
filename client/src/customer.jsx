import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Bell, CalendarPlus, ClipboardList, MapPin, Zap } from 'lucide-react'
import { api, setTabSession } from './api'
import { Action, Arrow, Empty, Field, Pages, Panel, ReadState, SaveError, Status, useQuery, useSave, useSession } from './ui'
export const statuses = ['Pending', 'Assigned', 'In Progress', 'Completed', 'Cancelled']
export const date = value => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
export const addressText = value => [value?.line, value?.city, value?.postalCode].filter(Boolean).join(', ')
export function Title({ title, description, children }) {
  return <div className="dashboard-title"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</div>
}
export function RequestTable({ entries, admin = false }) {
  if (!entries.length) return <Empty title="No service requests found." />
  return <div className="request-list">{entries.map(item => <Link className="request-row" key={item._id} to={(admin ? '/admin/complaints/' : '/account/requests/') + item._id}><div><strong>{item.serviceName}</strong><small>{item.reference} · {date(item.createdAt)}{admin && item.contact?.name && ' · ' + item.contact.name}</small></div><Status value={item.status} /><ArrowUpRight size={18} /></Link>)}</div>
}
export function Dashboard() {
  const { user } = useSession()
  const query = useQuery('/complaints?limit=5', 30000)
  return <><Title title={`Hello, ${user.name}`} description="Book electrical help and keep track of your service requests." />
    <div className="steps dashboard-actions">{[[CalendarPlus, '/book', 'Book a technician'], [ClipboardList, '/complaint', 'Raise a complaint'], [Bell, '/account/notifications', 'Notifications']].map(([Icon, to, title]) => <Link key={to} className="service-card" to={to}><span className="icon-tile"><Icon size={23} /></span><h3>{title}</h3><Arrow /></Link>)}</div>
    <Panel title="Recent service requests"><ReadState query={query}>{data => <RequestTable entries={data.items} />}</ReadState></Panel></>
}
export function Requests() {
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const query = useQuery(`/complaints?page=${page}&status=${encodeURIComponent(status)}`, 30000)
  return <><Title title="Service history" description="Review your requests and track their progress." /><Panel>
    <Field label="Status"><select value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}><option value="">All statuses</option>{statuses.map(value => <option key={value}>{value}</option>)}</select></Field>
    <ReadState query={query}>{data => <><RequestTable entries={data.items} /><Pages data={data} page={page} setPage={setPage} /></>}</ReadState>
  </Panel></>
}
export function AddressFields({ value = {}, label = true }) {
  return <>{label && <Field label="Address label" name="label" defaultValue={value.label || 'Home'} required maxLength={40} />}
    <Field label="Street address" name="line" defaultValue={value.line} required maxLength={240} autoComplete="street-address" />
    <div className="form-grid"><Field label="City or town" name="city" defaultValue={value.city} required maxLength={100} autoComplete="address-level2" />
    <Field label="Postal code" name="postalCode" defaultValue={value.postalCode} required maxLength={15} autoComplete="postal-code" /></div></>
}
export function Booking({ complaint = false }) {
  const { user } = useSession()
  const addresses = useQuery('/customer/addresses')
  const services = useQuery('/public')
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const save = useSave()
  const key = useRef(null)
  const pending = useRef(false)
  const [expanded, setExpanded] = useState(complaint || Boolean(search.get('service')))
  const [addressChoice, chooseAddress] = useState(null)
  const [files, setFiles] = useState([])
  const [fileError, setFileError] = useState('')
  const main = addresses.data?.items.find(item => item._id === addresses.data.defaultAddress)
  const general = services.data?.services.find(item => item.slug === 'general')
  const quick = !expanded && main && user.mobile && user.name && general
  async function book(event) {
    event?.preventDefault()
    if (pending.current || fileError) return
    const form = event && Object.fromEntries(new FormData(event.currentTarget))
    const input = quick ? { service: general._id, addressId: main._id } : {
      service: form.service, name: form.name, mobile: form.mobile, description: form.description,
      ...(form.addressId ? { addressId: form.addressId } : { address: { line: form.line, city: form.city, postalCode: form.postalCode } }),
    }
    const fingerprint = JSON.stringify([input, files.map(file => [file.name, file.size, file.lastModified])])
    if (key.current?.fingerprint !== fingerprint) key.current = { fingerprint, value: crypto.randomUUID() }
    let payload = input
    if (files.length && !quick) {
      payload = new FormData()
      payload.set('payload', JSON.stringify(input))
      files.forEach(file => payload.append('images', file))
    }
    pending.current = true
    const result = await save.run(() => api.post('/complaints', payload, { headers: { 'Idempotency-Key': key.current.value } }), 'Request booked successfully.')
    pending.current = false
    if (result) navigate('/account/requests/' + result.data._id, { state: { booked: true }, replace: true })
  }
  return <><Title title={complaint ? 'Raise a complaint' : 'Book a technician'} description="Our team will review your request and assign a technician." />
    <ReadState query={addresses}>{data => <ReadState query={services}>{catalog => <Panel title={quick ? 'Review your booking' : 'Service request details'}>
      {quick ? <><div className="booking-summary"><div><Zap size={20} /><span><small>Request type</small><strong>{general.name}</strong></span></div><div><MapPin size={20} /><span><small>Service address</small><strong>{addressText(main)}</strong></span></div></div>
        <SaveError save={save} /><div className="form-actions"><Action disabled={save.busy} onClick={() => book()}>{save.busy ? 'Booking…' : 'Confirm booking'} <Arrow /></Action><Action kind="secondary" onClick={() => setExpanded(true)}>Edit request details</Action></div></> :
        <form onSubmit={book}>
          <div className="form-grid"><Field label="Full name" name="name" defaultValue={user.name} required maxLength={100} /><Field label="Mobile number" name="mobile" type="tel" defaultValue={user.mobile} required maxLength={22} /></div>
          <Field label="Service category"><select name="service" required defaultValue={catalog.services.find(item => item._id === search.get('service'))?._id || general?._id || ''}><option value="" disabled>Choose a service</option>{catalog.services.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></Field>
          {data.items.length > 0 && <Field label="Service address"><select name="addressId" value={addressChoice ?? main?._id ?? ''} onChange={event => chooseAddress(event.target.value)}><option value="">Enter another address</option>{data.items.map(item => <option key={item._id} value={item._id}>{item.label} · {addressText(item)}</option>)}</select></Field>}
          {!(addressChoice ?? main?._id) && <AddressFields label={false} />}
          <Field label="What do you need help with? (optional)"><textarea name="description" rows={4} maxLength={2000} /></Field>
          <Field label="Supporting photos (optional)" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => {
            const selected = [...event.target.files]
            setFileError(selected.length > 3 || selected.some(file => file.size > 3145728) ? 'Choose up to three images of 3 MB each.' : '')
            setFiles(selected)
          }} />
          {fileError && <p className="error" role="alert">{fileError}</p>}<SaveError save={save} />
          <Action disabled={save.busy || Boolean(fileError)}>{save.busy ? 'Submitting…' : 'Submit service request'} <Arrow /></Action>
        </form>}
    </Panel>}</ReadState>}</ReadState></>
}
function AttachmentThumb({ id, index }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url = ''
    let live = true
    api.get(`/complaints/${id}/images/${index}`, { responseType: 'blob' }).then(({ data }) => {
      if (!live) return
      url = URL.createObjectURL(data)
      setSrc(url)
    }).catch(() => {})
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [id, index])
  if (!src) return null
  return <a href={src} target="_blank" rel="noreferrer"><img src={src} alt={`Request attachment ${index + 1}`} /></a>
}
export function Tracking({ admin = false, edit, booked = false }) {
  const { id } = useParams()
  const query = useQuery('/complaints/' + id, 20000)
  const save = useSave()
  const [confirm, setConfirm] = useState(false)
  async function cancel() {
    if (await save.run(() => api.post('/complaints/' + id + '/cancel'), 'Request cancelled.')) { setConfirm(false); query.reload() }
  }
  async function submitReview(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    if (await save.run(() => api.post('/complaints/' + id + '/review', { rating: Number(data.rating), text: data.text, publishConsent: Boolean(data.publishConsent) }), 'Feedback submitted.')) query.reload()
  }
  return <ReadState query={query}>{item => <>
    <Title title={item.serviceName} description={item.reference}><Status value={item.status} /></Title>
    {booked && <p className="notice" role="status">Booking confirmed. Save reference {item.reference} for your records.</p>}
    <div className="form-grid tracking-grid"><Panel title="Request details"><dl><dt>Service address</dt><dd>{addressText(item.address)}</dd><dt>Contact</dt><dd>{item.contact.name} · {item.contact.mobile}</dd>
      {item.description && <><dt>Description</dt><dd>{item.description}</dd></>}
      <dt>Technician</dt><dd>{item.technician ? <>{item.technician.name} · <a href={'tel:' + item.technician.mobile}>{item.technician.mobile}</a><br />{item.technician.specialization}</> : 'Awaiting assignment'}</dd>
      {item.completionRemarks && <><dt>Completion remarks</dt><dd>{item.completionRemarks}</dd></>}</dl>
      <div className="attachments">{Array.from({ length: item.imageCount }, (_, index) => <AttachmentThumb key={index} id={id} index={index} />)}</div></Panel>
      <Panel title="Service timeline"><ol className="timeline">{item.history.map(entry => <li key={entry._id}><strong>{entry.label}</strong><small>{date(entry.at)}</small></li>)}</ol></Panel></div>
    {admin && edit(item, query.reload)}
    {!admin && ['Pending', 'Assigned'].includes(item.status) && <Panel title="Cancel request"><SaveError save={save} />{confirm ? <><p>Cancel this service request?</p><div className="form-actions"><Action kind="danger" onClick={cancel} disabled={save.busy}>Confirm cancellation</Action><Action kind="secondary" onClick={() => setConfirm(false)}>Keep request</Action></div></> : <Action kind="secondary" onClick={() => setConfirm(true)}>Cancel request</Action>}</Panel>}
    {item.status === 'Completed' && (item.review ? <Panel title="Service feedback"><strong>{item.review.rating} / 5</strong><p>{item.review.text}</p></Panel> : !admin && <Panel title="Rate your service"><form onSubmit={submitReview}><Field label="Rating"><select name="rating" required defaultValue=""><option value="" disabled>Choose a rating</option>{[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} / 5</option>)}</select></Field><Field label="Feedback (optional)"><textarea name="text" maxLength={1000} /></Field><label className="check"><input name="publishConsent" type="checkbox" /> The business may publish my written feedback.</label><SaveError save={save} /><Action disabled={save.busy}>Submit feedback</Action></form></Panel>)}
  </>}</ReadState>
}
export function Profile() {
  const { user, setUser } = useSession()
  const query = useQuery('/customer/addresses')
  const save = useSave()
  const [editing, setEditing] = useState(null)
  async function contact(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    const result = await save.run(() => api.patch('/customer/profile', data), 'Profile updated.')
    if (result) { setTabSession(result.data, { preserveIdle: true }); setUser(result.data) }
  }
  async function addressAction(operation, message) {
    if (await save.run(operation, message)) { setEditing(null); query.reload() }
  }
  return <><Title title="Profile and addresses" /><Panel title="Contact information"><form onSubmit={contact}><div className="form-grid"><Field label="Full name" name="name" required defaultValue={user.name} maxLength={100} /><Field label="Mobile number" name="mobile" type="tel" required defaultValue={user.mobile} maxLength={22} /></div><Field label="Account email" value={user.email} readOnly /><SaveError save={save} /><Action disabled={save.busy}>Save profile</Action></form></Panel>
    <Panel title="Saved service addresses"><ReadState query={query}>{data => <>{!data.items.length && <Empty title="No saved addresses yet." />}{data.items.map(item => <div className="address-row" key={item._id}><div><strong>{item.label}{item._id === data.defaultAddress && ' · Default'}</strong><p>{addressText(item)}</p></div><div className="form-actions"><Action kind="secondary" disabled={save.busy} onClick={() => setEditing(item)}>Edit</Action>{item._id !== data.defaultAddress && <Action kind="secondary" disabled={save.busy} onClick={() => addressAction(() => api.post('/customer/addresses/' + item._id + '/default'), 'Default address updated.')}>Make default</Action>}<Action kind="secondary" disabled={save.busy} onClick={() => { if (window.confirm('Remove this saved address?')) addressAction(() => api.delete('/customer/addresses/' + item._id), 'Address removed.') }}>Remove</Action></div></div>)}</>}</ReadState>
      {editing ? <form key={editing._id || 'new'} onSubmit={event => {
        event.preventDefault()
        const data = Object.fromEntries(new FormData(event.currentTarget))
        addressAction(() => editing._id ? api.patch('/customer/addresses/' + editing._id, data) : api.post('/customer/addresses', data), 'Address saved.')
      }}><AddressFields value={editing} /><div className="form-actions"><Action disabled={save.busy}>Save address</Action><Action type="button" kind="secondary" onClick={() => setEditing(null)}>Cancel</Action></div></form> : <Action kind="secondary" onClick={() => setEditing({})}>Add address</Action>}
    </Panel></>
}
export function Notifications() {
  const [page, setPage] = useState(1)
  const query = useQuery('/customer/notifications?page=' + page, 30000)
  const save = useSave()
  return <><Title title="Notifications" description="Updates about your service requests." /><Panel><SaveError save={save} /><ReadState query={query}>{data => data.items.length ? <><Action kind="secondary" disabled={save.busy} onClick={async () => { if (await save.run(() => api.post('/customer/notifications/read'), 'Notifications marked as read.')) query.reload() }}>Mark all as read</Action><div className="request-list">{data.items.map(item => <Link className="request-row" key={item._id} to={'/account/requests/' + item.complaint}><div><strong>{item.message}</strong><small>{date(item.createdAt)}</small></div><span>{item.read ? 'Read' : 'New'}</span></Link>)}</div><Pages data={data} page={page} setPage={setPage} /></> : <Empty title="You have no notifications." />}</ReadState></Panel></>
}
