# Lakshmi Narasimha Electrical Works

An electrical retail and service website with customer booking, manual technician assignment and request tracking. React and Vite provide the interface. Express serves the JSON API and the compiled site. Mongoose persists data in MongoDB. Technicians are internal records managed by admins.

## Local development

1. Install Node.js 22 or newer and MongoDB Community Server 8 using MongoDB’s native package for your operating system. Start MongoDB locally on port 27017.
2. Run `npm ci` and copy `.env.example` to `.env`.
3. Generate a JWT signing secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"` and set `JWT_SECRET` in `.env`.
4. Run `npm run seed` to install the starter electrical services. To create an administrator, set `ADMIN_EMAIL` and a strong, unique `ADMIN_PASSWORD`, then run `npm run seed -- --admin`. Remove the administrator’s plaintext password from local configuration after seeding.
5. Run `npm run api` and `npm run dev` in separate terminals. Open the Vite URL at port 3000. The dev server proxies API requests to port 4000. Check `/api/health` for database readiness.

Set `SMTP_URL` and `RESET_FROM` to test actual reset email delivery. For private local development, `DEV_RESET_LOG=true` prints the reset link to the API terminal. Treat the link as a credential.

## Checks

- `npm run build` builds the production frontend.
- `npm test` runs HTTP security checks.
- `TEST_MONGODB_URI=mongodb://127.0.0.1:27017/lnew_integration npm test` also checks account registration, refresh rotation, authorization, complaint ownership, concurrent booking, assignment, notifications and feedback. Use a dedicated test database. Integration tests write uniquely named fixture records and leave them in that database for inspection.
- GitHub Actions installs native MongoDB from the official download and runs the build, API suite and Chromium booking and assignment smoke test. To run the browser test locally, start the app against a dedicated test database, seed an admin, set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `CHROME_BIN`, and run `npm run test:browser`.

## Deployment

Run `npm ci`, then `npm run build`. Deploy `client/dist`, `server`, production dependencies and the package manifest together. Set `NODE_ENV=production`, `APP_ORIGIN` to the exact public HTTPS origin, and provide `MONGODB_URI`, `JWT_SECRET`, `SMTP_URL` and `RESET_FROM` through your deployment secret store. Run the seed and administrator setup once, then start with `npm start`. Terminate HTTPS at a trusted reverse proxy and set `TRUST_PROXY_HOPS` to the exact hop count between it and Express. Route website and API traffic on the same origin. Restrict direct access to the app and database, and back up MongoDB, including the complaint images stored in it.

The included rate limiter uses process memory. Configure shared upstream rate limits before horizontally scaling. Use a dedicated database identity with access to the application database and its indexes. Set up provider monitoring for the web app, SMTP and the database.

Add verified phone, email, shop location and hours in **Admin → Business Settings**. The electrical services catalog can be edited there under **Services**. Only submitted written feedback with customer consent can be published. Review the starter privacy and terms copy against actual operating policies before launch. The hero image is illustrative. The header uses a redrawn bulb and plug mark based on the supplied logo image. Replace the compact artwork with the original production asset when it is available as a file.

See [API.md](API.md) for routes and request shapes.
