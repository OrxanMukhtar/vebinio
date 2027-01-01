import { createHmac, timingSafeEqual } from 'node:crypto';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const keyed = (secret, purpose, text) => createHmac('sha256', secret).update(`${purpose}:${text}`).digest('base64url');

export const makeToken = (secret, id) => `${id}.${keyed(secret, 'decision', id)}`;

/** Returns the request id, or null when the token was not made by us. */
export function readToken(secret, token) {
  if (typeof token !== 'string') return null;
  const [id, mac = ''] = token.split('.');
  if (!UUID.test(id)) return null;
  const want = Buffer.from(keyed(secret, 'decision', id)), got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}
