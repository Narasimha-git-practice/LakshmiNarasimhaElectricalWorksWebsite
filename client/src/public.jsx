import { Link, NavLink, useLocation } from 'react-router-dom'
import { useState } from 'react'
import { ArrowUpRight, CalendarCheck, CheckCircle2, CircleHelp, ClipboardList, HardHat, MapPin, Menu, ShieldCheck, ShoppingBag, Wrench, X, Zap } from 'lucide-react'
import { apiBase } from './api'
import { Action, Arrow, Brand, Empty, ReadState, useQuery, useSession } from './ui'
const categories = [
  { slug: 'backup-ups-services', name: 'Backups & UPS Services', category: 'Power Backup', price: 350, description: 'Inverter and UPS installation, battery health checks, load wiring, and backup troubleshooting.', imageUrl: '/services/backup-ups-services.webp' },
  { slug: 'gas-geyser-services', name: 'Gas Geyser Services', category: 'Water Heating', price: 350, description: 'Gas and electric geyser servicing, auto-ignition repair, burner cleaning, and wall installation.', imageUrl: '/services/gas-geyser-services.webp' },
  { slug: 'ceiling-fan-repair', name: 'Ceiling Fans & Fan Repair', category: 'Appliance Repair', price: 250, description: 'Ceiling and pedestal fan installation, capacitor replacement, motor rewinding, and speed regulator fixes.', imageUrl: '/services/ceiling-fan-repair.webp' },
  { slug: 'electric-board-fixing', name: 'Electric Board Fixing', category: 'Switchboards & Safety', price: 300, description: 'Switchboard repair, modular socket replacement, MCB distribution board upgrades, and tripping fixes.', imageUrl: '/services/electric-board-fixing.webp' },
]
const nav = [['/', 'Home'], ['/about', 'About Us'], ['/services', 'Services'], ['/sales', 'Sales'], ['/contact', 'Contact']]
export function catalogImage(kind, item) {
  if (item.hasImage) return `${apiBase}/${kind}/${item._id}/image?v=${encodeURIComponent(item.updatedAt || '')}`
  return item.imageUrl || ''
}
export const productImage = item => catalogImage('products', item)
export const serviceImage = item => catalogImage('services', item)
const formatPrice = (price, fallback = 'Enquire in store') => (price > 0 ? '₹' + Number(price).toLocaleString('en-IN') : fallback)
export function Header() {
  const { user } = useSession()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const account = user ? (user.role === 'admin' ? '/admin' : '/account') : '/login'
  const shown = open === location.key
  return <header className="site-header"><div className="wrap nav-row"><Brand />
    <nav aria-label="Main navigation" className={shown ? 'nav-links open' : 'nav-links'}>{nav.map(([path, title]) => <NavLink key={path} to={path} end>{title}</NavLink>)}</nav>
    <div className="nav-actions"><Link className="login-link" to={account}>{user ? 'My account' : 'Sign in'}</Link><Action to="/book"><Zap size={16} /> Book a Technician</Action><button className="menu" aria-label={shown ? 'Close menu' : 'Open menu'} aria-expanded={shown} onClick={() => setOpen(shown ? false : location.key)}>{shown ? <X /> : <Menu />}</button></div>
  </div></header>
}
export function Footer() {
  return <footer><div className="wrap footer-row"><Brand /><p>Power · Quality · Trust</p><nav aria-label="Legal"><Link to="/privacy">Privacy Policy</Link><Link to="/terms">Terms</Link><Link to="/contact">Contact</Link></nav></div></footer>
}
function CatalogGrid({ items, kind }) {
  const isService = kind === 'services'
  return <div className="product-grid">{items.map(item => {
    const src = catalogImage(kind, item)
    const badge = isService ? 'Available' : (item.inStock ? 'In Stock' : 'On Order')
    const badgeClass = isService || item.inStock ? 'in-stock' : 'out-stock'
    const priceLabel = isService ? (item.price > 0 ? 'Visit from' : 'Inspection') : (item.price > 0 ? 'Starting from' : 'Store pricing')
    const priceValue = formatPrice(item.price, isService ? 'Book visit' : 'Enquire in store')
    const ctaTo = isService ? (item._id ? '/book?service=' + item._id : '/services') : '/contact'
    return <article className="product-card" key={item._id || item.slug}>
      <div className="product-media">
        {src ? <img src={src} alt={item.name} /> : <span className="icon-tile">{isService ? <Wrench size={28} /> : <ShoppingBag size={28} />}</span>}
        <span className={'product-badge ' + badgeClass}>{badge}</span>
      </div>
      <div className="product-body">
        <span className="product-category">{item.category || (isService ? 'Electrical Service' : 'Equipment')}</span>
        <h3>{item.name}</h3>
        {item.brand && <small className="product-brand">{item.brand}</small>}
        <p>{item.description}</p>
        <div className="product-foot">
          <div className="product-price"><small>{priceLabel}</small><strong>{priceValue}</strong></div>
          <Link className="text-link" to={ctaTo}>{isService ? 'Book service' : 'Enquire'} <ArrowUpRight size={15} /></Link>
        </div>
      </div>
    </article>
  })}</div>
}
const steps = [
  [CalendarCheck, 'Book a technician', 'Choose a service and confirm where you need help.'],
  [HardHat, 'We assign a technician', 'Our team reviews your request and shares your technician’s details.'],
  [CheckCircle2, 'Track your service', 'Follow updates from the moment you book until the work is complete.'],
]
const questions = [
  ['How do I book a technician?', 'Sign in and open Book a Technician. With a saved default address, you can review the details and book general electrical assistance in one click.'],
  ['How do I track my request?', 'Open Service History in your account and select a request to see its status, updates and assigned technician.'],
  ['Can I cancel a booking?', 'You can cancel a pending or assigned request from its tracking page before work begins.'],
]
function ContactDetails({ business }) {
  const { phone, email, address, hours } = business || {}
  return <div className="contact-details"><h3><MapPin size={22} /> Shop location & contact</h3>
    {address ? <p>{address}</p> : <p>Shop location will be available once confirmed.</p>}
    {hours && <p>{hours}</p>}
    {phone && <p><a href={'tel:' + phone.replace(/[^+0-9]/g, '')}>{phone}</a></p>}
    {email && <p><a href={'mailto:' + email}>{email}</a></p>}
  </div>
}
export function Home() {
  const { data } = useQuery('/public')
  const business = data?.business
  const live = data?.services.filter(service => service.slug !== 'general')
  const entries = live || categories
  return <>
    <section className="hero"><div className="wrap hero-inner"><div className="hero-copy"><span className="eyebrow hero-kicker"><span /> ELECTRICAL SERVICES & RETAIL</span>
      <h1>{business?.headline || <>25 Years of Trust.<br /><em>Powering the Future.</em></>}</h1>
      <p>{business?.intro || 'From everyday electrical repairs to complete installations, get help from a team you can count on.'}</p>
      <div className="hero-actions"><Action to="/book"><Zap size={18} /> Book a Technician <Arrow /></Action><Action to="/sales" kind="outline"><ShoppingBag size={17} /> Shop Equipment <ArrowUpRight size={17} /></Action></div>
    </div><small className="image-caption">Illustrative image</small></div></section>
    <div className="trust-bar"><div className="wrap trust-inner"><span><ShieldCheck /> 25 Years of Experience</span><span><Wrench /> Electrical Retail & Service</span><span><ClipboardList /> Service Request Tracking</span></div></div>
    <section className="section wrap"><div className="section-heading"><div><span className="eyebrow"><i /> OUR SERVICES</span><h2>Expert help for your<br className="desktop" /> electrical needs.</h2></div><Link className="text-link" to="/services">View all services <Arrow /></Link></div>
      {entries.length ? <CatalogGrid items={entries} kind="services" /> : <Empty title="Service categories are being updated." />}
    </section>
    {data?.products?.length > 0 && <section className="section wrap sales-home"><div className="section-heading"><div><span className="eyebrow"><i /> RETAIL &amp; APPLIANCES</span><h2>Electrical equipment<br className="desktop" /> &amp; home appliances.</h2></div><Link className="text-link" to="/sales">Browse all equipment <Arrow /></Link></div>
      <CatalogGrid items={data.products} kind="products" />
    </section>}
    <section className="section process"><div className="wrap"><div className="section-heading"><div><span className="eyebrow"><i /> HOW IT WORKS</span><h2>From booking to completion.</h2></div></div><div className="steps">{steps.map(([Icon, title, text]) => <article key={title}><span className="icon-tile"><Icon size={24} /></span><h3>{title}</h3><p>{text}</p></article>)}</div></div></section>
    <section className="section wrap story"><div className="anniversary"><Zap size={36} /><strong>25</strong><span>YEARS OF EXPERIENCE</span></div><div><span className="eyebrow"><i /> ABOUT US</span><h2>Power, quality and trust.</h2><p>{business?.about || 'Lakshmi Narasimha Electrical Works brings 25 years of experience in electrical retail and service. We help customers get electrical work taken care of, with a straightforward way to book and track service online.'}</p><Action to="/about" kind="secondary">About our business <Arrow /></Action></div></section>
    <section className="section process"><div className="wrap"><div className="section-heading"><div><span className="eyebrow"><i /> WHY CHOOSE US</span><h2>Electrical help you can follow.</h2></div></div>
      <div className="steps">{[[ShieldCheck, '25 years in electrical work', 'Our team brings practical experience in electrical retail and service.'], [HardHat, 'Personal technician assignment', 'Our staff review your request and select a technician based on the job.'], [ClipboardList, 'Updates in one place', 'See who is assigned, follow progress and review past work from your account.']].map(([Icon, title, copy]) => <article key={title}><span className="icon-tile"><Icon size={23} /></span><h3>{title}</h3><p>{copy}</p></article>)}</div>
    </div></section>
    {data?.reviews.length > 0 && <section className="section process"><div className="wrap"><h2>Customer feedback</h2><div className="steps">{data.reviews.map(review => <article key={review._id}><strong>{review.rating} / 5</strong><blockquote>{review.text}</blockquote></article>)}</div></div></section>}
    <section className="section process"><div className="wrap faq-grid"><div><span className="eyebrow"><i /> SUPPORT</span><h2>Frequently asked questions.</h2><ContactDetails business={business} /></div><div>{questions.map(([title, answer]) => <details key={title}><summary><CircleHelp size={18} />{title}</summary><p>{answer}</p></details>)}</div></div></section>
    <div className="mobile-book"><Action to="/book"><Zap size={18} /> Book a Technician <Arrow /></Action></div>
  </>
}
function CatalogBrowser({ eyebrow, title, lead, kind, placeholder, emptyTitle }) {
  const query = useQuery('/public')
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  return <section className="section wrap page">
    <span className="eyebrow"><i /> {eyebrow}</span>
    <h1>{title}</h1>
    <p className="lead">{lead}</p>
    <ReadState query={query}>{data => {
      const all = data[kind] || []
      const cats = ['All', ...new Set(all.map(item => item.category).filter(Boolean))]
      const term = search.trim().toLowerCase()
      const filtered = all.filter(item => (category === 'All' || item.category === category) && (!term || `${item.name} ${item.brand || ''} ${item.description} ${item.category || ''}`.toLowerCase().includes(term)))
      return <>
        <div className="sales-toolbar">
          <div className="filter-pills" role="tablist" aria-label="Filter by category">{cats.map(cat => <button type="button" key={cat} className={category === cat ? 'pill active' : 'pill'} onClick={() => setCategory(cat)}>{cat}</button>)}</div>
          <input className="sales-search" type="search" placeholder={placeholder} aria-label={`Search ${kind}`} value={search} onChange={event => setSearch(event.target.value)} />
        </div>
        {filtered.length ? <CatalogGrid items={filtered} kind={kind} /> : <Empty title={emptyTitle} />}
      </>
    }}</ReadState>
  </section>
}
export function Sales() {
  return <CatalogBrowser eyebrow="RETAIL & APPLIANCES" title="Electrical Equipment Sales" lead="Browse ceiling and pedestal fans, kitchen appliances, water heaters, inverter batteries, iron boxes, and gas stoves available at our store. Visit or contact us for current models, warranty details, and installation support." kind="products" placeholder="Search fans, mixies, geysers..." emptyTitle="No matching equipment found." />
}
export function Services() {
  return <CatalogBrowser eyebrow="ELECTRICAL SERVICES" title="Electrical Services & Repairs" lead="Book trusted technicians for backups & UPS servicing, gas geyser repairs, ceiling fan fixes, electric board work, wiring, and safety inspections." kind="services" placeholder="Search backup, geyser, fan, board..." emptyTitle="No matching services found." />
}
export function PublicPage({ type }) {
  const query = useQuery('/public')
  const labels = { about: 'About us', contact: 'Contact us' }
  return <section className="section wrap page"><span className="eyebrow"><i /> LAKSHMI NARASIMHA ELECTRICAL WORKS</span><h1>{labels[type]}</h1>
    <ReadState query={query}>{data => type === 'about'
      ? <><p className="lead">{data.business?.about || 'With 25 years of experience, Lakshmi Narasimha Electrical Works provides electrical retail and service. Book help for installations, repairs and general electrical assistance.'}</p><Action to="/book">Book a Technician <Arrow /></Action></>
      : <><ContactDetails business={data.business} /><Action to="/book">Request electrical service <Arrow /></Action></>}</ReadState></section>
}
export function Legal({ terms = false }) {
  return <section className="section wrap page legal"><h1>{terms ? 'Terms of Service' : 'Privacy Policy'}</h1>{terms ? <>
    <h2>Service requests</h2><p>Submitting a request lets our team review the details and manually assign a technician. Use your account to check the current status.</p>
    <h2>Cancellations and feedback</h2><p>You can cancel an eligible request before work starts. You can leave feedback once a request is complete.</p>
  </> : <>
    <h2>Information used for service</h2><p>We use the account, contact and address details you provide to manage bookings. Complaint descriptions and attachments help our team assess the service request.</p>
    <h2>Account and feedback</h2><p>Session cookies keep you signed in. Feedback may appear publicly when you consent and the business approves it.</p>
    <h2>Contact</h2><p>Use the contact page for published business contact details.</p>
  </>}</section>
}
