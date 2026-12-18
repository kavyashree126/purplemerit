# Creators.app

A creator booking experience with email/password accounts, development-only phone OTP, editable creator profiles, public booking pages, availability and pricing settings, and a dashboard for reviewing booking requests.

## Run locally

1. Install Node.js 20.6 or newer.
2. Create a MongoDB database (Atlas or local) and copy `server/.env.example` to `server/.env`.
3. Set `MONGO_URI` to your MongoDB connection string and replace `JWT_SECRET` with a long, random secret.
4. `npm run dev` sets `NODE_ENV=development`; the phone OTP screen displays the fixed development code `123456`. No SMS is sent. Phone OTP is disabled outside development and must not be used as production authentication.
5. To enable password-reset email, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`. Set `APP_URL` to the app’s public origin; use HTTPS in production.
6. In one terminal, run `npm install` and `npm run dev` from `server`.
7. In another terminal, run `npm install` and `npm run dev` from `client`.
8. Open <http://localhost:5173>.

Creators can sign in with email/password or use the development-only phone OTP, finish their profile, set available days and call rates, and share their public page at `/book/<username>`. Booking requests are stored in MongoDB and can be accepted or declined in the creator dashboard. Password-reset links are emailed through the configured SMTP server and expire after 30 minutes.

The booking flow records requests and requested times; it does not collect payments or create video-call links.

## Production build

Run `npm run build` at the repository root to build the client and server. Configure `MONGO_URI`, `JWT_SECRET`, and SMTP settings in the server environment, then run `npm start` at the repository root.
