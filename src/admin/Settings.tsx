import { useState } from 'react';
import { supabase, must } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Btn, Fields, Loaded, useLoad, type Field } from '../lib/ui';
import { DEFAULTS, FONTS } from '../lib/defaults';
import { enableAudio } from '../lib/sound';

const t = (key: string, label: string, help?: string): Field => ({ key, label, help });
const img = (key: string, label: string): Field => ({ key, label, type: 'image' });
const on = (key: string, label: string, help?: string): Field => ({ key, label, type: 'bool', help });
const num = (key: string, label: string): Field => ({ key, label, type: 'number' });
const area = (key: string, label: string): Field => ({ key, label, type: 'textarea' });
const color = (key: string, label: string): Field => ({ key, label, type: 'color' });
const sel = (key: string, label: string, options: [string, string][]): Field => ({ key, label, type: 'select', options });

const SECTIONS: [string, string, Field[]][] = [
  ['branding', 'Branding', [t('site_name', 'Website name'), area('description', 'Website description'), img('logo_url', 'Website logo'), img('favicon_url', 'Favicon'), img('login_logo_url', 'Login page logo'), img('signup_logo_url', 'Signup page logo'), t('footer_text', 'Footer branding')]],
  ['appearance', 'Appearance', [color('primary', 'Primary colour'), color('secondary', 'Secondary colour'), color('background', 'Background colour'), color('surface', 'Card colour'), color('text', 'Text colour'),
    sel('font', 'Font family', FONTS.map((f) => [f, f])), num('font_size', 'Font size (13-19)'), sel('button_style', 'Button style', [['gradient', 'Gradient'], ['solid', 'Solid'], ['outline', 'Outline'], ['pill', 'Pill']]), num('radius', 'Corner radius (0-28)'),
    sel('mode', 'Default theme', [['dark', 'Dark'], ['light', 'Light']]), on('allow_mode_toggle', 'Let users switch dark / light')]],
  ['auth_pages', 'Login & Signup', [t('login_heading', 'Login heading'), t('signup_heading', 'Signup heading'), t('welcome_text', 'Welcome back text'), img('login_bg', 'Login background'), img('signup_bg', 'Signup background'), img('promo_image', 'Promotional image'), t('promo_title', 'Promotional title'), area('promo_text', 'Promotional text'),
    t('label_user_id', 'User ID label'), t('label_mobile', 'Mobile label'), t('label_password', 'Password label'), t('label_confirm', 'Confirm password label'), t('login_button', 'Login button text'), t('signup_button', 'Signup button text'), t('help_text', 'Help text'), t('footer_text', 'Footer text')]],
  ['homepage', 'Homepage', [t('promo_text', 'Promotional text'), num('banner_seconds', 'Banner slide time (seconds)')]],
  ['menu', 'Menu', []],
  ['contact', 'Contact & Support', [on('telegram_enabled', 'Show Telegram'), t('telegram_url', 'Telegram URL', 'Starts with https://'), on('whatsapp_enabled', 'Show WhatsApp'), t('whatsapp_url', 'WhatsApp URL', 'Example: https://wa.me/91XXXXXXXXXX'), t('support_text', 'Support text'), sel('position', 'Icon position', [['right', 'Bottom right'], ['left', 'Bottom left']]), on('show_mobile', 'Show on mobile'), on('show_desktop', 'Show on desktop'), t('email', 'Support email'), t('phone', 'Support phone'), area('contact_text', 'Contact page text')]],
  ['app', 'Get App', [on('enabled', 'Enable Get App'), t('name', 'App name'), img('icon_url', 'App icon (square PNG)'), area('description', 'App description'), t('android_url', 'Android download URL', 'Add only when a real, tested app exists.'), t('download_page_url', 'Official download page URL', 'The QR code is generated from this URL.'), img('qr_image_url', 'Custom QR image (optional; leave empty for automatic)'),
    on('popup_enabled', 'Show popup'), t('popup_title', 'Popup title'), area('popup_message', 'Popup message'), sel('popup_style', 'Popup appearance', [['bottom', 'Bottom sheet'], ['card', 'Corner card'], ['center', 'Centre']]), t('download_label', 'Download button text'), t('dismiss_label', 'Dismiss button text'), num('delay_seconds', 'Show after (seconds, min 5)'), num('interval_hours', 'Cooldown (hours, min 1)'), num('max_shows', 'Maximum times per device')]],
  ['points', 'Points', [on('enabled', 'Enable entertainment points'), num('signup_bonus', 'Welcome points'), num('play_reward', 'Points per play'), num('win_reward', 'Extra points for a win'), num('daily_game_cap', 'Daily game points limit'), area('notice', 'Points notice')]],
  ['auth', 'Signup & OTP', [on('signup_enabled', 'Allow new registrations'), on('otp_enabled', 'Require OTP', 'Needs a working SMS provider from API Management.'), num('otp_ttl_seconds', 'OTP valid for (seconds)')]],
];

export default function Settings() {
  const [tab, setTab] = useState('branding');
  const q = useLoad(() => Promise.all([must<any[]>(supabase.from('site_settings').select('*')), must<any[]>(supabase.from('api_configs').select('id,name,enabled,key_last4').eq('purpose', 'sms'))]), []);
  return (
    <div className="stack"><h1>General Settings</h1>
      <div className="chips">{SECTIONS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <Loaded q={q}>{([rows, sms]) => <Form key={tab} k={tab} sms={sms} initial={{ ...(DEFAULTS as any)[tab], ...rows.find((r) => r.key === tab)?.value }} reload={q.reload} />}</Loaded>
    </div>
  );
}

function Order({ items, onChange, labels }: { items: any[]; onChange: (x: any[]) => void; labels: [string, string][] }) {
  const move = (i: number, d: number) => { const a = [...items]; [a[i], a[i + d]] = [a[i + d], a[i]]; onChange(a); };
  return <div className="stack small">{items.map((s, i) => (
    <div key={s.key} className="order-row">
      <div className="row"><button type="button" className="btn ghost small" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">▲</button><button type="button" className="btn ghost small" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Move down">▼</button></div>
      {labels.map(([k, l]) => <input key={k} aria-label={l} placeholder={l} value={s[k] ?? ''} onChange={(e) => onChange(items.map((x, n) => (n === i ? { ...x, [k]: e.target.value } : x)))} />)}
      <label className="row">Show<input type="checkbox" className="switch" checked={!!s.visible} onChange={(e) => onChange(items.map((x, n) => (n === i ? { ...x, visible: e.target.checked } : x)))} /></label>
    </div>))}</div>;
}

function Form({ k, initial, sms, reload }: { k: string; initial: Record<string, any>; sms: any[]; reload: () => Promise<void> }) {
  const { reloadSettings } = useApp();
  const [v, setV] = useState(initial);
  const fields = [...SECTIONS.find((s) => s[0] === k)![2]];
  if (k === 'auth') fields.push(sel('otp_api_id', 'SMS provider', [['', 'Not selected'], ...sms.map((s) => [s.id, `${s.name}${s.enabled ? '' : ' (disabled)'}`] as [string, string])]));
  return (
    <div className="card stack">
      <Fields fields={fields} value={v} onChange={setV} />
      {k === 'homepage' && <><h3>Sections: order, title and visibility</h3><Order items={v.sections} onChange={(sections) => setV({ ...v, sections })} labels={[['title', 'Section title']]} /></>}
      {k === 'menu' && <><h3>Menu items</h3><Order items={v.items} onChange={(items) => setV({ ...v, items })} labels={[['label', 'English label'], ['label_hi', 'Hindi label']]} /><p className="muted">Hiding a menu item removes the link only. To stop a game, disable it in Game Management.</p></>}
      {k === 'points' && <p className="muted">Points are for non-wagering entertainment only: no buying, transfer, redemption or cash value.</p>}
      <div className="sticky-actions"><Btn className="primary" done="Settings saved." onClick={async () => {
        void enableAudio();
        for (const key of ['telegram_url', 'whatsapp_url', 'android_url', 'download_page_url']) if (v[key] && !/^https:\/\//i.test(v[key])) throw new Error('Links must start with https://');
        if (k === 'auth' && v.otp_enabled) { const p = sms.find((s) => s.id === v.otp_api_id); if (!p?.enabled) throw new Error('Select an enabled SMS provider first, otherwise nobody could sign up.'); }
        await must(supabase.from('site_settings').upsert({ key: k, value: v, is_public: true })); await reloadSettings(); await reload(); }}>Save changes</Btn></div>
    </div>
  );
}
