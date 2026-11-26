# Setup Guide (Hinglish)

Website: React (static files) + Supabase (database aur login). Hostinger ke normal shared hosting par chalti hai.

## 1. Hostinger par deploy

### Tarika A — Git se (recommended)

`hostinger` branch mein bani-banayi (built) website hai.

1. hPanel → **Websites** → apni site ka **Dashboard** → **Advanced** → **Git**.
2. GitHub connect karo aur repo `crazyhai2022-rgb/BlueSky-Agency-Game` chuno.
3. **Branch: `hostinger`** (dhyan rahe: `main` nahi).
4. Directory: `public_html` (ya subdomain ka folder). Folder khali hona chahiye. **Purani website hai to pehle uska backup lo.**
5. **Deploy** dabao. Phir hPanel mein SSL (HTTPS) on karo.

### Tarika B — ZIP upload

1. `npm ci && npm run build` chalao (ya diya hua ZIP use karo).
2. `dist` folder ke **andar ki** saari files File Manager se `public_html` mein upload karo.
3. `.htaccess` file bhi upload honi chahiye (hidden file hoti hai). Iske bina page refresh par 404 aayega.

> Website ko domain ya subdomain ke root par rakho (jaise `games.example.com`). `example.com/games/` jaise sub-folder ke liye build setting badalni padegi.

## 2. Pehla Super Admin banao (zaroori)

1. Apni website kholo aur normal **Sign up** karo.
2. [Supabase Dashboard](https://supabase.com/dashboard) → project **ankit-game** → **SQL Editor**.
3. Ye chalao (apna User ID likho):

```sql
select public.bootstrap_super_admin('apna_user_id');
```

4. Website par dobara login karo. Menu mein **Admin Panel** dikhega (`/admin`).

Ye command sirf pehla Super Admin banane ke liye hai. Baaki staff **Admin Roles** page se banao.

## 3. Supabase mein ek setting band karo

**Authentication → Sign In / Providers → "Allow new users to sign up" = OFF**

Website ka signup phir bhi chalega, kyunki wo server function se hota hai. Isse koi bahar se seedha account nahi bana payega.

## 4. Admin Panel mein ye bharo

| Kaam | Kahan |
|---|---|
| Naam, logo, favicon | General Settings → Branding |
| Rang, font, dark/light | General Settings → Appearance |
| Login/Signup ki images aur text | General Settings → Login & Signup |
| Telegram / WhatsApp link aur ON/OFF | General Settings → Contact & Support |
| Get App button, popup, QR | General Settings → Get App |
| Points ke rules | General Settings → Points |
| Home banner aur announcements | Banners & News |
| Privacy, Terms, Contact | Legal Pages → Draft → Preview → Publish |
| Naya game, image, rules | Game Management → Edit → Preview → Publish |
| Game ka design | Skins → naya skin → Assign to game |

## 5. SMS OTP (optional, abhi OFF)

OTP ke liye kisi SMS company ka paid account chahiye.

1. **API Management → Add API**, Purpose = `SMS / OTP`.
2. Provider ke documentation ke hisaab se HTTPS URL, method aur body bharo. Placeholders: `{{mobile}}` (country code ke saath), `{{number}}`, `{{otp}}`.
3. **Save key**, phir **Enable**.
4. **General Settings → Signup & OTP** mein provider chuno aur OTP on karo.
5. Turant apne number se test karo. "Test connection" sirf server tak pahunch check karta hai, SMS nahi bhejta.

OTP band hone par "Forgot Password" support request banata hai. Aap user ki pehchan confirm karke **Users → View → Reset password** se temporary password do.

## 6. Code badalne ke baad

```bash
git push origin main
npm run release:hostinger
```

Server functions badle to: `npx supabase functions deploy auth-api --no-verify-jwt` aur `npx supabase functions deploy admin-api --no-verify-jwt` (dono functions login khud check karte hain).

## 7. Android app (APK) — abhi bana nahi hai

Abhi website **PWA** hai: phone mein "Add to Home screen" se app ki tarah install hoti hai.

Baad mein APK banane ke liye (computer par Android Studio chahiye):

```bash
npm i @capacitor/core @capacitor/android && npm i -D @capacitor/cli
npm run build
npx cap add android
npx cap sync
npx cap open android
```

`capacitor.config.json` mein `appId` apne hisaab se badlo. APK sign aur test karne ke **baad** hi uska link Get App settings mein daalo. Play Store ke rules (khaas kar card/casino jaise dikhne wale games ke liye) pehle padh lo.

## Abhi kya nahi hai (limitations)

- APK bana, sign ya test nahi hua.
- Cosmetic orders / online payment shamil nahi hai.
- Ludo sirf computer ke khilaf ya ek hi phone par hai. Alag-alag phone wala online multiplayer nahi hai.
- Ludo, Tic Tac Toe aur Memory ka result browser bhejta hai, isliye koi chalak user daily limit tak points badha sakta hai. History mein ye "server verified = No" dikhte hain. Points ki koi money value nahi hai.
- Hindi translation sirf mukhya labels ki hai.
- Live round tab banta hai jab koi player game dekh raha ho (shared hosting par background worker nahi hota). Update har kuch second mein polling se hota hai.
- SMS OTP provider set kiye bina kaam nahi karega.
- Legal pages draft hain; asli business details bharke jaanch karwao.
- Supabase free project kam use hone par (lagbhag 7 din) pause ho sakta hai. Dashboard se **Restore** karo. Serious use ke liye paid plan socho.
