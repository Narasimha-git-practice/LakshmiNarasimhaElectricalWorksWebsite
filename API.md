# REST API

Base path `/api`. Requests and responses use JSON unless shown otherwise. Browser mutations require the configured `Origin` and `X-Requested-With: LNEW`. Send cookies on authenticated requests, or send `X-Tab-Session: 1` with `Authorization: Bearer <accessToken>` for isolated per-tab browser sessions (15-minute access token, 12-hour per-tab refresh lifetime). Validation errors return `{ "message": "…" }`. Lists with pagination return `{ items, total, page, limit }` and accept `page` and `limit` (maximum 50).

| Method and path | Access | Purpose and payload |
| --- | --- | --- |
| GET /health | Public | Database readiness |
| GET /public | Public | Active service catalog, active equipment catalog, business details and published feedback |
| GET /products/:id/image | Public | Equipment JPEG attachment when uploaded via admin |
| GET /services/:id/image | Public | Service JPEG attachment when uploaded via admin |
| POST /auth/register | Public | `name, email, mobile, password` |
| POST /auth/login | Public | `email, password` |
| POST /auth/refresh | Refresh cookie | Rotate the current refresh token |
| POST /auth/logout | Session | Revoke current refresh token and clear browser cookies |
| GET /auth/me | Session | Current account and role |
| POST /auth/forgot | Public | `email`. Generic response for all email addresses |
| POST /auth/reset | Public | `token, password` |
| PATCH /customer/profile | Customer | `name, mobile` |
| GET /customer/addresses | Customer | Saved addresses and default ID |
| POST /customer/addresses | Customer | `label, line, city, postalCode` |
| PATCH /customer/addresses/:id | Customer | Replace the saved address fields |
| POST /customer/addresses/:id/default | Customer | Select default address |
| DELETE /customer/addresses/:id | Customer | Remove saved address |
| GET /customer/notifications | Customer | Paginated notifications |
| POST /customer/notifications/read | Customer | Mark notifications as read |
| GET /complaints | Session | Customer’s own requests or admin list. Admin filters `status, from, to, customer, technician, technicianName, q` |
| POST /complaints | Customer | Create or replay a booking |
| GET /complaints/:id | Session | Request, timeline, technician and feedback if eligible |
| GET /complaints/:id/images/:index | Session | Authorized JPEG attachment |
| POST /complaints/:id/cancel | Customer | Cancel a pending or assigned request |
| POST /complaints/:id/review | Customer | `rating` (1–5), optional `text, publishConsent` |
| PATCH /complaints/:id | Admin | Optional `technician, status, priority, note, completionRemarks` |
| GET /admin/summary | Admin | Customer, technician and complaint counts by status |
| GET /admin/technicians | Admin | Directory and derived workload counts. `assignable=true` filters available records |
| POST /admin/technicians | Admin | `name, mobile, specialization, experience, availability, active` |
| PATCH /admin/technicians/:id | Admin | Update technician fields |
| GET /admin/customers | Admin | Customer directory |
| PATCH /admin/customers/:id | Admin | `name, mobile, active` |
| GET /admin/services | Admin | Service catalog |
| POST /admin/services | Admin | JSON or multipart `payload` + `image` (`name, category, price, description, active`) |
| PATCH /admin/services/:id | Admin | Update service fields and optional `image` or `removeImage` |
| DELETE /admin/services/:id | Admin | Remove service item (`general` cannot be removed) |
| GET /admin/products | Admin | Equipment sales catalog |
| POST /admin/products | Admin | JSON or multipart `payload` + `image` (`name, category, brand, price, description, inStock, active`) |
| PATCH /admin/products/:id | Admin | Update equipment fields and optional `image` or `removeImage` |
| DELETE /admin/products/:id | Admin | Remove equipment item from catalog |
| GET /admin/reviews | Admin | Customer feedback |
| PATCH /admin/reviews/:id | Admin | `published` |
| GET /admin/business | Admin | Website settings |
| PUT /admin/business | Admin | `phone, email, address, hours, about, headline, intro` |

## Create a booking

Send an `Idempotency-Key` header with a unique UUID per intended booking. Repeat the same key and payload when retrying after a network error. Replays return HTTP 200 with the existing request. An initial creation returns HTTP 201. A reused key with a different payload returns HTTP 409.

Send `{}` to book general electrical assistance using the current customer profile and default address, or explicitly send `service` (service ID or `general`), `addressId` or inline `address`, and optional `name, mobile, description`. For photos, use multipart form data with a JSON string in `payload` and up to three `images` file parts. Each image can be at most 3 MB and 16 megapixels. JPEG, PNG and WebP are supported and are re-encoded as JPEG on receipt.

## Status changes

Pending → Assigned → In Progress → Completed. An admin can cancel an open request. The customer can cancel a Pending or Assigned request. Initial assignment of an active technician moves a Pending request to Assigned. Reassignment keeps the existing open status. Completed and Cancelled requests cannot be reassigned. Internal notes are visible to admins only.
