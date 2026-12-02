import { Complaint, Notification } from '../models/index.js'

export async function deliverComplaintEvents(complaint) {
  for (const event of complaint.history.filter(item => item.notifyPending)) {
    const filter = { eventId: event._id }
    try {
      await Notification.updateOne(filter, { $setOnInsert: {
        customer: complaint.customer, complaint: complaint._id,
        message: `${complaint.reference} · ${event.label}`, createdAt: event.at,
      } }, { upsert: true, timestamps: false })
    } catch (error) {
      if (error.code !== 11000) throw error
    }
    await Complaint.updateOne({ _id: complaint._id, 'history._id': event._id }, { $unset: { 'history.$.notifyPending': '' } }, { timestamps: false })
  }
}

export async function deliverCustomerEvents(customer) {
  const pending = await Complaint.find({ customer, 'history.notifyPending': true }).select('customer reference history').limit(25)
  await Promise.all(pending.map(deliverComplaintEvents))
}
