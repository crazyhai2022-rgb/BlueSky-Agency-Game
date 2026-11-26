# Database

## Migrations

Run in order. `001_schema.sql` (tables, indexes), `002_functions_rls.sql` (functions, triggers, Row Level Security, grants, storage buckets), `003_seed.sql` (settings, games, demo patterns, draft legal pages).

The current project **already has all three applied**. Do not run them again on it.

### New Supabase project

1. Create a project and open **SQL Editor**.
2. Run the three files one after another.
3. Deploy the functions:
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_REF
   npx supabase functions deploy auth-api --no-verify-jwt
   npx supabase functions deploy admin-api --no-verify-jwt
   ```
4. Put the project URL and **publishable** key in `.env.production`, build and deploy.
5. Turn off public sign-ups and create the first Super Admin (see the setup guide).

For later changes add a new numbered file (`004_...sql`). Never edit an applied migration, and back up before changing production data.

## Main tables

| Area | Tables |
|---|---|
| Accounts | `profiles`, `user_roles`, `role_permissions` |
| Content | `site_settings`, `banners`, `announcements`, `legal_pages`, `legal_drafts` |
| Games | `games`, `game_drafts`, `game_categories`, `game_skins`, `game_skin_history`, `demo_patterns` |
| Play | `game_rounds`, `round_picks`, `game_history`, `points_ledger` |
| Communication | `notifications`, `notification_reads`, `support_tickets`, `admin_events` |
| API | `api_configs`, `api_logs` |
| Logs | `admin_logs`, `login_logs`, `activity_logs`, `error_logs` |
| Server only (`private` schema) | round seeds, card hands, rate limits, OTP hashes, secret references |

## Security model

- Row Level Security is on for every table; permissions are checked in the database, not only in the screens.
- Passwords are handled by Supabase Auth (hashed). API keys are stored in Supabase Vault.
- The service role key exists only inside Edge Functions. Never add it to `.env` files used by the website.
- Published live rounds are protected from changes by a database trigger.
- The security advisor lists "RLS enabled, no policy" for private tables and `SECURITY DEFINER` functions. These are intentional: private tables allow no direct access, and each function checks the caller.

## Demo data

`demo_patterns` holds tutorial examples (60 Spin, 60 Dragon Tiger, 12 Teen Patti, 12 Ludo). They are labelled DEMO and are never used for live results.
