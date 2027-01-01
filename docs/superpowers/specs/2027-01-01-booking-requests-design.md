# Booking requests: design (approved by the owner 2027-01-01)

**Why:** the sales page and ads promise "booking requests sent straight to you", but the demo sends nothing. This must work before any ad or sale.

**Goals:** a guest's request is checked, stored and emailed to the host; the host accepts or declines from a private link; accepted dates are blocked.

**Not now:** iCal sync (next item), payments, guest accounts, automatic emails to guests. The host replies to the guest directly.

**Never:** lose a stored request because email failed; double-book a night; trust a price or date check done in the browser; present Reclusia as a real place.

## Approaches
1. Hosted form service: quickest, but cannot block dates or support calendar sync.
2. **Vercel functions + Neon Postgres + Resend (picked):** same hosting as today, one table of booked nights that iCal sync can reuse. Needs two free-tier accounts, opened by the owner.

## Rules
- A stay occupies the nights from arrival up to, not including, departure, so checkout-day turnover works.
- "Today" is taken in the property's time zone. Stays: 1 to 30 nights, at most 365 days ahead.
- One database row per booked night, unique per unit, so two accepts for the same night cannot both succeed.
- Pending requests do not block dates. Accepting does. Cancelling an accepted one frees them.
- The request is saved first, then emailed. Unsent emails are retried when the next request arrives.
- Opening the private link changes nothing (mail scanners open links); only a button press does. The token sits in the URL fragment, so it stays out of server logs.
- Spam: hidden field, and at most 5 requests per visitor address per hour. Only a keyed hash of the address is stored.
- Keys and the host email live in environment variables.
- The demo form says details go to Vebinio and no cabin gets booked.
