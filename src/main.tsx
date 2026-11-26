import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp, store } from './lib/app';
import { ErrorBoundary, ErrorState, Spinner } from './lib/ui';
import { supabase } from './lib/supabase';
import { Shell } from './layout/Shell';
import { Auth, Forgot, ChangePassword } from './pages/Auth';
import { Home, Lobby, Live } from './pages/Home';
import { History, Profile, Notifications, Support, LegalPage, GetApp } from './pages/Account';
import './styles.css';

const GamePage = lazy(() => import('./games/GamePage'));
const Admin = lazy(() => import('./admin/Admin'));

function Private() {
  const { ready, session, me, loadError, refreshMe, logout } = useApp();
  const loc = useLocation();
  if (!ready) return <div className="boot"><Spinner /></div>;
  if (!session) return <Navigate to={store.get('bsg-has-account') ? '/login' : '/signup'} replace />;
  if (!me) return <div className="boot">{loadError ? <><ErrorState message={loadError} retry={() => void refreshMe()} /><button className="btn ghost" onClick={() => void logout()}>Logout</button></> : <Spinner />}</div>;
  if (me.profile.must_change_password) return <ChangePassword forced />;
  return (
    <Shell>
      <ErrorBoundary key={loc.pathname}>
        <Suspense fallback={<Spinner />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/lobby" element={<Lobby />} />
            <Route path="/live" element={<Live />} />
            <Route path="/game/:slug" element={<GamePage />} />
            <Route path="/history" element={<History />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/support" element={<Support />} />
            <Route path="/get-app" element={<GetApp />} />
            <Route path="/page/:slug" element={<LegalPage />} />
            <Route path="*" element={<ErrorState message="Page not found." />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </Shell>
  );
}

function Root() {
  const { session } = useApp();
  return (
    <Routes>
      <Route path="/signup" element={session ? <Navigate to="/" replace /> : <Auth mode="signup" />} />
      <Route path="/login" element={session ? <Navigate to="/" replace /> : <Auth mode="login" />} />
      <Route path="/forgot" element={session ? <Navigate to="/" replace /> : <Forgot />} />
      <Route path="/admin/*" element={<ErrorBoundary><Suspense fallback={<div className="boot"><Spinner /></div>}><Admin /></Suspense></ErrorBoundary>} />
      {/* Legal pages are readable before signing up */}
      {!session && <Route path="/page/:slug" element={<div className="public-page"><LegalPage /></div>} />}
      {!session && <Route path="/get-app" element={<div className="public-page"><GetApp /></div>} />}
      <Route path="/*" element={<Private />} />
    </Routes>
  );
}

window.addEventListener('unhandledrejection', (e) => {
  void supabase.rpc('log_error', { p_message: String(e.reason?.message ?? e.reason), p_context: { path: location.pathname } }).then(() => undefined);
});
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined));

createRoot(document.getElementById('root')!).render(
  <StrictMode><ErrorBoundary><BrowserRouter><AppProvider><Root /></AppProvider></BrowserRouter></ErrorBoundary></StrictMode>,
);
