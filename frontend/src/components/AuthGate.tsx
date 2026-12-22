import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowLeft } from 'lucide-react';
import { LoadingScreen, Mascot } from './Mascot';
import { Landing } from './Landing';
import { auth, initialize } from '../auth';
import { errorMessage } from '../api/client';
const App = lazy(() => import('../App'));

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
  const [landing, setLanding] = useState(!arrivedFromLink);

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
          setLanding(false);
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
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      form.reset();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (session && mode !== 'reset') return (
    <>
      {error && <div role="alert" className="fixed top-2 right-2 z-[100] bg-rose-50 border border-rose-200 rounded-xl p-3 text-rose-800">{error}</div>}
      <Suspense fallback={<LoadingScreen message="Loading workspace…" />}>
        <App key={session.user.id} user={session.user} onLogout={signOut} />
      </Suspense>
    </>
  );
  if (session === undefined) return <LoadingScreen message="Restoring session…" />;
  if (landing && mode !== 'reset') return <Landing
    onSignIn={() => { setLanding(false); switchTo('login'); }}
    onRegister={() => { setLanding(false); switchTo('register'); }} />;

  const field = 'mt-2 block w-full bg-white border border-[#e6e8ec] rounded-xl px-4 py-3 text-[15px] outline-none focus:border-[#9fd0ff] focus:shadow-[0_0_0_4px_rgba(59,155,255,.12)]';
  return (
    <main className="pm-auth">
      <button type="button" className="pm-auth-back" onClick={() => setLanding(true)}><ArrowLeft size={16} />Back to home</button>
      <section className="pm-auth-card">
        <div className="pm-auth-brand"><Mascot size={56} mood={busy ? 'thinking' : 'idle'} className="floating" /><span>ProjectMind AI</span></div>
        <h1>{labels[mode]}</h1>
        <p className="pm-auth-sub">{{
          login: 'Welcome back. Sign in to open your workspace.',
          register: 'Create a free account to start asking your PDFs questions.',
          forgot: 'Enter your email and we will send you a reset link.',
          reset: 'Choose a new password for your account.',
        }[mode]}</p>
        {notice && <p role="status" className="pm-auth-notice">{notice}</p>}
        {error && <p role="alert" className="pm-auth-error">{error}</p>}
        <form key={mode} onSubmit={submit}>
          <fieldset disabled={busy || !auth} className="space-y-4 text-sm font-medium text-[#3b414c]">
            {mode === 'register' && <label className="block">Display name<input className={field} name="name" required maxLength={60} autoComplete="name" /></label>}
            {mode !== 'reset' && <label className="block">Email<input className={field} name="email" type="email" required autoComplete="email" /></label>}
            {mode !== 'forgot' && <label className="block">Password<input className={field} name="password" type="password" required minLength={mode === 'login' ? 1 : 8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}
            {mode === 'reset' && <label className="block">Confirm password<input className={field} name="repeat" type="password" required autoComplete="new-password" /></label>}
            <button className="pm-btn pm-btn-dark w-full justify-center py-3.5 text-[15px]">{busy ? 'Please wait…' : labels[mode]}</button>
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
