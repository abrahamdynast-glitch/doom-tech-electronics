# Doom Tech Electronics — Free Permanent Hosting Guide (Netlify + Supabase)

This project is ready for **free permanent hosting** on Netlify (with a free `.netlify.app` subdomain) backed by **Supabase** (free Postgres database + free image storage).

## Step 1: Create Free Supabase Project (Database + Image Storage)
1. Go to https://supabase.com and sign in (free tier, no credit card needed).
2. Click **New Project**, choose a name (e.g. `doom-tech`), set a database password, and click **Create new project**.
3. Once ready, open **SQL Editor** in the left sidebar -> **New Query**.
4. Copy and paste the entire contents of `supabase-schema.sql` and click **Run**.
5. Go to **Project Settings -> API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **`service_role` secret key** (`SUPABASE_SERVICE_ROLE_KEY`) — *keep this secret, only put it in Netlify Environment Variables!*

## Step 2: Deploy to Netlify (Free Domain)
1. Go to https://app.netlify.com and sign in.
2. Push this folder to a **GitHub** repository (recommended), then click **Add new site -> Import an existing project** and select your repo.
   - Build command: *(leave empty)*
   - Publish directory: `.`
   - Functions directory: `netlify/functions`
3. Go to **Site configuration -> Environment variables -> Add a variable** and add:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase `service_role` key
   - `AUTH_SECRET` = any long random string (e.g. `doomtech-2026-random-secret-key`)
   - `ADMIN_EMAIL` = your admin email address
   - `ADMIN_PASSWORD` = `12@34#siam`
4. Trigger a deploy (**Deploys -> Trigger deploy -> Deploy site**).

## Step 3: Verify Everything Works
1. Open your live Netlify URL (`https://your-site.netlify.app`).
   - On the very first load, your products and categories from `db.json` are automatically seeded into Supabase.
2. Open `https://your-site.netlify.app/admin` and sign in with your `ADMIN_EMAIL` and password (`12@34#siam`).
3. Test:
   - **Add a new product** and upload an image from your device (stored permanently in Supabase Storage).
   - **Edit a product price** and refresh the storefront to confirm the updated price.
   - **Place a test COD order** on the storefront and confirm it appears in **Admin -> COD Orders**.
