import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const workspaceClient = url && key ? createClient(url, key, {
  auth: { flowType: 'pkce', detectSessionInUrl: false, autoRefreshToken: true, persistSession: true },
}) : null;
export const auth = workspaceClient?.auth ?? null;

export const googleCallback = location.pathname === '/auth/callback';

export async function startGoogleLogin() {
  if (!auth) throw new Error('Supabase is not configured.');
  // Avoid navigating to a raw API error while the provider is disabled.
  const settings = await fetch(`${url}/auth/v1/settings`, {
    headers: { apikey: key }, cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (!settings.ok || !(await settings.json()).external?.google) {
    throw new Error('Google sign-in is currently unavailable. Please use email instead.');
  }
  const { error } = await auth.signInWithOAuth({
    provider: 'google', options: { redirectTo: `${location.origin}/auth/callback` },
  });
  if (error) throw error;
}

// Consume email and OAuth links once, even in React StrictMode.
export async function initialize() {
  for (const name of ['projects', 'user', 'active_chat_id', 'active_project_id', 'api_base_url']) {
    localStorage.removeItem(`valkyrie_${name}`);
  }
  if (!auth) throw new Error('Supabase is not configured.');
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const reset = location.pathname === '/reset-password';
  if (googleCallback || reset || location.pathname === '/confirm' || code) {
    history.replaceState(null, '', '/');
    if (googleCallback && !code) throw new Error('Google sign-in was not completed. Please try again.');
    if (!code) throw new Error('Invalid or expired link. Request a new email.');
    const { error } = await auth.exchangeCodeForSession(code);
    if (error) throw new Error(googleCallback ? 'Google sign-in failed. Please try again in this browser.' : 'Request a new link and open it in the same browser.');
    return reset;
  }
  return false;
}
