import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { supabase, api } from '../lib/supabase';
import { useApp } from '../lib/app';
import { COUNTRIES } from '../lib/defaults';

function Layout({ children, bg, logo }: { children: ReactNode; bg: string; logo: string }) {
  const { settings } = useApp();
  const a = settings.auth_pages;
  return (
    <div className="auth" style={bg ? { backgroundImage: `linear-gradient(rgba(5,8,18,.78),rgba(5,8,18,.88)),url("${encodeURI(bg)}")` } : undefined}>
      <div className="auth-promo" style={a.promo_image ? { backgroundImage: `linear-gradient(transparent 40%,rgba(5,8,18,.9)),url("${encodeURI(a.promo_image)}")` } : undefined}>
        {!a.promo_image && <div className="orbs"><i /><i /><i /></div>}
        <div className="promo-text"><h2>{a.promo_title}</h2><p>{a.promo_text}</p></div>
      </div>
      <div className="auth-side">
        <div className="auth-card">
          {logo && <span className="logo-chip big"><img src={logo} alt={settings.branding.site_name} /></span>}
          {!logo && <div className="site-name">{settings.branding.site_name}</div>}
          {children}
          <small className="muted center">{a.footer_text}</small>
        </div>
      </div>
    </div>
  );
}

function Password({ id, label, value, onChange, auto }: { id: string; label: string; value: string; onChange: (v: string) => void; auto: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="field full"><label htmlFor={id}>{label}</label>
      <div className="with-btn"><input id={id} type={show ? 'text' : 'password'} value={value} autoComplete={auto} required maxLength={72} onChange={(e) => onChange(e.target.value)} />
        <button type="button" onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button></div>
    </div>
  );
}
function Mobile({ cc, setCc, mobile, setMobile, label }: { cc: string; setCc: (v: string) => void; mobile: string; setMobile: (v: string) => void; label: string }) {
  return (
    <div className="field full"><label htmlFor="mobile">{label}</label>
      <div className="phone"><select value={cc} onChange={(e) => setCc(e.target.value)} aria-label="Country code">{COUNTRIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <input id="mobile" inputMode="numeric" autoComplete="tel-national" required value={mobile} maxLength={15} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} /></div>
    </div>
  );
}
function Otp({ cc, mobile, purpose, otp, setOtp, onError }: { cc: string; mobile: string; purpose: 'signup' | 'reset'; otp: string; setOtp: (v: string) => void; onError: (m: string) => void }) {
  const { toast } = useApp();
  const [wait, setWait] = useState(0), [busy, setBusy] = useState(false);
  useEffect(() => { if (!wait) return; const id = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(id); }, [wait]);
  return (
    <div className="field full"><label htmlFor="otp">OTP</label>
      <div className="with-btn"><input id="otp" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
        <button type="button" disabled={busy || wait > 0 || mobile.length < 6} onClick={async () => { setBusy(true); onError('');
          try { const r = await api('auth-api', { action: 'request_otp', country_code: cc, mobile, purpose }); toast(r.message); setWait(60); } catch (e) { onError((e as Error).message); } finally { setBusy(false); } }}>
          {wait ? `Resend in ${wait}s` : busy ? 'Sending…' : 'Send OTP'}</button></div>
    </div>
  );
}

export function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const { settings, toast } = useApp();
  const a = settings.auth_pages, signup = mode === 'signup';
  const [f, setF] = useState({ user_id: '', mobile: '', password: '', confirm: '', identifier: '', otp: '' });
  const [cc, setCc] = useState('+91');
  const [terms, setTerms] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [avail, setAvail] = useState<'' | 'checking' | 'yes' | 'no'>('');
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  useEffect(() => setError(''), [mode]);
  useEffect(() => {
    if (!signup || !/^(?=.*[a-z])[a-z0-9_]{4,20}$/.test(f.user_id)) return setAvail('');
    setAvail('checking'); let live = true;
    const id = setTimeout(() => api('auth-api', { action: 'check_user_id', user_id: f.user_id }).then((r) => live && setAvail(r.available ? 'yes' : 'no'), () => live && setAvail('')), 600);
    return () => { live = false; clearTimeout(id); };
  }, [f.user_id, signup]);

  async function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    if (signup) {
      if (avail === 'no') return setError('That User ID is already taken.');
      if (f.password !== f.confirm) return setError('Passwords do not match.');
      if (!terms) return setError('Please accept the Terms and Privacy Policy.');
    }
    setBusy(true);
    try {
      const r = await api('auth-api', signup
        ? { action: 'signup', user_id: f.user_id, country_code: cc, mobile: f.mobile, password: f.password, confirm_password: f.confirm, accept_terms: terms, otp: f.otp }
        : { action: 'login', identifier: f.identifier, password: f.password });
      const { error } = await supabase.auth.setSession(r.session);
      if (error) throw new Error(error.message);
      toast(signup ? 'Account created. Welcome!' : a.welcome_text);
    } catch (x) { setError((x as Error).message); setBusy(false); }
  }

  return (
    <Layout bg={signup ? a.signup_bg : a.login_bg} logo={signup ? settings.branding.signup_logo_url : settings.branding.login_logo_url}>
      <div className="tabs"><Link to="/signup" className={signup ? 'active' : ''}>Sign up</Link><Link to="/login" className={signup ? '' : 'active'}>Login</Link></div>
      <h1>{signup ? a.signup_heading : a.login_heading}</h1>
      {!signup && <p className="muted center">{a.welcome_text}</p>}
      {signup && !settings.auth.signup_enabled ? <p className="error-box">New registrations are closed right now.</p> : (
        <form onSubmit={submit} className="fields" noValidate={false}>
          {signup ? <>
            <div className="field full"><label htmlFor="uid">{a.label_user_id}</label>
              <input id="uid" autoComplete="username" required minLength={4} maxLength={20} autoCapitalize="none" spellCheck={false} value={f.user_id} onChange={(e) => set('user_id')(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} />
              <small className={avail === 'yes' ? 'good' : avail === 'no' ? 'bad' : ''}>{avail === 'yes' ? '✓ Available' : avail === 'no' ? '✕ Already taken' : avail === 'checking' ? 'Checking…' : a.help_text}</small></div>
            <Mobile cc={cc} setCc={setCc} mobile={f.mobile} setMobile={set('mobile')} label={a.label_mobile} />
            <Password id="pw" label={a.label_password} value={f.password} onChange={set('password')} auto="new-password" />
            <Password id="pw2" label={a.label_confirm} value={f.confirm} onChange={set('confirm')} auto="new-password" />
            <small className="full muted">At least 8 characters with letters and numbers.</small>
            {settings.auth.otp_enabled && <Otp cc={cc} mobile={f.mobile} purpose="signup" otp={f.otp} setOtp={set('otp')} onError={setError} />}
            <label className="check full"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} required />
              <span>I accept the <Link to="/page/terms" target="_blank">Terms & Conditions</Link> and <Link to="/page/privacy" target="_blank">Privacy Policy</Link>.</span></label>
          </> : <>
            <div className="field full"><label htmlFor="ident">{a.label_user_id} / {a.label_mobile}</label><input id="ident" autoComplete="username" autoCapitalize="none" required value={f.identifier} onChange={(e) => set('identifier')(e.target.value)} /></div>
            <Password id="pw" label={a.label_password} value={f.password} onChange={set('password')} auto="current-password" />
            <Link to="/forgot" className="full right">Forgot Password?</Link>
          </>}
          {error && <div className="error-box full" role="alert">{error}</div>}
          <button className="btn primary full big" disabled={busy}>{busy && <span className="spinner small" />}{signup ? a.signup_button : a.login_button}</button>
        </form>
      )}
    </Layout>
  );
}

export function Forgot() {
  const { settings } = useApp();
  const otpMode = settings.auth.otp_enabled;
  const [cc, setCc] = useState('+91');
  const [f, setF] = useState({ identifier: '', contact: '', mobile: '', otp: '', password: '' });
  const [msg, setMsg] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <Layout bg={settings.auth_pages.login_bg} logo={settings.branding.login_logo_url}>
      <h1>Reset password</h1>
      {msg ? <p className="ok-box" role="status">{msg}</p> : (
        <form className="fields" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError('');
          try { const r = await api('auth-api', otpMode ? { action: 'reset_with_otp', country_code: cc, mobile: f.mobile, otp: f.otp, password: f.password } : { action: 'reset_request', identifier: f.identifier, contact: f.contact }); setMsg(r.message); }
          catch (x) { setError((x as Error).message); } finally { setBusy(false); } }}>
          {otpMode ? <>
            <Mobile cc={cc} setCc={setCc} mobile={f.mobile} setMobile={set('mobile')} label={settings.auth_pages.label_mobile} />
            <Otp cc={cc} mobile={f.mobile} purpose="reset" otp={f.otp} setOtp={set('otp')} onError={setError} />
            <Password id="np" label="New password" value={f.password} onChange={set('password')} auto="new-password" />
          </> : <>
            <p className="full muted">Send a request to support. After verifying that the account is yours, they will give you a temporary password.</p>
            <div className="field full"><label htmlFor="fi">User ID or mobile number</label><input id="fi" required value={f.identifier} onChange={(e) => set('identifier')(e.target.value)} /></div>
            <div className="field full"><label htmlFor="fc">How can support reach you?</label><input id="fc" required maxLength={100} value={f.contact} onChange={(e) => set('contact')(e.target.value)} placeholder="Phone, email or Telegram" /></div>
          </>}
          {error && <div className="error-box full" role="alert">{error}</div>}
          <button className="btn primary full big" disabled={busy}>{busy && <span className="spinner small" />}{otpMode ? 'Change password' : 'Send request'}</button>
        </form>
      )}
      <Link to="/login" className="center">← Back to login</Link>
    </Layout>
  );
}

export function ChangePassword({ forced }: { forced?: boolean }) {
  const { refreshMe, logout, toast } = useApp();
  const [f, setF] = useState({ cur: '', next: '', again: '' });
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const form = (
    <form className="fields" onSubmit={async (e) => { e.preventDefault(); setError('');
      if (f.next !== f.again) return setError('New passwords do not match.');
      setBusy(true);
      try { const r = await api('auth-api', { action: 'change_password', current_password: f.cur, new_password: f.next }); if (r.session) await supabase.auth.setSession(r.session); toast('Password changed.'); setF({ cur: '', next: '', again: '' }); await refreshMe(); }
      catch (x) { setError((x as Error).message); } finally { setBusy(false); } }}>
      <Password id="cur" label={forced ? 'Temporary password' : 'Current password'} value={f.cur} onChange={(cur) => setF({ ...f, cur })} auto="current-password" />
      <Password id="new" label="New password" value={f.next} onChange={(next) => setF({ ...f, next })} auto="new-password" />
      <Password id="again" label="Confirm new password" value={f.again} onChange={(again) => setF({ ...f, again })} auto="new-password" />
      {error && <div className="error-box full" role="alert">{error}</div>}
      <button className="btn primary full" disabled={busy}>{busy && <span className="spinner small" />}Change password</button>
    </form>
  );
  if (!forced) return form;
  return <div className="boot"><div className="auth-card card"><h1>Set a new password</h1><p className="muted center">Your password was reset by support.</p>{form}<button className="btn ghost" onClick={() => void logout()}>Logout</button></div></div>;
}
