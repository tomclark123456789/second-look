# Second LookFx — stage 2

The full Second LookFx app (AI trade review, chart mark-up, journal, lot size calculator
with live rates, checklist, Learn) running on your own site.

## Files
- `index.html` — the app
- `api/review.js` — sends screenshots to Claude using YOUR Anthropic API key (kept on the server)
- `api/rates.js` — live exchange rates for the lot size calculator
- `package.json`

## Settings (Vercel → your project → Settings → Environment Variables)
| Name | Needed? | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Your key from console.anthropic.com |
| `ACCESS_CODE` | Recommended | Visitors must type this code before the AI runs, so strangers can't use up your credit |
| `HOURLY_LIMIT` | Optional | Max AI reviews per visitor per hour (default 20) |
| `ANTHROPIC_MODEL` | Optional | Defaults to `claude-sonnet-5-5` |

After adding or changing a variable, redeploy (Deployments → ⋯ → Redeploy).

## Storage
Journal, checklist and Learn progress are saved in the visitor's browser for now.
Stage 3 adds accounts so they follow the user across devices.

## Accounts (stage 3)
1. Create a free project at supabase.com.
2. SQL Editor → New query → paste `supabase-setup.sql` → Run.
3. Authentication → URL Configuration → set Site URL to your Vercel address.
4. In Vercel add `SUPABASE_URL` (Project URL) and `SUPABASE_ANON_KEY` (anon / publishable key), then redeploy.
5. Optional: `REQUIRE_LOGIN` = `1` so only signed-in users can run AI reviews.

Signed-out visitors still work — their data stays in their browser and is copied into their account the first time they sign in.


## Stage 4 — Free and Pro plans (Stripe)

Environment variables in Vercel:

| Name | What it is |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_…` in the sandbox, `sk_live_…` when live). Turns plans on. Never share it. |
| `STRIPE_PRICE` | Optional. `price_…` or `prod_…` of Second LookFx Pro (defaults to the sandbox product). |
| `FREE_REVIEWS` | Optional. AI reviews a month on Free (default 3). |
| `PRO_REVIEWS` | Optional. AI reviews a month on Pro (default 100). |
| `UNLIMITED_EMAILS` | Optional. Comma-separated emails with no limit (the owner). |
- `STRIPE_PRICE_YEARLY` (optional) — `price_…` for the yearly Pro plan. Not needed if the yearly price is added to the same Pro product in Stripe — it's found automatically.
- `TRIAL_DAYS` (optional) — free trial length for first-time Pro subscribers. Default `7`; set `0` to switch trials off. The card is taken at checkout (£0 that day) and charged automatically when the trial ends.

Run the "Stage 4" part of `supabase-setup.sql` once in Supabase → SQL Editor.
In Stripe → Settings → Billing → Customer portal, click Save once so "Manage subscription" works.

## Legal, help and account deletion

- `legal.html` — risk disclaimer, terms, subscriptions & refunds, privacy policy, contact.
- Footer links: Legal · Privacy · Help (email) · Delete my account.
- `SUPPORT_EMAIL` (optional, Vercel) — the help email shown in the app and on the legal page.
- Run the "Delete my account" part of `supabase-setup.sql` once in Supabase → SQL Editor.

## Backtest replay

- Backtest tab: random major pair and moment, future hidden, step candle by candle on D / 4H / 30m / 15m.
- Drawing tools: long and short positions (auto TP / SL result), box, trend line, path, text.
- Closed positions can be saved to the Tracker as backtest trades (Tracker has a Live / Backtest switch).
- Needs `OANDA_API_KEY` in Vercel (an OANDA demo/practice API token works). Add `OANDA_ENV=live` only for a live-account token.
  Without it, the tab offers demo prices.
