// Plans and payments (Stripe).
//   GET  /api/billing?a=plan      → { enabled, plan, used, limit, price }
//   POST /api/billing?a=checkout  → { url } Stripe Checkout for Second Look Pro (body { interval: 'month' | 'year' })
//   POST /api/billing?a=portal    → { url } Stripe customer portal (cancel, change card, invoices)
//   POST /api/billing?a=delete    → { ok } cancels any subscription, then deletes the account and all its data
import { getUser, stripe, priceId, yearlyPriceId, planFor, usage, activeSub, hadSub, TRIAL_DAYS, STRIPE_KEY, SB_URL, SB_KEY } from './_lib.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const a = String(req.query?.a || 'plan');
  const enabled = !!STRIPE_KEY();
  const user = await getUser(req);

  if (a === 'delete') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
    if (!user) return res.status(401).json({ code: 'login', error: 'Sign in first' });
    try {
      // 1. Stop any payments so nobody is charged after deleting
      if (enabled) {
        for (let i = 0; i < 5; i++) {
          const sub = await activeSub(user.id);
          if (!sub) break;
          await stripe('subscriptions/' + sub.id, { method: 'DELETE' });
        }
      }
      // 2. Delete the login and everything linked to it (journal, checklists, profile, usage)
      const r = await fetch(`${SB_URL()}/rest/v1/rpc/delete_my_account`, {
        method: 'POST',
        headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + user.token, 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!r.ok) throw new Error('Account deletion is not set up yet — run the latest supabase-setup.sql');
      return res.status(200).json({ ok: true });
    } catch (e) {
      return res.status(502).json({ error: e.message || 'Could not delete the account' });
    }
  }

  if (!enabled) return res.status(200).json({ enabled: false });
  if (!user) return res.status(a === 'plan' ? 200 : 401).json({ enabled, plan: null, code: 'login', error: 'Sign in first' });

  const origin = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  try {
    if (a === 'plan') {
      const p = await planFor(user);
      const used = await usage(user).catch(() => 0);
      const asPrice = pr => ({ amount: pr.unit_amount / 100, currency: pr.currency, interval: pr.recurring?.interval || 'month' });
      let price = null, yearly = null, subPrice = null;
      try { price = asPrice(await stripe('prices/' + (await priceId()))); } catch (e) { /* show without price */ }
      try { const y = await yearlyPriceId(); if (y) yearly = asPrice(await stripe('prices/' + y)); } catch (e) { /* no yearly plan */ }
      try { const sp = p.sub?.items?.data?.[0]?.price; if (sp?.unit_amount != null) subPrice = asPrice(sp); } catch (e) {}
      return res.status(200).json({
        enabled, plan: p.plan, owner: !!p.owner, used,
        limit: p.limit === Infinity ? null : p.limit, price, yearly, subPrice,
        renews: p.sub?.current_period_end || p.sub?.items?.data?.[0]?.current_period_end || null,
        cancelling: !!p.sub?.cancel_at_period_end,
        trialing: p.sub?.status === 'trialing', trialEnd: p.sub?.trial_end || null,
        trialDays: p.plan === 'free' && TRIAL_DAYS() && !(await hadSub(user.id).catch(() => true)) ? TRIAL_DAYS() : 0,
      });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });

    if (a === 'checkout') {
      const p = await planFor(user);
      if (p.plan === 'pro') return res.status(400).json({ error: 'You are already on Pro' });
      // 7-day free trial for first-time subscribers: the card is saved now (£0 today) and charged automatically when the trial ends
      const trial = TRIAL_DAYS() && !(await hadSub(user.id).catch(() => true)) ? TRIAL_DAYS() : 0;
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
      const wantYear = (body?.interval || req.query?.interval) === 'year';
      const yp = wantYear ? await yearlyPriceId() : null;
      if (wantYear && !yp) return res.status(400).json({ error: 'The yearly plan is not available yet' });
      const sub = { metadata: { uid: user.id } };
      if (trial) { sub.trial_period_days = trial; sub.trial_settings = { end_behavior: { missing_payment_method: 'cancel' } }; }
      const s = await stripe('checkout/sessions', {
        method: 'POST',
        body: {
          mode: 'subscription',
          line_items: { 0: { price: yp || await priceId(), quantity: 1 } },
          customer_email: user.email,
          client_reference_id: user.id,
          subscription_data: sub,
          metadata: { uid: user.id },
          allow_promotion_codes: 'true',
          payment_method_collection: trial ? 'always' : 'if_required', // trial: always take the card; a 100%-off code alone needs none
          success_url: origin + '/?upgraded=1',
          cancel_url: origin + '/',
        },
      });
      return res.status(200).json({ url: s.url });
    }

    if (a === 'portal') {
      const p = await planFor(user);
      if (!p.sub) return res.status(400).json({ error: 'No subscription to manage' });
      const s = await stripe('billing_portal/sessions', {
        method: 'POST', body: { customer: p.sub.customer, return_url: origin + '/' },
      });
      return res.status(200).json({ url: s.url });
    }
    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    return res.status(502).json({ error: e.message || 'Billing is unavailable right now' });
  }
}
