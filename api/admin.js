// Owner dashboard numbers. Only answers for an account listed in the slfx_admins table
// (the database checks this; see supabase-dashboard.sql). Subscriptions come from Stripe.
import { getUser, SB_URL, SB_KEY, STRIPE_KEY, stripe } from './_lib.js';

const PERIODS = { '7d': 7, '30d': 30, '6m': 182, '1y': 365, all: 100000 };

async function subStats(period) {
  if (!STRIPE_KEY()) return null;
  const now = Date.now() / 1000, DAY = 86400, since = now - (PERIODS[period] || 7) * DAY;
  let after = '', all = [];
  for (let i = 0; i < 10; i++) {
    const d = await stripe('subscriptions?status=all&limit=100' + (after ? '&starting_after=' + after : ''));
    all = all.concat(d.data || []);
    if (!d.has_more || !d.data?.length) break;
    after = d.data[d.data.length - 1].id;
  }
  const out = { pro: 0, trialing: 0, past_due: 0, cancelling: 0, monthly: 0, yearly: 0, mrr: 0, new: 0, trials_started: 0, cancelled: 0, currency: 'gbp' };
  for (const s of all) {
    const item = s.items?.data?.[0], price = item?.price, qty = item?.quantity || 1;
    if (price?.currency) out.currency = price.currency;
    if (s.status === 'canceled') { if ((s.canceled_at || 0) >= since) out.cancelled++; continue; }
    if (!['active', 'trialing', 'past_due'].includes(s.status)) continue;
    if (s.created >= since) { out.new++; if (s.trial_start && s.trial_start >= since) out.trials_started++; }
    if (s.cancel_at_period_end) out.cancelling++;
    if (s.status === 'trialing') { out.trialing++; continue; }
    if (s.status === 'past_due') out.past_due++; else out.pro++;
    const yearly = price?.recurring?.interval === 'year';
    if (yearly) out.yearly++; else out.monthly++;
    const amt = (price?.unit_amount || 0) * qty;
    if (s.status === 'active') out.mrr += yearly ? amt / 12 : amt;
  }
  out.mrr = Math.round(out.mrr); // in pence
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const period = PERIODS[req.query?.period] ? req.query.period : '7d';
  const user = await getUser(req).catch(() => null);
  if (!user) return res.status(401).json({ error: 'Sign in first.' });
  // The database decides who is the owner: this fails for everyone else.
  const r = await fetch(`${SB_URL()}/rest/v1/rpc/slfx_admin_stats`, {
    method: 'POST',
    headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + user.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_period: period }),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    if (/not allowed/.test(t)) return res.status(403).json({ error: 'This dashboard is private.' });
    return res.status(500).json({ error: 'Dashboard not set up yet: run supabase-dashboard.sql in Supabase.', setup: true });
  }
  const site = await r.json();
  let subs = null, subsError = null;
  try { subs = await subStats(period); } catch (e) { subsError = e.message || 'Could not reach Stripe'; }
  return res.status(200).json({ period, site, subs, subsError, at: new Date().toISOString() });
}
