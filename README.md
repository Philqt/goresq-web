# GORESQ Command Center

Separate TypeScript web admin for MDRRMO M'lang. Residents use the mobile app. This site is for admin, staff, and responders.

## Local run

```bash
cd goresq-web
npm install
copy env.example .env.local
npm run dev
```

Open http://localhost:3000

## Deploy to the client's Vercel

1. Login to the **client Vercel account** (not yours):
   ```bash
   npx vercel login
   ```
2. From this folder, deploy:
   ```bash
   npx vercel
   ```
   For production:
   ```bash
   npx vercel --prod
   ```
3. In Vercel project settings, add these environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://alreplmxkpjbteqlewfx.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the publishable key
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = same publishable key

Do **not** add the secret key. That stays in Supabase only.

Or in the Vercel dashboard: Add New Project → upload/import this `goresq-web` folder → set the env vars → Deploy.
