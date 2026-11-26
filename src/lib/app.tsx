// App-wide state: site settings + theme, signed-in user, language and toasts.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, rpc } from './supabase';
import { DEFAULTS, type Settings } from './defaults';
import { translate } from './i18n';
import type { Context } from './types';

const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};
export { store };

type App = {
  settings: Settings; reloadSettings: () => Promise<void>;
  session: Session | null; me: Context | null; ready: boolean; loadError: string; refreshMe: () => Promise<void>;
  can: (p: string) => boolean; logout: () => Promise<void>;
  lang: string; setLang: (l: 'en' | 'hi') => void; t: (s: string) => string;
  mode: 'dark' | 'light'; toggleMode: () => void;
  toast: (msg: string, kind?: 'ok' | 'error') => void;
};
const Ctx = createContext<App>(null as unknown as App);
export const useApp = () => useContext(Ctx);

function merge(rows: { key: string; value: any }[]): Settings {
  const out: any = { ...DEFAULTS };
  for (const r of rows) if (r.key in out) out[r.key] = { ...(DEFAULTS as any)[r.key], ...r.value };
  return out;
}
const HEX = /^#[0-9a-f]{6}$/i;

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => {
    try { return merge(JSON.parse(store.get('bsg-settings') || '[]')); } catch { return DEFAULTS; }
  });
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Context | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [lang, setLangState] = useState(store.get('bsg-lang') || 'en');
  const [userMode, setUserMode] = useState(store.get('bsg-mode'));
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: string }[]>([]);
  const uidRef = useRef<string | null>(null);

  const toast = useCallback((msg: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const reloadSettings = useCallback(async () => {
    const { data, error } = await supabase.from('site_settings').select('key,value');
    if (!error && data) { setSettings(merge(data)); store.set('bsg-settings', JSON.stringify(data)); }
  }, []);

  const refreshMe = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) { setMe(null); setReady(true); return; }
    try {
      const ctx = await rpc<Context | null>('my_context');
      if (!ctx) { await supabase.auth.signOut(); setMe(null); }
      else if (ctx.profile.status !== 'active') { await supabase.auth.signOut(); setMe(null); toast('This account is suspended. Please contact support.', 'error'); }
      else { setMe(ctx); setLangState(ctx.profile.language); }
      setLoadError('');
    } catch (e) { setLoadError((e as Error).message); }
    setReady(true);
  }, [toast]);

  useEffect(() => {
    void reloadSettings();
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      const uid = s?.user.id ?? null;
      if (uid !== uidRef.current || _e === 'INITIAL_SESSION') {
        uidRef.current = uid;
        if (uid) { store.set('bsg-has-account', '1'); setReady(false); }
        // run outside the auth callback to avoid a client deadlock
        setTimeout(() => { void refreshMe(); void reloadSettings(); }, 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [refreshMe, reloadSettings]);

  // Presence heartbeat and fresh balance while the tab is visible.
  useEffect(() => {
    if (!session) return;
    const beat = () => { if (document.visibilityState === 'visible') void supabase.rpc('heartbeat').then(() => refreshMe()); };
    const id = setInterval(beat, 60_000);
    document.addEventListener('visibilitychange', beat);
    void supabase.rpc('heartbeat').then(() => undefined);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', beat); };
  }, [session, refreshMe]);

  const a = settings.appearance;
  const mode = ((a.allow_mode_toggle && userMode) || a.mode) === 'light' ? 'light' : 'dark';

  useEffect(() => {
    const r = document.documentElement;
    const set = (k: string, v: string) => r.style.setProperty(k, v);
    const color = (v: string, d: string) => (HEX.test(v) ? v : d);
    set('--primary', color(a.primary, '#2458ff')); set('--secondary', color(a.secondary, '#8b5cf6'));
    if (mode === 'dark') { set('--bg', color(a.background, '#070a14')); set('--surface', color(a.surface, '#101728')); set('--text', color(a.text, '#eef2ff')); }
    else { set('--bg', '#f2f5fc'); set('--surface', '#ffffff'); set('--text', '#131a2e'); }
    set('--radius', `${Math.min(28, Math.max(0, Number(a.radius) || 0))}px`);
    r.style.fontSize = `${Math.min(19, Math.max(13, Number(a.font_size) || 15))}px`;
    r.dataset.theme = mode; r.dataset.btn = a.button_style;
    const font = a.font === 'System' ? '' : a.font.replace(/[^A-Za-z ]/g, '');
    set('--font', font ? `'${font}', system-ui, sans-serif` : 'system-ui, sans-serif');
    let link = document.getElementById('gfont') as HTMLLinkElement | null;
    if (font) {
      if (!link) { link = document.createElement('link'); link.id = 'gfont'; link.rel = 'stylesheet'; document.head.appendChild(link); }
      link.href = `https://fonts.googleapis.com/css2?family=${font.replace(/ /g, '+')}:wght@400;500;600;700&display=swap`;
    } else link?.remove();
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', mode === 'dark' ? color(a.background, '#070a14') : '#f2f5fc');
  }, [a, mode]);

  // Keep browser tab and installed-app branding in step with settings.
  useEffect(() => {
    const b = settings.branding, app = settings.app;
    document.title = b.site_name;
    document.querySelector('meta[name=description]')?.setAttribute('content', b.description);
    if (b.favicon_url) document.querySelector('link[rel=icon]')?.setAttribute('href', b.favicon_url);
    const abs = (u: string) => new URL(u || '/brand/icon-192.png', location.origin).href;
    document.querySelector('link[rel=apple-touch-icon]')?.setAttribute('href', abs(app.icon_url));
    if (app.name !== DEFAULTS.app.name || app.icon_url !== DEFAULTS.app.icon_url) {
      const manifest = { name: app.name, short_name: app.name.slice(0, 12), start_url: abs('/'), scope: abs('/'), display: 'standalone', background_color: a.background, theme_color: a.background,
        icons: [{ src: abs(app.icon_url), sizes: '192x192' }, { src: abs(app.icon_url), sizes: '512x512' }] };
      document.querySelector('link[rel=manifest]')?.setAttribute('href', 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(manifest)));
    }
  }, [settings.branding, settings.app, a.background]);

  const value = useMemo<App>(() => ({
    settings, reloadSettings, session, me, ready, loadError, refreshMe, toast, lang, mode,
    can: (p) => !!me?.permissions.includes(p),
    logout: async () => { await supabase.auth.signOut(); setMe(null); },
    setLang: (l) => { setLangState(l); store.set('bsg-lang', l); if (me) void supabase.from('profiles').update({ language: l }).eq('id', me.profile.id).then(() => refreshMe()); },
    t: (s) => translate(lang, s),
    toggleMode: () => { const next = mode === 'dark' ? 'light' : 'dark'; setUserMode(next); store.set('bsg-mode', next); },
  }), [settings, reloadSettings, session, me, ready, loadError, refreshMe, toast, lang, mode]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">{toasts.map((x) => <div key={x.id} className={`toast ${x.kind}`}>{x.msg}</div>)}</div>
    </Ctx.Provider>
  );
}
