# Backup, restore and troubleshooting

## Backup

Take your own backup regularly, especially on the free plan. Get the connection string from **Supabase Dashboard → Connect**.

```bash
npx supabase db dump --db-url "$DB_URL" -f schema.sql
npx supabase db dump --db-url "$DB_URL" -f data.sql --data-only --use-copy
npx supabase db dump --db-url "$DB_URL" -f roles.sql --role-only
```

- The dump command needs Docker. These files do not include every Supabase-managed schema: check that `auth` users are covered, for example with `pg_dump --schema=auth --data-only`.
- Uploaded images (Storage buckets `assets` and `avatars`) are **not** in database dumps. Download them separately.
- API keys in Vault should be re-entered after moving to a new project.
- Keep backups private. They contain mobile numbers. Never commit them to this public repository.
- Admin → Reports can export CSV files, which is useful but is not a full backup.

## Restore

Restore into a **new, empty** project first and check it before touching production. Follow Supabase's official "backup and restore" guide, then deploy the Edge Functions, upload Storage files and update `.env.production`.

## Troubleshooting

| Problem | Check |
|---|---|
| 404 after refreshing a page | `.htaccess` is missing in the web folder |
| Blank page | Upload the contents of `dist` (or the `hostinger` branch), not the source code |
| "No internet connection" or nothing loads | Supabase project may be paused: restore it in the dashboard |
| Signup fails | General Settings → Signup & OTP; if OTP is on, check API Management logs |
| "Too many attempts" | Rate limit; wait a few minutes |
| Forgot admin password | Another Super Admin resets it. If there is none, set a new password for that user with the Supabase Auth admin API, using the service role key on your own computer only |
| Changes not visible | Reload once. Game and legal edits need **Publish** |
| Old version after deploy | Hard refresh; clear the host cache in hPanel |
| Image upload fails | PNG, JPG, WEBP or safe SVG up to 3 MB; avatar up to 1 MB |
| No notification sound | Press **Enable Sound** once in the Admin Panel (browser rule) |
| Errors | Admin → Logs → Errors, and Supabase → Edge Functions → Logs |
