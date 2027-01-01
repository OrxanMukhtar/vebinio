# Booking Requests Implementation Plan

**Goal:** Real booking requests for the Reclusia demo, reusable per customer.
**Architecture:** `createApi({query, env, now, fetch})` in `server/api.js` returns Web `Request -> Response` handlers; files in `api/` only wire it to Neon. Tests run the same SQL on PGlite.
**Tech Stack:** Node 22, `node:test`, @neondatabase/serverless, PGlite (dev), Resend over fetch.
**Spec:** `docs/superpowers/specs/2027-01-01-booking-requests-design.md`

## Review Focus
- Two hosts' accepts for overlapping stays: second gets 409 and stays pending.
- Arrival on another stay's departure day: allowed.
- Email provider down: guest still gets success; email goes out with the next request.
- HTML in guest text: escaped in the email.
- Prices in the demo page drifting from the server config: test compares them.

## Tasks
- [x] 1. `server/sites.js` (config), `server/booking.js`: `nightsBetween(a,b)`, `todayIn(tz, now)`, `validateRequest(site, body, now) -> {errors}|{value}`. Test: `tests/booking.test.js`.
- [x] 2. `db/schema.sql`, `server/token.js`, `server/email.js`, `server/api.js` with `availability`, `create`, `decision`; `api/booking-requests.js`, `api/booking-decision.js`. Test: `tests/api.test.js`.
- [x] 3. Demo form wired to the API; host page `public/us/request/index.html`; `scripts/dev.mjs`. Test: `tests/demo-page.test.js`, then the browser at 390px and 1440px.
- [x] 4. `docs/booking-setup.md`: owner's account steps.
