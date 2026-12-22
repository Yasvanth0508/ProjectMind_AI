/// <reference types="vite/client" />
import { auth } from '../auth';

const base = (import.meta.env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:8000').replace(/\/+$/, '');

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Request failed. Please retry.';
}

export async function request(path: string, init: RequestInit = {}) {
  const session = (await auth?.getSession())?.data.session;
  if (!session) throw new Error('Sign in to continue.');
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${session.access_token}`);
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      signal: AbortSignal.timeout((path.endsWith('/retry') || ['/upload', '/stream-chat'].includes(path)) ? 300000 : 20000),
      ...init, redirect: 'error', headers,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('Request timed out. Check the workspace before retrying.');
    }
    throw new Error('Cannot reach the ProjectMind server. Check your connection and retry.');
  }
  if (response.status === 401 && (await auth.getSession()).data.session?.access_token === session.access_token) {
    await auth.signOut({ scope: 'local' });
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === 'string' ? body.detail : `Server request failed (${response.status}).`);
  }
  return response;
}

export async function jsonRequest(path: string, init?: RequestInit) {
  const response = await request(path, init);
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== 'object' || data.error) throw new Error('Unexpected response from ProjectMind.');
  return data;
}

export function records(value: unknown): Record<string, any>[] {
  if (!Array.isArray(value) || !value.every(row => row?.id)) throw new Error('Invalid records from server.');
  return value;
}

export async function save(path: string, key: string, body: object, method = 'POST') {
  const data = await jsonRequest(path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const [row] = records(data[key]);
  if (!row) throw new Error('The server did not confirm the save.');
  return row;
}
