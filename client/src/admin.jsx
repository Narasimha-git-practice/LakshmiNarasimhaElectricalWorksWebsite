import { useState } from 'react'
import { ClipboardList, HardHat, ShoppingBag, Users, Wrench } from 'lucide-react'
import { api } from './api'
import { Action, Empty, Field, Pages, Panel, ReadState, SaveError, Status, useQuery, useSave } from './ui'
import { RequestTable, Title, statuses, date } from './customer'
import { catalogImage } from './public'
const nextStatus = { Pending: ['Cancelled'], Assigned: ['In Progress', 'Cancelled'], 'In Progress': ['Completed', 'Cancelled'], Completed: [], Cancelled: [] }
export function AdminDashboard() {
  const stats = useQuery('/admin/summary', 30000)
  const requests = useQuery('/complaints?limit=6', 30000)
  return <><Title title="Admin dashboard" description="Monitor service requests and manage daily operations." /><ReadState query={stats}>{data => <><div className="steps">{[[Users, 'Customers', data.customers], [HardHat, 'Technicians', data.technicians], [ClipboardList, 'Complaints', data.complaints]].map(([Icon, label, value]) => <article className="panel metric" key={label}><span className="icon-tile"><Icon size={22} /></span><strong>{value}</strong><p>{label}</p></article>)}</div><Panel title="Requests by status"><div className="status-counts">{statuses.map(value => <span key={value}><Status value={value} /> <strong>{data.statuses[value] || 0}</strong></span>)}</div></Panel></>}</ReadState>
    <Panel title="Recent complaints"><ReadState query={requests}>{data => <RequestTable entries={data.items} admin />}</ReadState></Panel></>
}
export function AdminComplaints() {
  const [filters, setFilters] = useState({})
  const [page, setPage] = useState(1)
  const query = useQuery('/complaints?' + new URLSearchParams({ ...filters, page }), 30000)
  return <><Title title="Complaint management" /><Panel title="Filter requests"><form onSubmit={event => {
    event.preventDefault()
    setPage(1)
    setFilters(Object.fromEntries(new FormData(event.currentTarget)))
  }}><div className="form-grid"><Field label="Reference or customer name/email" name="q" maxLength={100} /><Field label="Status"><select name="status"><option value="">All statuses</option>{statuses.map(value => <option key={value}>{value}</option>)}</select></Field>
    <Field label="Customer record ID" name="customer" pattern="[a-fA-F0-9]{24}" /><Field label="Technician name" name="technicianName" maxLength={100} /><Field label="From" name="from" type="date" /><Field label="To" name="to" type="date" /></div><div className="form-actions"><Action>Apply filters</Action><Action kind="secondary" type="reset" onClick={() => { setPage(1); setFilters({}) }}>Clear filters</Action></div></form></Panel><Panel title="Service requests"><ReadState query={query}>{data => <><RequestTable entries={data.items} admin /><Pages data={data} page={page} setPage={setPage} /></>}</ReadState></Panel></>
}
export function EditComplaint({ item, reload }) {
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const tech = useQuery('/admin/technicians?assignable=true&page=' + page)
  const save = useSave()
  const closed = !nextStatus[item.status].length
  async function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(Object.entries(Object.fromEntries(new FormData(event.currentTarget))).filter(([, value]) => value.trim()))
    if (await save.run(() => api.patch('/complaints/' + item._id, data), 'Service request updated.')) reload()
  }
  return <Panel title="Manage request"><form onSubmit={submit}><div className="form-grid">
    {!closed && <ReadState query={tech}>{data => <div><Field label="Assign or reassign technician"><select name="technician" defaultValue=""><option value="">Keep current technician</option>{data.items.map(person => <option value={person._id} key={person._id}>{person.name} · {person.specialization} · {person.availability}</option>)}</select></Field><Pages data={data} page={page} setPage={setPage} /></div>}</ReadState>}
    <Field label="Status"><select name="status" value={status} onChange={event => setStatus(event.target.value)}><option value="">{item.status} (current)</option>{nextStatus[item.status].map(value => <option key={value}>{value}</option>)}</select></Field>
    <Field label="Priority"><select name="priority" defaultValue={item.priority}>{['Normal', 'High', 'Urgent'].map(value => <option key={value}>{value}</option>)}</select></Field></div>
    <Field label="Add an internal note"><textarea name="note" maxLength={2000} /></Field>
    {(status === 'Completed' || item.status === 'Completed') && <Field label="Completion remarks"><textarea name="completionRemarks" maxLength={2000} defaultValue={item.completionRemarks} /></Field>}
    <SaveError save={save} /><Action disabled={save.busy}>Save changes</Action></form>
    {item.internalNotes?.length > 0 && <ol className="timeline">{item.internalNotes.map(note => <li key={note._id}><strong>{note.text}</strong><small>{date(note.at)}</small></li>)}</ol>}
  </Panel>
}
const sections = {
  technicians: { title: 'Technician directory', singular: 'technician', create: true },
  customers: { title: 'Customer management', singular: 'customer', create: false },
}
export function Directory({ section }) {
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null)
  const query = useQuery('/admin/' + section + '?page=' + page)
  const save = useSave()
  const current = sections[section]
  async function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    const data = { ...values, active: Boolean(values.active) }
    if (section === 'technicians') data.experience = Number(data.experience)
    const path = '/admin/' + section
    if (await save.run(() => editing._id ? api.patch(path + '/' + editing._id, data) : api.post(path, data), 'Record saved.')) {
      setEditing(null)
      if (editing._id || page === 1) query.reload()
      else setPage(1)
    }
  }
  return <><Title title={current.title}>{current.create && <Action onClick={() => setEditing({})}>Add {current.singular}</Action>}</Title>
    {editing && <Panel title={`${editing._id ? 'Edit' : 'Add'} ${current.singular}`}><form onSubmit={submit} key={editing._id || 'new'}>
      <Field label="Name" name="name" defaultValue={editing.name} required maxLength={100} />
      {section !== 'services' && <Field label="Mobile number" name="mobile" type="tel" defaultValue={editing.mobile} required maxLength={22} />}
      {section === 'technicians' && <><Field label="Specialization" name="specialization" defaultValue={editing.specialization} required maxLength={120} /><Field label="Years of experience" name="experience" type="number" min={0} max={80} defaultValue={editing.experience ?? 0} required /><Field label="Availability"><select name="availability" defaultValue={editing.availability || 'Available'}>{['Available', 'Busy', 'Unavailable'].map(value => <option key={value}>{value}</option>)}</select></Field></>}
      {section === 'services' && <Field label="Description"><textarea name="description" maxLength={500} required defaultValue={editing.description} /></Field>}
      <label className="check"><input type="checkbox" name="active" defaultChecked={editing.active ?? true} /> Active</label>
      <SaveError save={save} /><div className="form-actions"><Action disabled={save.busy}>Save {current.singular}</Action><Action type="button" kind="secondary" onClick={() => setEditing(null)}>Cancel</Action></div></form></Panel>}
    <Panel><ReadState query={query}>{data => <>{data.items.length ? data.items.map(item => <div className="address-row" key={item._id}><div><strong>{item.name} · {item.active ? 'Active' : 'Inactive'}</strong>
      <p>{section === 'technicians' ? `${item.specialization} · ${item.experience} years · ${item.availability} · ${item.activeComplaints} active · ${item.completedServices} completed` : item.email || item.description}</p>
      {section !== 'services' && <small>Record ID {item._id}</small>}</div><Action kind="secondary" onClick={() => setEditing(item)}>Edit</Action></div>) : <Empty title={`No ${section} yet.`} />}<Pages data={data} page={page} setPage={setPage} /></>}</ReadState></Panel></>
}
export function Feedback() {
  const [page, setPage] = useState(1)
  const query = useQuery('/admin/reviews?page=' + page)
  const save = useSave()
  return <><Title title="Feedback management" /><Panel><SaveError save={save} /><ReadState query={query}>{data => <>{data.items.length ? data.items.map(item => <div className="address-row" key={item._id}><div><strong>{item.rating} / 5 · {item.customer?.name} · {item.complaint?.reference}</strong><p>{item.text || 'No written feedback.'}</p><small>{item.published ? 'Published' : item.publishConsent ? 'Publication allowed by customer' : 'Private feedback'}</small></div>{(item.published || (item.publishConsent && item.text)) && <Action kind="secondary" disabled={save.busy} onClick={async () => {
    if (await save.run(() => api.patch('/admin/reviews/' + item._id, { published: !item.published }), 'Feedback updated.')) query.reload()
  }}>{item.published ? 'Unpublish' : 'Publish'}</Action>}</div>) : <Empty title="No customer feedback yet." />}<Pages data={data} page={page} setPage={setPage} /></>}</ReadState></Panel></>
}
export function BusinessSettings() {
  const query = useQuery('/admin/business')
  const save = useSave()
  return <><Title title="Business settings" description="Update the public website’s contact details and introductory copy." /><Panel><ReadState query={query}>{data => <form onSubmit={async event => {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    if (await save.run(() => api.put('/admin/business', values), 'Business settings saved.')) query.reload()
  }}><div className="form-grid">{[['phone', 'Business phone', 22, 'tel'], ['email', 'Business email', 254, 'email'], ['address', 'Shop location', 350], ['hours', 'Opening hours', 150], ['headline', 'Homepage headline', 90]].map(([key, label, maxLength, type]) => <Field key={key} name={key} label={label} defaultValue={data[key]} maxLength={maxLength} type={type} />)}</div>
    <Field label="Homepage introduction"><textarea name="intro" maxLength={400} defaultValue={data.intro} /></Field><Field label="About the business"><textarea name="about" rows={5} maxLength={2500} defaultValue={data.about} /></Field><SaveError save={save} /><Action disabled={save.busy}>Save settings</Action></form>}</ReadState></Panel></>
}
const productCategories = ['Cooling', 'Kitchen Appliances', 'Water Heating', 'Power Backup', 'Home Care', 'Lighting & Wiring']
const serviceCategories = ['General', 'Power Backup', 'Water Heating', 'Appliance Repair', 'Switchboards & Safety', 'Wiring & Lighting']
function CatalogAdmin({ endpoint, imageKind, title, description, singular, categories, showBrand = false, showInStock = false, priceLabel, emptyTitle, protectedSlug }) {
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null)
  const [file, setFile] = useState(null)
  const [fileError, setFileError] = useState('')
  const query = useQuery(endpoint + '?page=' + page)
  const save = useSave()
  const cap = singular[0].toUpperCase() + singular.slice(1)
  function startEdit(item) {
    setFile(null)
    setFileError('')
    setEditing(item)
  }
  async function submit(event) {
    event.preventDefault()
    if (fileError) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    const input = {
      name: values.name,
      category: values.category,
      price: Number(values.price || 0),
      description: values.description,
      active: Boolean(values.active),
      ...(showBrand ? { brand: values.brand || '' } : {}),
      ...(showInStock ? { inStock: Boolean(values.inStock) } : {}),
      ...(values.removeImage ? { removeImage: true } : {}),
    }
    let payload = input
    if (file) {
      payload = new FormData()
      payload.set('payload', JSON.stringify(input))
      payload.append('image', file)
    }
    if (await save.run(() => editing._id ? api.patch(endpoint + '/' + editing._id, payload) : api.post(endpoint, payload), `${cap} saved.`)) {
      setEditing(null)
      setFile(null)
      if (editing._id || page === 1) query.reload()
      else setPage(1)
    }
  }
  async function remove(item) {
    if (!window.confirm(`Remove "${item.name}" from the website?`)) return
    if (await save.run(() => api.delete(endpoint + '/' + item._id), `${cap} removed.`)) query.reload()
  }
  return <><Title title={title} description={description}><Action onClick={() => startEdit({})}>Add {singular}</Action></Title>
    {editing && <Panel title={`${editing._id ? 'Edit' : 'Add'} ${singular}`}><form onSubmit={submit} key={editing._id || 'new'}>
      <div className="form-grid">
        <Field label={`${cap} name`} name="name" defaultValue={editing.name} required maxLength={100} />
        <Field label="Category"><select name="category" defaultValue={editing.category || categories[0]}>{categories.map(cat => <option key={cat}>{cat}</option>)}</select></Field>
        {showBrand && <Field label="Brands / variants (optional)" name="brand" defaultValue={editing.brand} maxLength={120} placeholder="e.g. Crompton / Havells / Orient" />}
        <Field label={priceLabel} name="price" type="number" min={0} max={10000000} step="1" defaultValue={editing.price ?? 0} />
      </div>
      <Field label="Description"><textarea name="description" maxLength={500} required defaultValue={editing.description} /></Field>
      <Field label={`${cap} photo (JPEG, PNG or WebP, max 3 MB)`} type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
        const picked = event.target.files?.[0] || null
        setFileError(picked && picked.size > 3145728 ? 'Choose an image up to 3 MB.' : '')
        setFile(picked)
      }} />
      {editing.hasImage && <label className="check"><input type="checkbox" name="removeImage" /> Remove uploaded photo</label>}
      <div className="form-actions">
        {showInStock && <label className="check"><input type="checkbox" name="inStock" defaultChecked={editing.inStock ?? true} /> In Stock</label>}
        <label className="check"><input type="checkbox" name="active" defaultChecked={editing.active ?? true} /> Visible on website</label>
      </div>
      {fileError && <p className="error" role="alert">{fileError}</p>}<SaveError save={save} />
      <div className="form-actions"><Action disabled={save.busy || Boolean(fileError)}>Save {singular}</Action><Action type="button" kind="secondary" onClick={() => startEdit(null)}>Cancel</Action></div>
    </form></Panel>}
    <Panel><SaveError save={save} /><ReadState query={query}>{data => <>{data.items.length ? data.items.map(item => {
      const thumb = catalogImage(imageKind, item)
      const FallbackIcon = imageKind === 'services' ? Wrench : ShoppingBag
      return <div className="address-row product-admin-row" key={item._id}>
        <div className="product-admin-info">
          <div className="product-thumb">{thumb ? <img src={thumb} alt="" /> : <FallbackIcon size={20} />}</div>
          <div>
            <strong>{item.name} · {item.active ? 'Visible' : 'Hidden'}{showInStock ? (item.inStock ? ' · In Stock' : ' · On Order') : ''}</strong>
            <p>{item.category || categories[0]}{item.brand ? ` · ${item.brand}` : ''}{item.price > 0 ? ` · ₹${Number(item.price).toLocaleString('en-IN')}` : showInStock ? ' · Price on enquiry' : ' · Standard inspection'}</p>
            <small>{item.description}</small>
          </div>
        </div>
        <div className="form-actions">
          <Action kind="secondary" disabled={save.busy} onClick={() => startEdit(item)}>Edit</Action>
          {item.slug !== protectedSlug && <Action kind="danger" disabled={save.busy} onClick={() => remove(item)}>Remove</Action>}
        </div>
      </div>
    }) : <Empty title={emptyTitle} />}<Pages data={data} page={page} setPage={setPage} /></>}</ReadState></Panel>
  </>
}
export function ProductsAdmin() {
  return <CatalogAdmin endpoint="/admin/products" imageKind="products" title="Equipment & sales catalog" description="Add, edit, or remove electrical equipment displayed on the public Sales page." singular="equipment" categories={productCategories} showBrand showInStock priceLabel="Starting price in ₹ (0 for enquiry)" emptyTitle="No equipment items yet." />
}
export function ServicesAdmin() {
  return <CatalogAdmin endpoint="/admin/services" imageKind="services" title="Service catalog & management" description="Add, edit, or remove electrical services shown on the public website and booking form." singular="service" categories={serviceCategories} priceLabel="Starting visit charge in ₹ (0 for standard)" emptyTitle="No services yet." protectedSlug="general" />
}
