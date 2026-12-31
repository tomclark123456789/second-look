// Shared helpers for the API (files starting with _ are not deployed as endpoints).
//
// Plans (stage 4):
//   STRIPE_SECRET_KEY  sk_test_… (sandbox) or sk_live_… — turns paid plans on
//   STRIPE_PRICE       optional — price_… or prod_… for Second Look Pro (monthly)
//   STRIPE_PRICE_YEARLY optional — price_… for the yearly plan; if not set, the yearly price on the same product is found automatically
//   FREE_REVIEWS       optional — AI reviews a month on Free (default 3)
//   PRO_REVIEWS        optional — AI reviews a month on Pro (default 100)
//   UNLIMITED_EMAILS   optional — comma-separated emails with no limit (e.g. the owner)

export const clean = v => (v || '').trim().replace(/^["']|["']$/g, '').replace(/^[A-Z_]+=/, '').trim();
export const SB_URL = () => clean(process.env.SUPABASE_URL).replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
export const SB_KEY = () => clean(process.env.SUPABASE_ANON_KEY);
export const STRIPE_KEY = () => clean(process.env.STRIPE_SECRET_KEY);
const DEFAULT_PRODUCT = 'prod_VoF0gC8QrxNt0W';

// Who is signed in? Returns { id, email, token } or null.
export async function getUser(req) {
  const auth = String(req.headers.authorization || '');
  if (!auth.startsWith('Bearer ') || !SB_URL() || !SB_KEY()) return null;
  try {
    const r = await fetch(`${SB_URL()}/auth/v1/user`, { headers: { apikey: SB_KEY(), Authorization: auth } });
    if (!r.ok) return null;
    const u = await r.json();
    return u?.id ? { id: u.id, email: (u.email || '').toLowerCase(), token: auth.slice(7) } : null;
  } catch (e) { return null; }
}

// Minimal Stripe API client (form-encoded).
export async function stripe(path, { method = 'GET', body } = {}) {
  const enc = (o, pre = '') => Object.entries(o).flatMap(([k, v]) => {
    const key = pre ? `${pre}[${k}]` : k;
    return v && typeof v === 'object' ? enc(v, key) : [[key, String(v)]];
  });
  const r = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + STRIPE_KEY(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body ? new URLSearchParams(enc(body)).toString() : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || `Stripe error ${r.status}`);
  return d;
}

export async function priceId() {
  const p = clean(process.env.STRIPE_PRICE) || DEFAULT_PRODUCT;
  if (p.startsWith('price_')) return p;
  const prod = await stripe('products/' + encodeURIComponent(p));
  const dp = prod.default_price;
  if (!dp) throw new Error('The Pro product has no price yet');
  return typeof dp === 'string' ? dp : dp.id;
}

// Yearly plan: STRIPE_PRICE_YEARLY, or the active yearly recurring price on the Pro product. null if there isn't one.
export async function yearlyPriceId() {
  const y = clean(process.env.STRIPE_PRICE_YEARLY);
  if (y.startsWith('price_')) return y;
  const m = await stripe('prices/' + (await priceId()));
  const prod = typeof m.product === 'string' ? m.product : m.product?.id;
  const d = await stripe('prices?active=true&type=recurring&limit=20&product=' + encodeURIComponent(prod));
  const p = (d.data || []).find(x => x.recurring?.interval === 'year');
  return p ? p.id : null;
}

// The user's active Pro subscription, if any.
export async function activeSub(uid) {
  if (!STRIPE_KEY()) return null;
  const q = `metadata['uid']:'${uid.replace(/[^a-f0-9-]/gi, '')}'`;
  const d = await stripe('subscriptions/search?limit=10&query=' + encodeURIComponent(q));
  return (d.data || []).find(s => ['active', 'trialing', 'past_due'].includes(s.status)) || null;
}

// Free trial: TRIAL_DAYS (default 7, 0 = off). One trial per account — anyone who has ever had a subscription doesn't get another.
export const TRIAL_DAYS = () => { const n = parseInt(process.env.TRIAL_DAYS ?? '7', 10); return n > 0 ? n : 0; };
export async function hadSub(uid) {
  if (!STRIPE_KEY()) return false;
  const q = `metadata['uid']:'${uid.replace(/[^a-f0-9-]/gi, '')}'`;
  const d = await stripe('subscriptions/search?limit=1&query=' + encodeURIComponent(q));
  return (d.data || []).length > 0;
}

const month = () => new Date().toISOString().slice(0, 7);

// Reviews used this month (add=1 records one). Stored in Supabase via a locked-down function.
export async function usage(user, add = 0) {
  const r = await fetch(`${SB_URL()}/rest/v1/rpc/review_usage`, {
    method: 'POST',
    headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + user.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_month: month(), p_add: add }),
  });
  if (!r.ok) throw new Error('Usage table missing — run supabase-setup.sql again');
  return Number(await r.json()) || 0;
}

// Plan + allowance for a signed-in user.
export async function planFor(user) {
  const unlimited = clean(process.env.UNLIMITED_EMAILS).toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  if (user.email && unlimited.includes(user.email)) return { plan: 'pro', limit: Infinity, owner: true };
  const sub = await activeSub(user.id).catch(() => null);
  if (sub) return { plan: 'pro', limit: parseInt(process.env.PRO_REVIEWS || '100', 10), sub };
  return { plan: 'free', limit: parseInt(process.env.FREE_REVIEWS || '3', 10) };
}
