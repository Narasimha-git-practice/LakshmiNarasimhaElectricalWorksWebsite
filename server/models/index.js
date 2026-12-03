import mongoose from 'mongoose'
const { Schema, model } = mongoose
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name })
const create = (name, fields, indexes = []) => {
  const schema = new Schema(fields, { timestamps: true, optimisticConcurrency: true })
  for (const [keys, options] of indexes) schema.index(keys, options)
  return model(name, schema)
}
export const statuses = ['Pending', 'Assigned', 'In Progress', 'Completed', 'Cancelled']
export const priorities = ['Normal', 'High', 'Urgent']
export const User = create('User', {
  name: String, email: { type: String, unique: true }, mobile: String,
  password: { type: String, select: false }, role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  active: { type: Boolean, default: true }, defaultAddress: ref('Address'),
  sessionVersion: { type: Number, default: 0 },
  resetHash: { type: String, select: false, index: true }, resetUntil: { type: Date, select: false },
})
export const Address = create('Address', { customer: { ...ref('User'), index: true }, label: String, line: String, city: String, postalCode: String })
export const Technician = create('Technician', {
  name: String, mobile: String, specialization: String, experience: Number,
  availability: { type: String, enum: ['Available', 'Busy', 'Unavailable'], default: 'Available' },
  active: { type: Boolean, default: true },
})
export const Service = create('Service', {
  slug: { type: String, unique: true }, name: String, category: { type: String, default: 'General' },
  price: { type: Number, default: 0 }, description: String,
  imageUrl: { type: String, default: '' }, hasImage: { type: Boolean, default: false },
  image: { type: Buffer, select: false }, active: { type: Boolean, default: true },
})
export const Product = create('Product', {
  slug: { type: String, unique: true }, name: String, category: { type: String, default: 'Home Care' },
  brand: { type: String, default: '' }, price: { type: Number, default: 0 }, description: String,
  imageUrl: { type: String, default: '' }, hasImage: { type: Boolean, default: false },
  image: { type: Buffer, select: false }, inStock: { type: Boolean, default: true }, active: { type: Boolean, default: true },
})
export const Complaint = create('Complaint', {
  reference: { type: String, unique: true }, customer: ref('User'), service: ref('Service'), serviceName: String,
  contact: { name: String, mobile: String }, address: { line: String, city: String, postalCode: String },
  description: String, technician: ref('Technician'), priority: { type: String, enum: priorities, default: 'Normal' },
  status: { type: String, enum: statuses, default: 'Pending' }, completionRemarks: String,
  history: [{ status: String, label: String, notifyPending: Boolean, at: { type: Date, default: Date.now } }],
  internalNotes: [{ text: String, at: { type: Date, default: Date.now } }],
  images: [{ type: Buffer, select: false }],
  idempotencyKey: String, requestHash: String,
}, [[{ customer: 1, idempotencyKey: 1 }, { unique: true }], [{ customer: 1, createdAt: -1 }], [{ status: 1, createdAt: -1 }], [{ technician: 1, status: 1 }], [{ customer: 1, 'history.notifyPending': 1 }]])
export const Review = create('Review', {
  complaint: { ...ref('Complaint'), unique: true }, customer: ref('User'), rating: Number, text: String,
  publishConsent: Boolean, published: { type: Boolean, default: false },
})
export const Notification = create('Notification', {
  customer: ref('User'), complaint: ref('Complaint'), eventId: { type: Schema.Types.ObjectId, unique: true, sparse: true }, message: String, read: { type: Boolean, default: false },
}, [[{ customer: 1, createdAt: -1 }]])
export const RefreshToken = create('RefreshToken', {
  user: { ...ref('User'), index: true }, hash: { type: String, unique: true },
  expires: { type: Date, expires: 0 }, sessionVersion: Number,
})
export const Business = create('Business', {
  key: { type: String, unique: true }, phone: String, email: String, address: String, hours: String,
  about: String, headline: String, intro: String,
})
export const catalog = [
  ['general', 'General electrical assistance', 'General', 0, 'Get help identifying and resolving any electrical issue at your home or shop.', '/services/general.webp'],
  ['backup-ups-services', 'Backups & UPS Services', 'Power Backup', 350, 'Inverter and UPS installation, battery health checks, load wiring, and backup troubleshooting.', '/services/backup-ups-services.webp'],
  ['gas-geyser-services', 'Gas Geyser Services', 'Water Heating', 350, 'Gas and electric geyser servicing, auto-ignition repair, burner cleaning, and wall installation.', '/services/gas-geyser-services.webp'],
  ['ceiling-fan-repair', 'Ceiling Fans & Fan Repair', 'Appliance Repair', 250, 'Ceiling and pedestal fan installation, capacitor replacement, motor rewinding, and speed regulator fixes.', '/services/ceiling-fan-repair.webp'],
  ['electric-board-fixing', 'Electric Board Fixing', 'Switchboards & Safety', 300, 'Switchboard repair, modular socket replacement, MCB distribution board upgrades, and tripping fixes.', '/services/electric-board-fixing.webp'],
  ['wiring', 'Wiring & rewiring', 'Wiring & Lighting', 400, 'New installations, house rewiring, earthing checks, and replacement cabling.', '/services/wiring.webp'],
  ['repairs', 'Appliance & Electrical Repairs', 'Appliance Repair', 250, 'Troubleshoot power issues, switches, outlets, mixies, electric cookers, and iron boxes.', '/services/repairs.webp'],
  ['lighting', 'Lighting installation', 'Wiring & Lighting', 250, 'Indoor LED panels, chandeliers, and outdoor security lighting installation and upgrades.', '/services/lighting.webp'],
  ['safety', 'Safety inspections', 'Switchboards & Safety', 450, 'Full load testing and earthing inspection to identify electrical issues before they become bigger problems.', '/services/safety.webp'],
]
export const equipmentCatalog = [
  ['ceiling-fans', 'Ceiling Fans', 'Cooling', 'Crompton / Havells / Orient', 2199, 'High-speed and energy-saving BLDC ceiling fans with wide air throw and quiet operation.', '/products/ceiling-fans.webp'],
  ['pedestal-fans', 'Pedestal Fans', 'Cooling', 'Usha / Crompton / Bajaj', 2499, 'Adjustable-height oscillating pedestal fans with thermal overload protection.', '/products/pedestal-fans.webp'],
  ['mixies', 'Mixies', 'Kitchen Appliances', 'Preethi / Butterfly / Prestige', 3299, 'Heavy-duty mixer grinders with stainless steel jars for daily grinding and blending.', '/products/mixies.webp'],
  ['electric-cookers', 'Electric Cookers', 'Kitchen Appliances', 'Panasonic / Prestige / Bajaj', 2150, 'Automatic electric rice and multi-purpose cookers with keep-warm mode.', '/products/electric-cookers.webp'],
  ['pressure-cookers', 'Pressure Cookers', 'Kitchen Appliances', 'Prestige / Hawkins', 1650, 'Induction-compatible stainless steel and hard-anodized pressure cookers in multiple sizes.', '/products/pressure-cookers.webp'],
  ['gas-geysers', 'Gas Geysers', 'Water Heating', 'Racold / Bajaj / V-Guard', 4999, 'Instant LPG and PNG gas water heaters with auto-ignition and flame-failure safety.', '/products/gas-geysers.webp'],
  ['electric-geysers', 'Electric Geysers', 'Water Heating', 'AO Smith / Racold / Havells', 6499, 'Storage and instant electric water heaters with glass-lined tanks and temperature control.', '/products/electric-geysers.webp'],
  ['inverter-batteries', 'Inverter Batteries', 'Power Backup', 'Luminous / Exide / Amaron', 13500, 'Long-life tall tubular inverter batteries and home UPS systems for reliable backup.', '/products/inverter-batteries.webp'],
  ['iron-boxes', 'Iron Boxes', 'Home Care', 'Philips / Bajaj / Morphy Richards', 899, 'Lightweight dry and steam electric irons with non-stick soleplates and thermostat control.', '/products/iron-boxes.webp'],
  ['gas-stoves', 'Gas Stoves', 'Kitchen Appliances', 'Prestige / Sunflame / Butterfly', 3499, '2, 3, and 4-burner toughened glass and stainless steel gas stoves with brass burners.', '/products/gas-stoves.webp'],
]
