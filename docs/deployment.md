# Deployment Guide

## Overview

| Component | Hosting  | Free Tier                         |
| --------- | -------- | --------------------------------- |
| Frontend  | Netlify  | 100 GB bandwidth, 300 build min   |
| Backend   | Render / Railway | Render: 750h/mo auto-sleep; Railway: $5 credit trial |
| Database  | Render / Railway | Render: 30-day Free; Railway: Managed Postgres |

## Frontend — Netlify

### Initial Setup

1. Push the repo to GitHub
2. Go to [app.netlify.com](https://app.netlify.com) and click "Add new site" > "Import an existing project"
3. Connect your GitHub repo
4. Configure build settings:
   - **Base directory**: `client`
   - **Build command**: `pnpm run build`
   - **Publish directory**: `client/dist`
   - **Node version**: Set `NODE_VERSION=20` in environment variables
5. In `netlify.toml`, set the `/api/*` redirect to your server's address. `VITE_API_URL` is set to `/api` there, so you don't need it in the dashboard
6. Deploy

The `netlify.toml` at the repo root pre-configures these settings, so Netlify should auto-detect them.

### How It Works

- Netlify builds the React app into static files
- The `[[redirects]]` rule in `netlify.toml` sends all routes to `index.html` (required for client-side routing)
- Environment variables prefixed with `VITE_` are embedded at build time

## Backend — Render

### Option A: Blueprint (Recommended)

1. Push the repo to GitHub
2. Go to [dashboard.render.com](https://dashboard.render.com) and click "New" > "Blueprint"
3. Connect your GitHub repo
4. Render reads `render.yaml` and auto-creates:
   - A **Web Service** for the server
   - A **PostgreSQL database**
5. Set the `CLIENT_URL` environment variable to your Netlify URL (e.g., `https://your-app.netlify.app`)
6. Deploy

### Option B: Manual Setup

1. **Create a PostgreSQL database**:
   - Go to Render dashboard > "New" > "PostgreSQL"
   - Name: `ai-diary-db`
   - Plan: Free
   - Copy the **Internal Database URL**

2. **Create a Web Service**:
   - Go to "New" > "Web Service"
   - Connect your GitHub repo
   - Configure:
     - **Name**: `ai-diary-server`
     - **Root Directory**: `server`
     - **Build Command**: `pnpm install && pnpm run db:generate && pnpm run build`
     - **Start Command**: `pnpm run start`
     - **Plan**: Free
   - Add environment variables:
     - `NODE_ENV` = `production`
     - `DATABASE_URL` = (paste the Internal Database URL)
     - `CLIENT_URL` = `https://your-app.netlify.app`
     - `JWT_SECRET` = (generate a strong random string, min 32 chars)
     - `ADMIN_SEED_PASSWORD` = (choose a strong password for the initial admin)
     - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` = (optional, for Google OAuth)
     - `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` = (optional, for Microsoft OAuth)
     - `GOOGLE_CALLBACK_URL` = `https://your-app.netlify.app/api/auth/google/callback`
     - `MICROSOFT_CALLBACK_URL` = `https://your-app.netlify.app/api/auth/microsoft/callback`

### Start Command

`pnpm run start` runs `node --import tsx dist/index.js`. The compiled server imports `@diary/shared`, whose entry point is TypeScript source that plain Node cannot load. CI starts the production build on every push and pull request to catch this.

### Database Migrations & Seeding

After deploying, run via Render Shell:

```bash
cd server && pnpm run db:push && pnpm run db:seed
```

This creates the schema and seeds default roles and permissions. With `NODE_ENV=production`, the admin user is created only if `ADMIN_SEED_PASSWORD` is set, and `user@diary.app` only if `USER_SEED_PASSWORD` is set.

> **Upgrading an older deployment:** earlier versions always created `user@diary.app` with a published default password. Deactivate that user, or change its password, if it exists in your database. `server/.env` was also committed to Git in the past, so rotate any value from it that you used in production.

### Email Reminders

1. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` on the server. Render's free web services block ports 25, 465 and 587, so use a provider that also offers port 2525.
2. Set `CRON_SECRET` on the server to a long random string. A new Render Blueprint generates one for you.
3. In the GitHub repo, open Settings > Secrets and variables > Actions and add `REMINDER_API_URL` (your server URL plus `/api`) and `CRON_SECRET` (the same value).
4. Run the **Reminder emails** workflow once from the Actions tab to test it. After that it runs daily at about 07:47 India time. GitHub pauses scheduled workflows in public repos after 60 days without activity.

### Move the Database to Supabase

Render's free database stops working 30 days after it is created, and is deleted 14 days later.

**1. Create the Supabase project**

1. At [supabase.com](https://supabase.com), create a project. Choose the **West US (Oregon)** region: the server is there, and distance makes every page slower.
2. Choose a database password of letters and numbers only, so it can go in a URL as it is.
3. Turn the **Data API** off, during setup or later in the project's API settings. FinDiary doesn't use it. Each deploy also turns on row level security for every table as a second safeguard.
4. Press **Connect** and copy the **Session pooler** string (port 5432). Replace `[YOUR-PASSWORD]`. Don't use the direct connection, which needs IPv6, or the transaction pooler (port 6543).

**2. Choose one**

*Start fresh* (no data to keep): go to step 3. The deploy creates the tables, roles and admin. Set `ADMIN_SEED_PASSWORD` on Render first, and `ADMIN_SEED_EMAIL` if you want.

*Keep your data:*

1. Under **Settings > Secrets and variables > Actions**, add `PRODUCTION_DATABASE_URL` (Render's **External Database URL**) and `NEW_DATABASE_URL` (the Supabase string).
2. Ask everyone to stop using the app.
3. Run **Actions > Copy database** and type `COPY`. It only reads the old database, and checks every table afterward.
4. Go straight to step 3. Anything entered before you switch stays behind.

**3. Switch over**

1. On Render, open the server's **Environment**, set `DATABASE_URL` to the Supabase string, and save. Render redeploys.
2. Open `/api/health/db` on the website's address. It should say `ok`. Then sign in and check your figures.
3. Delete both database secrets from GitHub.
4. Keep the Render database for a few days. To go back, restore its **Internal Database URL**. Then delete it.

**Afterward:** Supabase pauses free projects after about a week without use; the **Keep database awake** workflow prevents that. GitHub stops scheduled workflows after 60 days without a commit, and emails you first. The free plan has no automatic backups, so export one regularly:

```bash
pg_dump "SUPABASE_SESSION_POOLER_STRING" --schema=public --no-owner --format=custom --file=findiary.dump
```

Keep backups private. Never commit one or attach it to this public repository.

### Features That Need Settings

| Feature | Needs |
|---------|-------|
| Monthly report and reminder emails | SMTP settings on Render, plus the `REMINDER_API_URL` and `CRON_SECRET` GitHub secrets |
| Invitation emails | SMTP. Without it, the owner shares the link by hand |
| Daily prices | Outbound access to `portal.amfiindia.com` and `nsearchives.nseindia.com` |

### Reset the Database (deletes everything)

The **Reset database** workflow erases every user and all their data, then recreates the tables, roles and admin user. There is no undo.

1. Under **Settings > Secrets and variables > Actions**, add:

   | Secret | Value |
   |--------|-------|
   | `PRODUCTION_DATABASE_URL` | Render database > **Connect > External Database URL** |
   | `ADMIN_SEED_PASSWORD` | A new admin password, 12 characters or more |
   | `ADMIN_SEED_EMAIL` | Optional: a real inbox for the admin. Default `admin@diary.app` |

2. To keep a copy, export a backup from the Render dashboard first. Never upload a backup to this repository.
3. Open **Actions > Reset database > Run workflow**, choose `main`, and type `DELETE ALL DATA`.
4. Delete the `PRODUCTION_DATABASE_URL` secret afterward, so it can't be run by accident.

## Backend — Railway (Alternative)

### Automated Setup

1. Push the repo to GitHub
2. Go to [railway.app](https://railway.app) and click "New Project" > "Deploy from GitHub repo"
3. Select your repo
4. Railway will detect `railway.json` and configure:
   - **Build Command**: `pnpm build:server && cd server && pnpm db:generate`
   - **Start Command**: `cd server && npx prisma db push && pnpm db:seed && pnpm start`
5. **Add a Database**:
   - In your Railway project, click "Add" > "Database" > "Add PostgreSQL"
   - Railway automatically injects the `DATABASE_URL` into your service
6. Set other environment variables in the service settings:
   - `NODE_ENV` = `production`
   - `CLIENT_URL` = `https://your-app.netlify.app`
   - `JWT_SECRET` = (generate a strong random string)
   - `ADMIN_SEED_PASSWORD` = (your admin password)
7. Deploy

### Why Railway?

- **No auto-sleep**: Unlike Render's free tier, Railway services don't sleep (until you run out of credits).
- **Faster builds**: Railway's Nixpacks builder is optimized for monorepos.
- **Easy Postgres**: One-click database addition with automatic connection string handling.

## Post-Deployment Checklist

- [ ] Backend health check works: `GET https://your-server.onrender.com/api/health`
- [ ] Frontend loads at your Netlify URL
- [ ] Frontend can reach the backend API (check browser console for CORS errors)
- [ ] `CLIENT_URL` on Render matches your exact Netlify URL (no trailing slash)
- [ ] The `/api/*` redirect in `netlify.toml` points to your exact Render URL
- [ ] `JWT_SECRET` is set on Render (required — server won't start without it)
- [ ] Login works with admin credentials (`admin@diary.app`)
- [ ] OAuth callback URLs use the **Netlify** URL, such as `https://your-app.netlify.app/api/auth/google/callback` (if OAuth is configured)
- [ ] Admin panel loads at `/admin/users` after login

## Free Tier Limitations

### Netlify
- 100 GB bandwidth/month
- 300 build minutes/month
- Unlimited static sites

### Render
- Web services spin down after 15 minutes of inactivity (first request after sleep takes ~30 seconds)
- Free PostgreSQL databases expire 30 days after creation and are deleted 14 days later, along with their data. Upgrade or export before then
- 750 free instance hours/month

## Custom Domain (Optional)

### Netlify
1. Go to Site settings > Domain management > Add custom domain
2. Update DNS records as instructed
3. Netlify auto-provisions HTTPS via Let's Encrypt

### Render
1. Go to your Web Service > Settings > Custom Domains
2. Add your domain and update DNS
3. Render auto-provisions HTTPS

## Android App (APK)

The Android app is the React client packaged with [Capacitor](https://capacitorjs.com). It needs internet access and uses the deployed API set in `client/.env.android`.

### Get an APK

1. On GitHub, open **Actions > Android APK**. It runs on every client change to `main`, or use **Run workflow**.
2. Open the latest run and download **findiary-apk** under **Artifacts**.
3. Unzip it, copy `app-release.apk` to the phone and open it. Android asks once for permission to install from that source.

Web deployments do not update the app. Install a newer APK to get client changes.

### Signing key (do this once)

Android only installs an update signed with the same key as the installed app. Without your own key, each build uses a temporary one and you must uninstall before installing the next.

```bash
keytool -genkeypair -v -keystore findiary.jks -alias findiary -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 findiary.jks   # macOS: base64 -i findiary.jks
```

Add these under **Settings > Secrets and variables > Actions**:

| Secret | Value |
|--------|-------|
| `ANDROID_KEYSTORE_BASE64` | Output of the `base64` command |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | `findiary` |
| `ANDROID_KEY_PASSWORD` | Key password (leave out if it matches the keystore password) |

Back up `findiary.jks` and its password somewhere safe, and never commit them. If you lose the key, installed apps can no longer be updated.

### Build locally

Needs Node.js 22, Java 21 and the Android SDK (platform 36):

```bash
pnpm --filter @diary/client run android:apk
```

### Limits

- Fingerprint unlock needs a fingerprint or face already set up in the phone's settings.
- Sign-in is by email and password only. Google does not allow its sign-in page inside embedded browsers.
- Render's free plan sleeps when idle, so the first screen can take up to a minute.
