export type Game = {
  id: string; slug: string; name: string; engine: 'spin' | 'dragon_tiger' | 'ludo' | 'teen_patti' | 'tictactoe' | 'memory';
  category: string | null; description: string; instructions: string; rules: string;
  logo_url: string | null; thumbnail_url: string | null; banner_url: string | null;
  status: 'active' | 'disabled' | 'maintenance'; visible: boolean; sort: number; trending: boolean; popular: boolean;
  config: Record<string, any>; active_skin_id: string | null; created_at: string;
};
export type Skin = { id: string; game_id: string; name: string; assets: Record<string, string>; colors: Record<string, any>; active: boolean; version: number };
export type Profile = {
  id: string; user_id: string; country_code: string; mobile: string; avatar_url: string | null; status: 'active' | 'suspended';
  points: number; language: 'en' | 'hi'; must_change_password: boolean; created_at: string; last_seen_at: string | null; mobile_verified: boolean;
};
export type Context = { profile: Profile; role: 'super_admin' | 'admin' | 'support' | null; permissions: string[]; unread: number };
