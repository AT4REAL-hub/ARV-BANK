# Deploying ARIVANIA BANK to Vercel

This project is pre-configured to run on Vercel with the Vite React frontend served from `dist/` and all `/api/*` Express routes handled by the `api/index.ts` Serverless Function.

## 1. Provision a PostgreSQL Database
Create or attach a PostgreSQL database (Vercel Postgres / Neon, Supabase Postgres, or Railway) and copy its pooled connection string.

## 2. Configure Vercel Environment Variables
In your Vercel Project Settings -> **Environment Variables**, add:

- `DATABASE_URL` (or `POSTGRES_URL`): PostgreSQL connection URI (e.g. `postgresql://user:password@host:5432/dbname?sslmode=require`)
- `APP_URL` *(optional)*: Your production URL (e.g. `https://your-app.vercel.app`). If omitted, `VERCEL_URL` is used automatically.
- `FIREBASE_PROJECT_ID` *(optional)*: Defaults to the `projectId` in `firebase-applet-config.json`.
- `FIREBASE_SERVICE_ACCOUNT_JSON` *(optional)*: Minified Firebase Admin service account JSON if you switch to a custom Firebase project outside Google Cloud default credentials.

## 3. Push the Database Schema
Run this once from your local terminal (with `DATABASE_URL` set in `.env`) to create all PostgreSQL tables:

```bash
npm run db:push
```

## 4. Authorize Your Vercel Domain in Firebase Auth
To allow Google Sign-In on your deployed site:
1. Open the **Firebase Console** -> **Authentication** -> **Settings** -> **Authorized domains**.
2. Add your `*.vercel.app` domain (and any custom domain).

## 5. Deploy & Verify
Deploy via Vercel Git integration or CLI:

```bash
vercel --prod
```

After deployment, verify the backend and database connection at:
- `GET https://your-domain.vercel.app/api/health`
- `GET https://your-domain.vercel.app/api/ranks`
