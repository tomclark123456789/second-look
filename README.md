# Lot Size Calculator — standalone version

A forex lot size calculator that fetches exchange rates itself, so there is no exchange rate box to fill in.

## What's in this folder

- `index.html` — the calculator page
- `api/rates.js` — a small server function that gets the exchange rate
- `package.json` — tells the host how to run the function

## Rates

- **Default (no sign-up):** free daily reference rates from the European Central Bank (via Frankfurter). Updated once each working day.
- **Live (optional):** add your OANDA API details (step 5 below) and it switches to live OANDA prices automatically, refreshed every 30 seconds.

If a rate can't be loaded, the page shows a box to type it in, so the calculator always works.

## Put it online with Vercel (free)

1. **GitHub:** make a free account at github.com. Click **New repository**, name it `lot-size-calculator`, and create it.
2. **Upload the files:** in the new repository click **Add file → Upload files**, then drag in `index.html`, `package.json`, `README.md` and the `api` folder. Click **Commit changes**.
3. **Vercel:** make a free account at vercel.com and sign in with GitHub.
4. **Deploy:** click **Add New → Project**, pick `lot-size-calculator`, leave the settings as they are and click **Deploy**. After a minute you get a link like `lot-size-calculator.vercel.app`.
5. **Optional — live OANDA prices:** in OANDA, go to **Manage API Access** and generate a token. Note your account ID (it looks like `101-004-1234567-001`). In Vercel open your project → **Settings → Environment Variables** and add:
   - `OANDA_API_KEY` = your token
   - `OANDA_ACCOUNT_ID` = your account ID
   - `OANDA_ENV` = `practice` for a demo account, or `live` for a real one

   Then go to **Deployments** and click **Redeploy**. The rate line will say "OANDA live".

Keep your OANDA token secret. It only lives in Vercel's settings, never in the page, so visitors can't see it.

## Later stages

- Stage 2: AI trade review (Anthropic API key, stored the same way)
- Stage 3: logins and journal (Supabase)
- Stage 4: payments (Stripe)
