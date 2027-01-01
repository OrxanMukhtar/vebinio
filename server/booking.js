const DAY = 864e5, MAX_NIGHTS = 30, MAX_AHEAD = 365;

// Dates are plain YYYY-MM-DD strings; UTC is used only for day arithmetic.
const parse = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
  const t = Date.parse(s + 'T00:00:00Z');
  return Number.isNaN(t) || iso(t) !== s ? NaN : t;
};
const iso = t => new Date(t).toISOString().slice(0, 10);

export function nightsBetween(arrival, departure) {
  const nights = [];
  for (let t = parse(arrival), end = parse(departure); t < end; t += DAY) nights.push(iso(t));
  return nights;
}

export const todayIn = (timeZone, now) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

export const sampleBusy = (unit, night) => (unit.sampleBusyDays ?? []).includes(+night.slice(8));

export function validateRequest(site, body, now) {
  const errors = {}, b = body && typeof body === 'object' ? body : {};
  const text = k => (typeof b[k] === 'string' ? b[k].trim() : '');
  const name = text('name'), email = text('email'), phone = text('phone'), note = text('note');
  if (!name || name.length > 100) errors.name = 'Please enter your name.';
  if (email.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) errors.email = 'Please enter a valid email address.';
  const digits = phone.replace(/\D/g, '').length;
  if (digits < 7 || digits > 15 || phone.length > 40) errors.phone = 'Please enter a valid phone number.';
  if (note.length > 1000) errors.note = 'Please keep your note under 1,000 characters.';

  const unit = typeof b.unit === 'string' && Object.hasOwn(site.units, b.unit) ? site.units[b.unit] : null;
  if (!unit) errors.unit = 'Please choose a cabin.';
  else if (!Number.isInteger(b.guests) || b.guests < 1 || b.guests > unit.guests) errors.guests = `${unit.name} sleeps up to ${unit.guests}.`;

  const from = parse(b.arrival), to = parse(b.departure), today = parse(todayIn(site.timeZone, now)), nights = (to - from) / DAY;
  if (!(nights >= 1)) errors.dates = 'Please choose your arrival and departure dates.';
  else if (from < today) errors.dates = 'That arrival date has already passed.';
  else if (nights > MAX_NIGHTS) errors.dates = `Stays can be up to ${MAX_NIGHTS} nights.`;
  else if (from > today + MAX_AHEAD * DAY) errors.dates = 'Please choose dates within the next year.';

  if (Object.keys(errors).length) return { errors };
  return { value: { unit: b.unit, arrival: b.arrival, departure: b.departure, guests: b.guests, name, email, phone, note, total: unit.price * nights + site.cleaning } };
}
