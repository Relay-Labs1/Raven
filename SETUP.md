# Raven setup guide

Follow these steps in order. You do everything yourself. Nothing here was run on your accounts.

Your Supabase project: **mmiznroogdbceuvccwam**
Your code folder: `C:\Users\nnn\OneDrive\Raven`

---

## Part 1: Frontend (see it running on your computer)

### Step 1. Install Node.js
If `node -v` in a terminal prints v20 or newer, skip this. Otherwise install the LTS version from nodejs.org.

### Step 2. Install and start
Open a terminal in `C:\Users\nnn\OneDrive\Raven` and run:

```bash
npm install
npm run dev
```

Open http://localhost:5173. Until Step 5 is done you'll see "Raven needs its Supabase keys". That's expected.

---

## Part 2: Backend (your Supabase project)

### Step 3. Make your push keys (VAPID)
These let Raven send notifications. In the same terminal run:

```bash
npx web-push generate-vapid-keys
```

It prints a **Public Key** and a **Private Key**. Keep both for Steps 4 and 5. Never put the private key in the frontend or in Git.

### Step 4. Create the database
In the Supabase dashboard, open your project, then go to **SQL Editor** and click **New query**. Run these files one at a time, in this order. To run a file, open it from your folder, copy everything, paste it into the editor and click **Run**.

1. `supabase/migrations/20261205000001_raven_core.sql`. This creates the tables and the functions the app calls.
2. `supabase/migrations/20261205000002_raven_platform.sql`. This sets up live updates, file uploads and the reminder schedule, and turns on the `pg_net` and `pg_cron` extensions.
3. `supabase/config.sql`. Before you run it, replace `<VAPID PUBLIC KEY>`, `<VAPID PRIVATE KEY>` and `<your email>` with your own values.

Check that it worked: **Table Editor** should show `handoffs`, `handoff_events`, `push_subscriptions` and `raven_config`. **Storage** should show a bucket called `raven-files`.

If the second file fails on `create extension`, go to **Database > Extensions**, turn on **pg_net** and **pg_cron**, then run the file again.

### Step 5. Connect the frontend to your project
1. In Supabase, go to **Project Settings > API Keys**, or use the **Connect** button. Copy the **Project URL** and the **publishable key**. The legacy **anon** key also works.
2. In your Raven folder, copy `.env.example` to a new file named `.env.local`.
3. In `.env.local`, fill in:
   - `VITE_SUPABASE_URL`: your Project URL
   - `VITE_SUPABASE_ANON_KEY`: your publishable key
   - `VITE_VAPID_PUBLIC_KEY`: the **public** key from Step 3
4. Stop `npm run dev` with Ctrl+C, start it again, and reload http://localhost:5173.

Now try it. Create a handoff, open the receiver link in another browser or in a private window, and tap a state. The sender page should update right away.

### Step 6. Deploy the push function
This function sends the notifications. Pick one way.

**A. In the dashboard (no install):**
1. Go to **Edge Functions**, then **Deploy a new function**, then **Via Editor**.
2. Name the function exactly `raven-push`.
3. Replace the sample code with everything in `supabase/functions/raven-push/index.ts`, then click **Deploy**.
4. Open the function's **Details** or **Settings** and turn **Verify JWT** OFF, then save.

**B. With the Supabase CLI:**
```bash
npx supabase login
npx supabase link --project-ref mmiznroogdbceuvccwam
npx supabase functions deploy raven-push --no-verify-jwt
```

Verify JWT must be off because the database itself calls this function. It is still safe: the function only accepts an event id, and each event can be pushed only once.

---

## Part 3: Go live

### Step 7. Deploy the frontend (Vercel)
1. Push the folder to your GitHub repo (`Relay-Labs1/Raven`). `.env.local` is git-ignored and won't be uploaded.
2. In Vercel, click **Add New > Project** and import the repo. The framework is detected as Vite.
3. Under **Environment Variables**, add the same three `VITE_...` values from your `.env.local`.
4. Click **Deploy**.
5. Back in Supabase **SQL Editor**, point notification links at your live site:
   ```sql
   update public.raven_config set value = 'https://<your-vercel-domain>' where key = 'app_url';
   ```

### Step 8. Test on your phone
1. Open your live site, create a handoff and tap **Ping me on changes**.
2. Send the link to a second phone over WhatsApp and tap **In progress** there.
3. Your phone should get a ping.

On iPhone, pings only work after you tap **Share > Add to Home Screen** and open Raven from the icon.

---

## Good to know
- **Reminders** run every 10 minutes. You can see the job under **Integrations > Cron**, or with `select * from cron.job;`.
- **Push logs:** go to **Edge Functions > raven-push > Logs**. Each call's result is also stored in `net._http_response`.
- **Logo:** `public/raven.svg` is a placeholder. Replace it with your final mark from `brand/products/raven/final-v2/`, then run `npm run icons` to rebuild the app icons.
- **Unused project:** I created an extra Supabase project named "raven" in your "Builders" organization before you shared yours. Raven doesn't use it. You can delete it in **Project Settings > General**.
