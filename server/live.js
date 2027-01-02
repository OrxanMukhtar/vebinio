import { neon } from '@neondatabase/serverless';
import { createApi } from './api.js';
import { createLeads } from './leads.js';

let sql;
const query = (text, params) => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  sql ??= neon(process.env.DATABASE_URL);
  return sql.query(text, params);
};
export const api = createApi({ query, env: process.env });
export const leads = createLeads({ query, env: process.env });
