import { Component, useCallback, useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { supabase } from './supabase';
import { uploadImage } from './upload';
import { useApp } from './app';

export const Spinner = ({ label = 'Loading…' }) => <div className="state"><span className="spinner" /><span>{label}</span></div>;
export const Empty = ({ children }: { children: ReactNode }) => <div className="state muted">{children}</div>;
export const ErrorState = ({ message, retry }: { message: string; retry?: () => void }) => (
  <div className="state error-box" role="alert"><span>{message}</span>{retry && <button className="btn ghost" onClick={retry}>Try again</button>}</div>
);

/** Loads async data with loading / error / reload handling. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const n = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    try { const data = await fn(); if (n === seq.current) setState({ data, loading: false }); }
    catch (e) { if (n === seq.current) setState({ loading: false, error: (e as Error).message }); }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void reload(); return () => { seq.current++; }; }, [reload]);
  return { ...state, reload };
}
export function Loaded<T>({ q, children }: { q: { data?: T; error?: string; loading: boolean; reload: () => void }; children: (d: T) => ReactNode }) {
  if (q.error) return <ErrorState message={q.error} retry={q.reload} />;
  if (q.data === undefined) return <Spinner />;
  return <>{children(q.data)}</>;
}

/** Button that disables itself while its async action runs and reports errors as a toast. */
export function Btn({ onClick, done, children, className = '', disabled, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { onClick?: () => unknown; done?: string }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  return (
    <button type="button" {...rest} className={`btn ${className}`} disabled={busy || disabled} aria-busy={busy}
      onClick={async () => { if (!onClick) return; setBusy(true); try { await onClick(); if (done) toast(done); } catch (e) { toast((e as Error).message, 'error'); } finally { if (alive.current) setBusy(false); } }}>
      {busy && <span className="spinner small" />}{children}
    </button>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', h); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, []);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close">✕</button></header>
        {children}
      </div>
    </div>
  );
}

export type Field = {
  key: string; label: string; help?: string; placeholder?: string;
  type?: 'text' | 'textarea' | 'number' | 'bool' | 'select' | 'color' | 'image' | 'list';
  options?: [string, string][];
};

export function ImageInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <div className="image-input">
      {value ? <img src={value} alt="preview" /> : <div className="thumb-empty">No image</div>}
      <div className="grow">
        <input value={value} placeholder="Image URL (or upload)" onChange={(e) => onChange(e.target.value)} />
        <div className="row">
          <label className="btn ghost small">{busy ? 'Uploading…' : 'Upload'}
            <input type="file" hidden accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon" disabled={busy}
              onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true);
                try { onChange(await uploadImage(f)); toast('Image uploaded. Remember to save.'); } catch (x) { toast((x as Error).message, 'error'); } finally { setBusy(false); } }} />
          </label>
          {value && <button type="button" className="btn ghost small" onClick={() => onChange('')}>Remove</button>}
        </div>
      </div>
    </div>
  );
}

export function Fields({ fields, value, onChange }: { fields: Field[]; value: Record<string, any>; onChange: (v: Record<string, any>) => void }) {
  return (
    <div className="fields">
      {fields.map((f) => {
        const v = value[f.key];
        const set = (x: unknown) => onChange({ ...value, [f.key]: x });
        if (f.type === 'bool') return <label key={f.key} className="switch-row"><span>{f.label}{f.help && <small>{f.help}</small>}</span><input type="checkbox" className="switch" checked={!!v} onChange={(e) => set(e.target.checked)} /></label>;
        const wide = f.type === 'textarea' || f.type === 'image' || f.type === 'list';
        return (
          <div key={f.key} className={`field ${wide ? 'full' : ''}`}>
            <label htmlFor={`f-${f.key}`}>{f.label}</label>
            {f.type === 'textarea' ? <textarea id={`f-${f.key}`} rows={f.key === 'content' ? 16 : 4} value={v ?? ''} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />
              : f.type === 'select' ? <select id={`f-${f.key}`} value={v ?? ''} onChange={(e) => set(e.target.value)}>{f.options!.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              : f.type === 'image' ? <ImageInput value={v ?? ''} onChange={set} />
              : f.type === 'color' ? <div className="row"><input type="color" value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'} onChange={(e) => set(e.target.value)} /><input id={`f-${f.key}`} value={v ?? ''} onChange={(e) => set(e.target.value)} /></div>
              : f.type === 'list' ? <input id={`f-${f.key}`} value={Array.isArray(v) ? v.join(',') : v ?? ''} placeholder="Comma separated" onChange={(e) => set(e.target.value.split(','))} />
              : <input id={`f-${f.key}`} type={f.type === 'number' ? 'number' : 'text'} value={v ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />}
            {f.help && <small>{f.help}</small>}
          </div>
        );
      })}
    </div>
  );
}

const fmt = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) return new Date(v).toLocaleString();
  return String(v);
};
export function Table({ rows, columns, actions }: { rows: Record<string, any>[]; columns?: [string, string][]; actions?: (r: any) => ReactNode }) {
  if (!rows.length) return <Empty>No records yet.</Empty>;
  const cols = columns ?? Object.keys(rows[0]).map((k) => [k, k.replace(/_/g, ' ')] as [string, string]);
  return (
    <div className="table-wrap"><table>
      <thead><tr>{cols.map(([k, l]) => <th key={k}>{l}</th>)}{actions && <th />}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={r.id ?? i}>{cols.map(([k]) => <td key={k} data-label={k}>{fmt(r[k])}</td>)}{actions && <td className="actions">{actions(r)}</td>}</tr>)}</tbody>
    </table></div>
  );
}
export const Pager = ({ page, setPage, count, size }: { page: number; setPage: (n: number) => void; count: number; size: number }) => (
  <div className="row pager"><button className="btn ghost small" disabled={page === 0} onClick={() => setPage(page - 1)}>← Previous</button><span className="muted">Page {page + 1}</span><button className="btn ghost small" disabled={count < size} onClick={() => setPage(page + 1)}>Next →</button></div>
);

export function downloadFile(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function toCsv(rows: Record<string, any>[]) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = "'" + s; // stop spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  return '﻿' + [keys.map(cell).join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\r\n');
}

/** Safe mini-markdown: headings, bullets, quotes and paragraphs. No raw HTML is ever injected. */
export function RichText({ text }: { text: string }) {
  const out: ReactNode[] = []; let list: string[] = [];
  const flush = () => { if (list.length) { const items = list; out.push(<ul key={`u${out.length}`}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>); list = []; } };
  text.split('\n').forEach((line, i) => {
    if (/^\s*[-*] /.test(line)) return void list.push(line.replace(/^\s*[-*] /, ''));
    flush();
    if (/^## /.test(line)) out.push(<h3 key={i}>{line.slice(3)}</h3>);
    else if (/^# /.test(line)) out.push(<h2 key={i}>{line.slice(2)}</h2>);
    else if (/^> /.test(line)) out.push(<blockquote key={i}>{line.slice(2)}</blockquote>);
    else if (line.trim()) out.push(<p key={i}>{line}</p>);
  });
  flush();
  return <div className="rich">{out}</div>;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch(e: Error) { void supabase.rpc('log_error', { p_message: e.message, p_context: { path: location.pathname } }).then(() => undefined); }
  render() {
    return this.state.error ? <ErrorState message="Something went wrong on this screen." retry={() => location.reload()} /> : this.props.children;
  }
}
export const timeAgo = (d: string) => new Date(d).toLocaleString();
