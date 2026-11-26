# BlueSky Agency — Free Gaming Platform

Mobile-first, free-to-play gaming website with a full admin panel.
**No betting, no staking, no real money, no cash-out.** Points are for fun only.

**Hinglish setup guide:** [docs/SETUP_HINGLISH.md](docs/SETUP_HINGLISH.md)

## Features

- **Accounts:** User ID or mobile + password, availability check, optional SMS OTP, password reset through support or OTP.
- **Games:** Lucky Spin and Dragon Tiger (shared live rounds, verifiable results), Ludo (2–4 players: computer or same phone), Teen Patti (vs computer, no chips), Tic Tac Toe, Memory Match.
- **Admin panel:** dashboard, users, roles and permissions, games (draft → preview → publish), skins with history, demo patterns, banners, notifications, support, legal pages, settings, API keys, reports with CSV, logs.
- **App:** installable web app (PWA) with a configurable "Get App" page and QR code.

## Stack

React + TypeScript + Vite (static files, runs on shared hosting) and Supabase (Postgres with Row Level Security, Auth, Storage, Edge Functions). No Node server, WebSocket server or background worker is needed on the web host.

## Develop

```bash
npm ci
cp .env.example .env.local   # fill in your Supabase URL and publishable key
npm run dev
npm run build                # type check + production build in dist/
npm run test:db              # database tests (needs PostgreSQL 16 on Linux)
```

## Deploy

- **Shared hosting (Hostinger):** point Git deployment at the `hostinger` branch, which contains built files only. Details in [docs/SETUP_HINGLISH.md](docs/SETUP_HINGLISH.md).
- **After changing code:** commit, push `main`, then run `npm run release:hostinger`.
- **VPS:** serve `dist/` with any web server and send unknown paths to `index.html`.

## Project layout

| Path | Contents |
|---|---|
| `src/pages`, `src/layout` | Website screens |
| `src/games` | Game screens and Ludo rules |
| `src/admin` | Admin panel |
| `supabase/migrations` | Database schema, security rules, starter content |
| `supabase/functions` | Server functions for authentication and admin actions |
| `tests` | Database tests |
| `docs` | Setup, database, backup and troubleshooting |

## Live results

Each round publishes a SHA-256 hash of a random server seed **before** the result. After the round, the seed is revealed:

`HMAC-SHA256(key = seed, message = "round:<number>")` → first 6 bytes (Spin: modulo number of wheel sections; Dragon: modulo 52; Tiger: next 6 bytes modulo 52).

Players can verify this in the browser. Published rounds cannot be edited, and no admin screen can choose a result. Rounds are created when a player is watching.

## Known limitations

See the end of [docs/SETUP_HINGLISH.md](docs/SETUP_HINGLISH.md#abhi-kya-nahi-hai-limitations).

## Legal

The included legal pages are starter drafts. Add your real business details and get them reviewed for the places where you operate.
