import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowLeft } from 'lucide-react';
import { LiveMascot, LoadingScreen } from './Mascot';
function reloadOnMissingChunk<T>(load: () => Promise<T>) {
  return () => load().catch(error => {
    if (!sessionStorage.getItem('pm-chunk-reload')) {
      sessionStorage.setItem('pm-chunk-reload', '1');
      location.reload();
      return new Promise<T>(() => {});
    }
    throw error;
  });
}
const Landing = lazy(reloadOnMissingChunk(() => import('./Landing').then(module => ({ default: module.Landing }))));
const loadApp = reloadOnMissingChunk(() => import('../App'));
// Background warm-up while the user types; a failure here must never reload the page.
const prefetchApp = () => import('../App').catch(() => undefined);
import { auth, googleCallback, initialize, startGoogleLogin } from '../auth';
import { errorMessage } from '../api/client';
const App = lazy(loadApp);
const Admin = lazy(reloadOnMissingChunk(() => import('../Admin')));
const adminLink = /^\/admin\/?$/.test(location.pathname);

// Email links (confirmation, password reset) skip the landing page.
const arrivedFromLink = /^\/(confirm|reset-password)/.test(location.pathname) || new URLSearchParams(location.search).has('code');
const startup = initialize().then(reset => ({ reset, error: '' }), error => ({ reset: false, error: errorMessage(error) }));
const labels = { login: 'Sign in', register: 'Create account', forgot: 'Send reset link', reset: 'Save new password' };
type Mode = keyof typeof labels;

export function AuthGate() {
  const [session, setSession] = useState<Session | null>();
  const [mode, setMode] = useState<Mode>('login');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [landing, setLanding] = useState(!arrivedFromLink && !googleCallback && !adminLink);
  // The workspace mounts hidden and is revealed only once it has loaded (or reported an error),
  // so signing in never flashes a blank or half-loaded page.
  const [appReady, setAppReady] = useState(false);
  const [viaForm, setViaForm] = useState(false);
  const [shy, setShy] = useState(false);
  const userId = session?.user.id;
  const isAdmin = session?.user.app_metadata?.pm_retrieval_admin === true;
  useEffect(() => {
    if (session === undefined || mode === 'reset') return;
    if (isAdmin && location.pathname !== '/admin') history.replaceState(null, '', '/admin');
    if (!isAdmin && location.pathname.startsWith('/admin')) history.replaceState(null, '', '/');
  }, [session, mode, isAdmin]);
  useEffect(() => { setAppReady(false); }, [userId]);

  useEffect(() => {
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    startup.then(result => {
      if (disposed) return;
      setError(result.error);
      if (!auth) return setSession(null);
      if (result.reset) setMode('reset');
      const { data } = auth.onAuthStateChange((event, next) => {
        if (disposed) return;
        setSession(next);
        if (event === 'SIGNED_OUT') {
          history.replaceState(null, '', '/');
          window.scrollTo({ top: 0, behavior: 'instant' });
          setLanding(true);
          setViaForm(false);
          setMode('login');
          setNotice('');
          setError('');
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
    });
    return () => {
      disposed = true;
      unsubscribe?.();
    };
  }, []);

  function switchTo(next: Mode) {
    setMode(next);
    setNotice('');
    setError('');
  }

  async function signOut() {
    const { error } = await auth.signOut({ scope: 'local' });
    if (error) setError(error.message);
  }

  useEffect(() => {
    if (session === null && !landing) void prefetchApp();
  }, [session, landing]);

  async function googleLogin() {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await startGoogleLogin();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get('email') ?? '').trim();
    const password = String(fields.get('password') ?? '');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'register') {
        const { error, data } = await auth.signUp({ email, password, options: {
          emailRedirectTo: `${location.origin}/confirm`,
          data: { display_name: String(fields.get('name')).trim() },
        } });
        if (error) throw error;
        if (!data.session) {
          switchTo('login');
          setNotice('Check your email. Open the confirmation link in this browser.');
        }
      } else if (mode === 'forgot') {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` });
        if (error) throw error;
        setNotice('If registered, check your email and open the reset link in this browser.');
      } else if (mode === 'reset') {
        if (password !== fields.get('repeat')) throw new Error('Passwords do not match.');
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
        setMode('login');
      } else {
        setViaForm(true);
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) {
          setViaForm(false);
          throw error;
        }
      }
      form.reset();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (session === undefined && adminLink) return <p className="p-6" role="status">Restoring session…</p>;
  if (session === undefined) return <LoadingScreen message="Restoring session…" />;
  const showApp = !!session && mode !== 'reset';
  if (!showApp && landing && mode !== 'reset') return <Suspense fallback={<LoadingScreen message="Loading…" />}>
    <Landing onSignIn={() => { setLanding(false); switchTo('login'); }} onRegister={() => { setLanding(false); switchTo('register'); }} />
  </Suspense>;
  if (showApp && isAdmin) return <Suspense fallback={<p className="p-6" role="status">Opening dashboard…</p>}>
    <Admin key={session.user.id} onLogout={signOut} logoutError={error} />
  </Suspense>;
  if (showApp) return (
    <>
      {error && <div role="alert" className="fixed top-2 right-2 z-[100] bg-rose-50 border border-rose-200 rounded-xl p-3 text-rose-800">{error}</div>}
      <div className={`pm-app-host ${appReady ? '' : 'is-pending'}`} aria-hidden={appReady ? undefined : true}>
        <Suspense fallback={null}>
          <App key={session.user.id} user={session.user} onLogout={signOut} onReady={() => setAppReady(true)} />
        </Suspense>
      </div>
      {!appReady && (viaForm ? renderAuth(true) : <LoadingScreen message="Opening your workspace…" />)}
    </>
  );
  return renderAuth(false);

  function renderAuth(pending: boolean) {
    const field = 'mt-2 block w-full bg-white border border-[#e6e8ec] rounded-xl px-4 py-3 text-[15px] outline-none focus:border-[#9fd0ff] focus:shadow-[0_0_0_4px_rgba(59,155,255,.12)]';
    return (
      <main className="pm-auth">
        <button type="button" className="pm-auth-back" onClick={() => setLanding(true)}><ArrowLeft size={16} />Back to home</button>
        <section className="pm-auth-card">
          <div className="pm-auth-brand"><LiveMascot size={64} mood={busy || pending ? 'thinking' : error ? 'sad' : notice ? 'happy' : shy ? 'shy' : 'idle'} /><span>ProjectMind AI</span></div>
          <h1 className={mode === 'login' || mode === 'register' ? 'mb-5' : undefined}>{labels[mode]}</h1>
          {mode === 'forgot' && <p className="pm-auth-sub">Enter your email and we will send you a reset link.</p>}
          {mode === 'reset' && <p className="pm-auth-sub">Choose a new password for your account.</p>}
          {notice && <p role="status" className="pm-auth-notice">{notice}</p>}
          {error && <p role="alert" className="pm-auth-error">{error}</p>}
          <form key={mode} onSubmit={submit}
              onFocus={event => setShy(['password', 'repeat'].includes((event.target as Element).getAttribute('name') ?? ''))}
              onBlur={() => setShy(false)}>
            <fieldset disabled={busy || pending || !auth} className="space-y-4 text-sm font-medium text-[#3b414c]">
              {(mode === 'login' || mode === 'register') && <>
                <button type="button" className="pm-btn pm-btn-ghost w-full justify-center min-h-11" onClick={googleLogin}>
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
                    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.49h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.63Z" />
                    <path fill="#34A853" d="M9 18c2.43 0 4.47-.81 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.95v2.33A9 9 0 0 0 9 18Z" />
                    <path fill="#FBBC05" d="M3.96 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.95a9 9 0 0 0 0 8.08Z" />
                    <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .95 4.96l3.01 2.33C4.67 5.16 6.66 3.58 9 3.58Z" />
                  </svg>
                  Continue with Google
                </button>
                <div className="flex items-center gap-3 text-xs text-slate-500"><hr className="flex-1 border-slate-200" />or use email<hr className="flex-1 border-slate-200" /></div>
              </>}
              {mode === 'register' && <label className="block">Display name<input className={field} name="name" required maxLength={60} autoComplete="name" /></label>}
              {mode !== 'reset' && <label className="block">Email<input className={field} name="email" type="email" required autoComplete="email" /></label>}
              {mode !== 'forgot' && <label className="block">Password<input className={field} name="password" type="password" required minLength={mode === 'login' ? 1 : 8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}
              {mode === 'reset' && <label className="block">Confirm password<input className={field} name="repeat" type="password" required autoComplete="new-password" /></label>}
              <button className="pm-btn pm-btn-dark w-full justify-center py-3.5 text-[15px]">{pending ? 'Opening your workspace…' : busy ? 'Please wait…' : labels[mode]}</button>
              <div className="flex justify-between text-[#1677e6] font-semibold">
                {mode === 'login' ? <>
                  <button type="button" onClick={() => switchTo('forgot')}>Forgot password?</button>
                  <button type="button" onClick={() => switchTo('register')}>Create account</button>
                </> : <button type="button" onClick={() => mode === 'reset' ? signOut() : switchTo('login')}>Back to sign in</button>}
              </div>
            </fieldset>
          </form>
        </section>
      </main>
    );
  }
}
