import { randomUUID } from 'node:crypto';
import { sites } from './sites.js';
import { nightsBetween, sampleBusy, todayIn, validateRequest } from './booking.js';
import { hostEmail, sendEmail } from './email.js';
import { keyed, makeToken, readToken } from './token.js';

const MAX_BODY = 10_000, PER_HOUR = 5;
const COLS = 'id::text, site, unit, arrival::text, departure::text, guests, name, email, phone, note, total, status';
export const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const fail = (status, error, extra) => json({ error, ...extra }, status);
const findSite = id => (typeof id === 'string' && Object.hasOwn(sites, id) ? sites[id] : null);
const TAKEN = 'Those dates were just taken. Please try other dates.';

export async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) return { bad: fail(413, 'That request is too long.') };
  try {
    const body = JSON.parse(text);
    if (body && typeof body === 'object') return { body };
  } catch {}
  return { bad: fail(400, 'We could not read that request.') };
}

export function createApi({ query, env, fetch = globalThis.fetch, now = () => new Date(), log = console.error }) {
  const ready = names => {
    const missing = names.filter(n => !env[n]);
    if (missing.length) log(`Booking setup is incomplete, missing: ${missing.join(', ')}`);
    return !missing.length;
  };
  const needs = site => ['BOOKING_SECRET', 'RESEND_API_KEY', 'BOOKING_FROM', site.hostEmailEnv];
  const notReady = () => fail(503, 'Booking requests are not available right now.');
  const origin = () => env.PUBLIC_ORIGIN || (env.VERCEL_ENV === 'preview' && env.VERCEL_URL ? `https://${env.VERCEL_URL}` : 'https://vebinio.vercel.app');

  // Sends every unsent request for a site, so one email outage heals itself.
  async function notify(siteId) {
    const site = sites[siteId];
    const unsent = await query(`select ${COLS} from booking_requests where site = $1 and notified_at is null order by created_at desc limit 5`, [siteId]);
    for (const r of unsent) {
      try {
        const link = `${origin()}/us/request/#${encodeURIComponent(makeToken(env.BOOKING_SECRET, r.id))}`;
        await sendEmail({ env, fetch }, { id: r.id, to: env[site.hostEmailEnv], replyTo: r.email, ...hostEmail(site, r, link) });
        await query('update booking_requests set notified_at = now() where id = $1', [r.id]);
      } catch (e) {
        log(`Booking ${r.id} is saved but the host email failed: ${e.message}`);
      }
    }
  }

  async function availability(request) {
    const id = new URL(request.url).searchParams.get('site'), site = findSite(id);
    if (!site) return fail(404, 'Unknown site.');
    const today = todayIn(site.timeZone, now());
    // Without the accounts there is nothing to read, and the page must not pretend to send.
    const live = needs(site).every(n => env[n]);
    const rows = !live ? [] : await query('select unit, night::text from booked_nights where site = $1 and night >= $2::date', [id, today]);
    const end = new Date(Date.parse(today) + 400 * 864e5).toISOString().slice(0, 10), days = nightsBetween(today, end);
    const busy = {};
    for (const [u, unit] of Object.entries(site.units))
      busy[u] = [...new Set([...days.filter(d => sampleBusy(unit, d)), ...rows.filter(r => r.unit === u).map(r => r.night)])].sort();
    return json({ busy, live });
  }

  async function create(request) {
    const { body, bad } = await readBody(request);
    if (bad) return bad;
    const site = findSite(body.site);
    if (!site) return fail(404, 'Unknown site.');
    if (body.website) return json({ ok: true }, 201);
    const { errors, value: v } = validateRequest(site, body, now());
    if (errors) return fail(400, Object.values(errors)[0], { fields: errors });
    if (!ready(needs(site))) return notReady();

    const ip = keyed(env.BOOKING_SECRET, 'ip', request.headers.get('x-real-ip') ?? 'unknown');
    const [{ n }] = await query("select count(*)::int as n from booking_requests where ip_hash = $1 and created_at > now() - interval '1 hour'", [ip]);
    if (n >= PER_HOUR) return fail(429, 'Too many requests. Please try again in an hour.');

    const taken = await query('select 1 from booked_nights where site = $1 and unit = $2 and night >= $3::date and night < $4::date limit 1', [body.site, v.unit, v.arrival, v.departure]);
    if (taken.length || nightsBetween(v.arrival, v.departure).some(d => sampleBusy(site.units[v.unit], d))) return fail(409, TAKEN);

    await query(
      'insert into booking_requests (id, site, unit, arrival, departure, guests, name, email, phone, note, total, ip_hash) values ($1, $2, $3, $4::date, $5::date, $6, $7, $8, $9, $10, $11, $12)',
      [randomUUID(), body.site, v.unit, v.arrival, v.departure, v.guests, v.name, v.email, v.phone, v.note, v.total, ip]);
    try { await notify(body.site); } catch (e) { log(`Could not check for unsent booking emails: ${e.message}`); }
    return json({ ok: true, total: v.total }, 201);
  }

  // Each change is one SQL statement, so the status and the booked nights always move together.
  const ACCEPT = `with r as (update booking_requests set status = 'accepted', decided_at = now() where id = $1 and status = 'pending' returning id, site, unit, arrival, departure)
    insert into booked_nights (site, unit, night, request_id) select site, unit, arrival + i, id from r, generate_series(0, departure - arrival - 1) i`;
  const DECLINE = `with r as (update booking_requests set status = 'declined', decided_at = now() where id = $1 and status <> 'declined' returning id)
    delete from booked_nights where request_id in (select id from r)`;

  async function decision(request) {
    const { body, bad } = await readBody(request);
    if (bad) return bad;
    if (!ready(['BOOKING_SECRET'])) return notReady();
    const id = readToken(env.BOOKING_SECRET, body.token);
    if (!id) return fail(404, 'This link is not valid.');
    if (!['view', 'accept', 'decline'].includes(body.action)) return fail(400, 'Unknown action.');
    try {
      if (body.action === 'accept') await query(ACCEPT, [id]);
      if (body.action === 'decline') await query(DECLINE, [id]);
    } catch (e) {
      if (e.code === '23505') return fail(409, 'These dates overlap a booking you already accepted.');
      throw e;
    }
    const [r] = await query(`select ${COLS} from booking_requests where id = $1`, [id]);
    if (!r) return fail(404, 'This request no longer exists.');
    const site = sites[r.site];
    return json({ request: { ...r, siteName: site?.name ?? r.site, unitName: site?.units[r.unit]?.name ?? r.unit } });
  }

  const safe = fn => async request => {
    try { return await fn(request); } catch (e) {
      log(`Booking error: ${e.code ?? ''} ${e.message}`);
      return fail(500, 'Something went wrong on our side. Please try again.');
    }
  };
  return { availability: safe(availability), create: safe(create), decision: safe(decision) };
}
