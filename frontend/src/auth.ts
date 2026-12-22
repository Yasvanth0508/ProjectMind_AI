import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const auth = url && key ? createClient(url, key, {
  auth: { flowType: 'pkce', detectSessionInUrl: false, autoRefreshToken: true, persistSession: true },
}).auth : null;

// Consume email links once, even in React StrictMode.
export async function initialize() {
  for (const name of ['projects', 'user', 'active_chat_id', 'active_project_id', 'api_base_url']) {
    localStorage.removeItem(`valkyrie_${name}`);
  }
  if (!auth) throw new Error('Supabase is not configured.');
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const reset = location.pathname === '/reset-password';
  if (reset || location.pathname === '/confirm' || code) {
    history.replaceState(null, '', '/');
    if (!code) throw new Error('Invalid or expired link. Request a new email.');
    const { error } = await auth.exchangeCodeForSession(code);
    if (error) throw new Error('Request a new link and open it in the same browser.');
    return reset;
  }
  return false;
}
