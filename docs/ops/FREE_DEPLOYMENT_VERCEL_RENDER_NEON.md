# Free Deployment Guide: Neon + Render + Vercel ($0 / Month, No Credit Card)

This guide deploys the complete CodeCrush platform (`PostgreSQL + NestJS API + Embedded Background Worker + React Web App + Chrome Extension`) with **$0/month hosting cost and no credit card required**.

> **Important Free-Tier Trade-offs**:
>
> - **Render Free Web Service** spins down after 15 minutes of inactivity (~30–60s cold-start delay on the first request).
> - **Render Free Disk is Ephemeral**: Local uploaded avatar images disappear on redeploy/restart (`ALLOW_EPHEMERAL_AVATAR_STORAGE=true`).
> - **Do NOT use Render Free PostgreSQL**: Render deletes free Postgres DBs after 30–90 days. Use **Neon Free** instead so your data persists.
> - **Email Provider (`EMAIL_PROVIDER=none`)**: Registration and password auth work normally without a custom domain or AWS SES; email verification links and password-reset emails remain disabled until an external provider is connected.

---

## Step 1: Push Your Code to GitHub

Push this repository (including `render.yaml` and `vercel.json`) to a GitHub repository on `main`.

---

## Step 2: Create a Free PostgreSQL Database on Neon (No Card)

1. Sign up free at Neon (`https://neon.tech`) using GitHub or email.
2. Click **Create project** → name it `codecrush`, select PostgreSQL **18** (or latest available), choose the region closest to you (for India, **Singapore / `ap-southeast-1`** matches Render Singapore cleanly).
3. Open **Connection details** in Neon:
   - **Important**: Toggle **Connection pooling OFF** so you copy the **Direct connection** URL (hostname must **NOT** include `-pooler`). This allows `prisma migrate deploy` and PostgreSQL advisory locks (`WorkerJobsService`, `LeaderboardsService`) to run cleanly.
4. Save that `DATABASE_URL` safely (`postgresql://...?sslmode=require`).

---

## Step 3: Deploy the Backend API & Worker on Render (No Card)

1. Sign up free at Render (`https://render.com`) using GitHub.
2. Click **New + → Blueprint** (or **New + → Web Service** reading `render.yaml` from repo root).
3. Render loads `render.yaml` automatically (`plan: free`, `runtime: node`, embedded worker enabled via `ENABLE_EMBEDDED_WORKER=true`, 4 auto-generated JWT secrets).
4. Fill in the prompt/environment variables:
   - `DATABASE_URL`: your **Direct Neon** URI from Step 2.
   - `API_PUBLIC_URL`: temporarily `https://codecrush-api.onrender.com` (update right after Render shows your exact `https://<service>.onrender.com` URL).
   - `APP_PUBLIC_URL`: temporarily `https://codecrush.vercel.app` (update right after Step 4 gives your exact Vercel URL).
   - `CORS_ORIGIN`: same URL as `APP_PUBLIC_URL` (no trailing slash).
   - `COOKIE_SAME_SITE`: `none` (required when Vercel `*.vercel.app` calls Render `*.onrender.com` directly; leave `COOKIE_DOMAIN` blank!).
   - `CHROME_EXTENSION_ALLOWED_IDS`: leave blank while unpacked in developer mode, or paste your 32-char Store ID once published.
5. Deploy and wait until `https://<your-render-service>.onrender.com/api/v1/health` returns `{"status":"ok",...}`.
   - On first startup, `startCommand` runs `prisma migrate deploy` and `SEED_INCLUDE_DEMO=false pnpm --filter @codecrush/api db:seed:prod -- --if-empty`.

---

## Step 4: Deploy the Frontend Web App on Vercel (No Card)

> Note: Vercel Hobby (`$0`) is for personal / non-commercial use.

1. Sign up free at Vercel (`https://vercel.com`) with GitHub.
2. Click **Add New → Project** and select your CodeCrush GitHub repository.
3. Keep **Root Directory** as `.` (repo root) — root `vercel.json` configures the pnpm monorepo build (`@codecrush/shared`, `@codecrush/ui`, `@codecrush/web` → `apps/web/dist`) and SPA fallback routes.
4. Add **Environment Variables** in Vercel:
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com` _(origin ONLY — do **NOT** add `/api/v1`!)_
   - `VITE_APP_ENV` = `production`
5. Click **Deploy**. Copy the live URL Vercel assigns (e.g., `https://codecrush-xyz.vercel.app`).
6. Go back to **Render → Environment** and update:
   - `APP_PUBLIC_URL` = `https://<your-vercel-app>.vercel.app`
   - `CORS_ORIGIN` = `https://<your-vercel-app>.vercel.app`
   - `API_PUBLIC_URL` = `https://<your-render-service>.onrender.com`
     Click **Save Changes** in Render so it restarts with your exact Vercel origin.

### Optional Better Cookie Setup (Recommended for Safari / Strict Browsers)

If strict browsers block third-party cookies between `*.vercel.app` and `*.onrender.com`:

1. Edit `vercel.json` `rewrites` so `/api/:path*` forwards through Vercel first:
   ```json
   "rewrites": [
     { "source": "/api/:path*", "destination": "https://YOUR_RENDER_SERVICE.onrender.com/api/:path*" },
     { "source": "/((?!api/|assets/).*)", "destination": "/index.html" }
   ]
   ```
2. In Vercel Env Variables, set **`VITE_API_BASE_URL=/`** (`'/'` strips trailing slash into relative `/api/v1/...` same-origin calls cleanly without fighting blank env inputs), and set **`COOKIE_SAME_SITE=lax`** on Render so refresh cookies stay first-party across Chrome, Edge, Firefox, and Safari! Verify auth refresh in browser DevTools → Network after deploying.

---

## Step 5: Create Your First Admin Account (From Your Windows PC Over SSL)

Because Render Free does not include dashboard SSH/Shell access, run `bootstrap-admin` once from your own Windows PowerShell connected directly to Neon over TLS:

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@ep-EXAMPLE.REGION.aws.neon.tech/neondb?sslmode=require"
$pw = Read-Host -Prompt "Enter strong admin password" -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pw))
$plain | pnpm --filter @codecrush/api exec tsx src/scripts/bootstrap-admin.ts --email="your-admin@example.com" --username="codecrush_ops" --password-stdin
Remove-Variable plain, pw
Remove-Item Env:\DATABASE_URL
```

Sign in at `https://<your-vercel-app>.vercel.app/login`, open `/admin`, import your 600 curated coding problems, and publish all 100 levels.

---

## Step 6: Distribute the Chrome Extension (Chrome Web Store OR Free Unpacked)

CodeCrush works even **without** installing the extension (automatic public LeetCode & Codeforces verification + in-app confirmation). If you also want one-click browser companion pairing:

### Option A — Microsoft Edge Add-ons Store (`$0`, Free 1-Click Store Install) OR Chrome Web Store (`$5` one-time Google fee)

1. Build the production store zip pointing at your Render API (from PowerShell):
   ```powershell
   $env:VITE_API_BASE_URL = "https://<your-render-service>.onrender.com/api/v1"
   pnpm --filter @codecrush/extension package:store
   Remove-Item Env:\VITE_API_BASE_URL
   ```
   This generates `apps/extension/release/codecrush-companion-v0.3.0.zip` (also mirrored to `apps/web/public/downloads/codecrush-companion.zip` for 1-click `.zip` download directly from Settings).
2. **Free (`$0`) Store route — Microsoft Edge Add-ons:** Upload the `.zip` free at Microsoft Partner Center (`Edge Add-ons`), copy your Store URL, and set `VITE_EDGE_ADDONS_URL` in **Vercel → Environment Variables**.
3. **Google Chrome Web Store (`$5` one-time Google fee):** Upload the same `.zip` in Chrome Web Store Developer Console, copy your Store URL (`https://chromewebstore.google.com/detail/.../<32-char-id>`), and set `VITE_CHROME_WEB_STORE_URL` in Vercel _(and optionally `CHROME_EXTENSION_ALLOWED_IDS` in Render)_.
4. Users click **Install Chrome Extension** / **Install Edge Extension** → install in 1 click → return to Settings / click **Connect Chrome Extension** to auto-pair in 1 click without typing a pairing code.

### Option B — Free Local Developer Mode (`$0`, No Web Store Account)

```powershell
$env:VITE_API_BASE_URL = "https://<your-render-service>.onrender.com/api/v1"
pnpm --filter @codecrush/extension build
Remove-Item Env:\VITE_API_BASE_URL
```

Load `apps/extension/dist` via `chrome://extensions` → **Developer mode** → **Load unpacked**, then click **Connect Chrome Extension** in Settings to auto-pair in 1 click.
