import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Bell, CalendarPlus, ClipboardList, LayoutDashboard, LogOut, MapPin, Settings, ShieldCheck, ShoppingBag, Star, Users, Wrench } from 'lucide-react'
import '@fontsource/poppins/latin-400.css'
import '@fontsource/poppins/latin-500.css'
import '@fontsource/poppins/latin-600.css'
import '@fontsource/poppins/latin-700.css'
import '@fontsource/poppins/latin-800.css'
import './style.css'
import { api, clearTabSession, getTabSession, setTabSession, touchTabSession } from './api'
import { Action, Brand, SaveError, Session, Toast, useSave, useSession } from './ui'
import { Footer, Header, Home, Legal, PublicPage, Sales, Services } from './public'
import { Auth } from './auth'
import { Booking, Dashboard, Notifications, Profile, Requests, Tracking } from './customer'
import { AdminComplaints, AdminDashboard, BusinessSettings, Directory, EditComplaint, Feedback, ProductsAdmin, ServicesAdmin } from './admin'

const customerLinks = [[LayoutDashboard, '/account', 'Overview'], [CalendarPlus, '/book', 'Book a Technician'], [Wrench, '/complaint', 'Raise a Complaint'], [ClipboardList, '/account/requests', 'Service History'], [MapPin, '/account/profile', 'Profile & Addresses'], [Bell, '/account/notifications', 'Notifications']]
const adminLinks = [[LayoutDashboard, '/admin', 'Overview'], [ClipboardList, '/admin/complaints', 'Complaints'], [Wrench, '/admin/technicians', 'Technicians'], [Users, '/admin/customers', 'Customers'], [CalendarPlus, '/admin/services', 'Services'], [ShoppingBag, '/admin/products', 'Equipment Sales'], [Star, '/admin/feedback', 'Feedback'], [Settings, '/admin/business', 'Business Settings']]
function PublicLayout() {
  return <><Header /><main id="content"><Outlet /></main><Footer /></>
}
function Guard({ role }) {
  const { user, loading } = useSession()
  const location = useLocation()
  if (loading) return <main id="content" className="section wrap"><div className="skeleton" role="status" aria-label="Checking session" /></main>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/account'} replace />
  return <Outlet />
}
function Workspace({ admin = false }) {
  const { user, setUser } = useSession()
  const save = useSave()
  const navigate = useNavigate()
  return <><div className="workspace-header"><div className="wrap nav-row"><Brand /><div className="nav-actions"><Link to="/">View website</Link><Action kind="secondary" disabled={save.busy} onClick={async () => {
    const refreshToken = getTabSession()?.refreshToken
    if (await save.run(() => api.post('/auth/logout', refreshToken ? { refreshToken } : {}))) { clearTabSession(); setUser(null); navigate('/', { replace: true }) }
  }}><LogOut size={16} /> Sign out</Action></div></div></div><div className="wrap workspace-grid"><aside><span className="workspace-label">{admin ? <ShieldCheck size={17} /> : <Users size={17} />}{admin ? 'Administration' : user.name}</span><nav aria-label="Account navigation">
    {(admin ? adminLinks : customerLinks).map(([Icon, path, label]) => <NavLink key={path} to={path} end={path === '/account' || path === '/admin'}><Icon size={17} /> {label}</NavLink>)}</nav></aside>
    <main id="content" className="workspace-content"><SaveError save={save} /><Outlet /></main></div></>
}
function CustomerTracking() {
  const location = useLocation()
  return <Tracking booked={Boolean(location.state?.booked)} />
}
function Scroll() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}
function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const timeout = useRef()
  useEffect(() => {
    let live = true
    const end = () => { clearTabSession(); setUser(null) }
    const bump = () => touchTabSession()
    window.addEventListener('session-ended', end)
    window.addEventListener('pointerdown', bump, { passive: true })
    window.addEventListener('keydown', bump)
    const idleCheck = setInterval(() => { if (!getTabSession()) setUser(current => (current ? null : current)) }, 30000)
    const saved = getTabSession()
    if (!saved) {
      setLoading(false)
    } else {
      api.get('/auth/me').then(response => {
        if (!live) return
        setUser(response.data)
        setTabSession(response.data, { preserveIdle: true })
      }).catch(() => {}).finally(() => { if (live) setLoading(false) })
    }
    return () => {
      live = false
      window.removeEventListener('session-ended', end)
      window.removeEventListener('pointerdown', bump)
      window.removeEventListener('keydown', bump)
      clearInterval(idleCheck)
      clearTimeout(timeout.current)
    }
  }, [])
  return <BrowserRouter><Session.Provider value={{ user, setUser, loading }}><Toast.Provider value={message => {
    setToast(message)
    clearTimeout(timeout.current)
    timeout.current = setTimeout(() => setToast(''), 4000)
  }}><a href="#content" className="skip">Skip to content</a><Scroll /><Routes>
    <Route element={<PublicLayout />}>
      <Route index element={<Home />} />
      <Route path="services" element={<Services />} />
      <Route path="sales" element={<Sales />} />
      {['about', 'contact'].map(type => <Route key={type} path={type} element={<PublicPage type={type} />} />)}
      {[['login', 'login'], ['register', 'register'], ['forgot-password', 'forgot'], ['reset-password', 'reset']].map(([path, mode]) => <Route key={path} path={path} element={<Auth key={mode} mode={mode} />} />)}
      <Route path="privacy" element={<Legal />} /><Route path="terms" element={<Legal terms />} />
      <Route path="*" element={<section className="section wrap page"><h1>Page not found</h1><Action to="/">Return home</Action></section>} />
    </Route>
    <Route element={<Guard role="customer" />}><Route element={<Workspace />}>
      <Route path="book" element={<Booking key="book" />} /><Route path="complaint" element={<Booking key="complaint" complaint />} />
      <Route path="account" element={<Dashboard />} /><Route path="account/requests" element={<Requests />} />
      <Route path="account/requests/:id" element={<CustomerTracking />} /><Route path="account/profile" element={<Profile />} /><Route path="account/notifications" element={<Notifications />} />
    </Route></Route>
    <Route element={<Guard role="admin" />}><Route element={<Workspace admin />}>
      <Route path="admin" element={<AdminDashboard />} /><Route path="admin/complaints" element={<AdminComplaints />} />
      <Route path="admin/complaints/:id" element={<Tracking admin edit={(item, reload) => <EditComplaint item={item} reload={reload} />} />} />
      {['technicians', 'customers'].map(section => <Route key={section} path={'admin/' + section} element={<Directory key={section} section={section} />} />)}
      <Route path="admin/services" element={<ServicesAdmin />} />
      <Route path="admin/products" element={<ProductsAdmin />} />
      <Route path="admin/feedback" element={<Feedback />} /><Route path="admin/business" element={<BusinessSettings />} />
    </Route></Route>
  </Routes>{toast && <div className="toast" role="status">{toast}</div>}</Toast.Provider></Session.Provider></BrowserRouter>
}
createRoot(document.getElementById('root')).render(<App />)
