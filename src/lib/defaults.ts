// Used only until settings load from the database (or if the network is down).
export const DEFAULTS = {
  branding: { site_name: 'BlueSky Agency', description: 'Free-to-play games for fun.', logo_url: '/brand/mark.png', favicon_url: '/brand/icon-192.png', login_logo_url: '/brand/logo.png', signup_logo_url: '/brand/logo.png', footer_text: '© BlueSky Agency' },
  appearance: { primary: '#2458ff', secondary: '#8b5cf6', background: '#070a14', surface: '#101728', text: '#eef2ff', font: 'Poppins', font_size: 15, button_style: 'gradient', radius: 14, mode: 'dark', allow_mode_toggle: true },
  auth_pages: { signup_heading: 'Create your free account', login_heading: 'Login', welcome_text: 'Welcome back!', login_bg: '', signup_bg: '', promo_image: '', promo_title: 'Play. Compete. Have fun.', promo_text: '100% free games. No real money.', label_user_id: 'User ID', label_mobile: 'Mobile number', label_password: 'Password', label_confirm: 'Confirm password', signup_button: 'Create account', login_button: 'Login', help_text: 'User ID: 4-20 letters, numbers or _', footer_text: 'Free entertainment only.' },
  homepage: { banner_seconds: 5, promo_text: '', sections: ['banners', 'trending', 'recent', 'popular', 'live', 'announcements', 'support'].map((key) => ({ key, title: key, visible: true })) },
  menu: { items: [{ key: 'home', label: 'Home', label_hi: 'होम', path: '/', visible: true }] },
  contact: { telegram_enabled: false, telegram_url: '', whatsapp_enabled: false, whatsapp_url: '', support_text: 'Chat with support', position: 'right', show_mobile: true, show_desktop: true, email: '', phone: '', contact_text: '' },
  app: { enabled: false, name: 'BlueSky Agency', icon_url: '/brand/icon-192.png', qr_image_url: '', android_url: '', download_page_url: '', description: '', popup_enabled: false, popup_title: '', popup_message: '', popup_style: 'bottom', download_label: 'Get App', dismiss_label: 'Not now', delay_seconds: 30, interval_hours: 72, max_shows: 3 },
  points: { enabled: true, signup_bonus: 100, play_reward: 1, win_reward: 5, daily_game_cap: 100, notice: 'Entertainment points have no money value.' },
  auth: { signup_enabled: true, otp_enabled: false, otp_api_id: '', otp_ttl_seconds: 300 },
};
export type Settings = typeof DEFAULTS;

export const FONTS = ['Poppins', 'Inter', 'Roboto', 'Montserrat', 'Rajdhani', 'Noto Sans', 'System'];
export const COUNTRIES: [string, string][] = [['+91', '🇮🇳 +91'], ['+977', '🇳🇵 +977'], ['+880', '🇧🇩 +880'], ['+94', '🇱🇰 +94'], ['+92', '🇵🇰 +92'], ['+971', '🇦🇪 +971'], ['+966', '🇸🇦 +966'], ['+65', '🇸🇬 +65'], ['+60', '🇲🇾 +60'], ['+44', '🇬🇧 +44'], ['+1', '🇺🇸 +1'], ['+61', '🇦🇺 +61']];
