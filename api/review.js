// Serverless function (Vercel): sends the trader's screenshots and prompt to Claude
// and returns the written answer. The Anthropic API key stays on the server.
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   ANTHROPIC_API_KEY  required — from console.anthropic.com
//   ANTHROPIC_MODEL    optional — defaults to claude-sonnet-5-5
//   ACCESS_CODE        optional — if set, visitors must enter this code before the AI will run
//   HOURLY_LIMIT       optional — max AI requests per visitor per hour (default 20)
//   SUPABASE_URL / SUPABASE_ANON_KEY  set for accounts (stage 3)
//   REQUIRE_LOGIN      optional — set to 1 so only signed-in users can run AI reviews
//   Paid plans: see api/_lib.js (STRIPE_SECRET_KEY, FREE_REVIEWS, PRO_REVIEWS, UNLIMITED_EMAILS)

import { getUser, planFor, usage, STRIPE_KEY } from './_lib.js';

export const config = { maxDuration: 300, api: { bodyParser: { sizeLimit: '4.5mb' } } };

const MAX_IMAGES = 4, REPORT_IMAGES = 10;
const reports = new Map(); // monthly reports per user per day (soft cap)
const hits = new Map(); // simple per-visitor limit (resets when the server instance restarts)

function limited(ip) {
  const max = parseInt(process.env.HOURLY_LIMIT || '20', 10);
  const now = Date.now(), hour = 3600_000;
  const list = (hits.get(ip) || []).filter(t => now - t < hour);
  if (list.length >= max) { hits.set(ip, list); return true; }
  list.push(now); hits.set(ip, list);
  return false;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(500).json({ error: 'The server has no ANTHROPIC_API_KEY set yet.' });

  // Who is asking? Signed-in users are checked with Supabase; otherwise the optional access code applies.
  const user = await getUser(req);
  const userId = user?.id || null;
  const code = process.env.ACCESS_CODE;
  const hasCode = !!code && req.headers['x-access-code'] === code;
  const paid = !!STRIPE_KEY(); // paid plans switched on

  if ((process.env.REQUIRE_LOGIN === '1' || paid) && !userId && !hasCode) {
    return res.status(401).json({ error: 'Sign in to use AI reviews', code: 'login' });
  }
  if (!userId && code && !hasCode) return res.status(401).json({ error: 'Access code needed' });

  const isReport = req.body?.purpose === 'report';

  // Monthly AI report: Pro only, doesn't use the review allowance
  if (isReport) {
    if (paid && userId && !hasCode) {
      const p = await planFor(user);
      if (p.plan !== 'pro') return res.status(402).json({ code: 'pro', error: 'Monthly AI reports are part of Pro.' });
    }
    const k = (userId || 'anon') + ':' + new Date().toISOString().slice(0, 10), n = reports.get(k) || 0;
    if (n >= 10) return res.status(429).json({ error: 'That\'s a lot of reports today — try again tomorrow.' });
    reports.set(k, n + 1);
  }

  // Monthly allowance by plan (Free / Pro)
  let plan = null, used = 0;
  if (paid && userId && !hasCode && !isReport) {
    plan = await planFor(user);
    try { used = await usage(user); } catch (e) { return res.status(500).json({ error: e.message }); }
    if (plan.limit !== Infinity && used >= plan.limit) {
      return res.status(402).json({
        code: 'limit', plan: plan.plan, used, limit: plan.limit,
        error: plan.plan === 'pro'
          ? `You've used all ${plan.limit} Pro reviews this month. They reset on the 1st.`
          : `You've used your ${plan.limit} free AI reviews this month. Upgrade to Pro for more.`,
      });
    }
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(userId ? 'u:' + userId : ip)) return res.status(429).json({ error: 'Too many reviews this hour — try again later.' });

  const { prompt, images = [] } = req.body || {};
  if (typeof prompt !== 'string' || !prompt.trim()) return res.status(400).json({ error: 'Missing prompt' });
  if (!Array.isArray(images) || images.length > (isReport ? REPORT_IMAGES : MAX_IMAGES)) return res.status(400).json({ error: `Up to ${isReport ? REPORT_IMAGES : MAX_IMAGES} images` });

  const content = [];
  for (const im of images) {
    const type = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(im?.media_type) ? im.media_type : 'image/jpeg';
    if (typeof im?.data !== 'string') return res.status(400).json({ error: 'Bad image' });
    content.push({ type: 'image', source: { type: 'base64', media_type: type, data: im.data } });
  }
  content.push({ type: 'text', text: prompt.slice(0, isReport ? 60000 : 20000) });

  try {
    const call = async (msgs) => {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: isReport ? 6000 : 8000, messages: msgs }),
      });
      return { r, d: await r.json().catch(() => ({})) };
    };
    let { r, d } = await call([{ role: 'user', content }]);
    if (!r.ok) {
      const msg = d?.error?.message || `AI request failed (${r.status})`;
      return res.status(r.status === 429 ? 429 : 502).json({ error: msg });
    }
    let text = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    // The app expects JSON. If the reply has none, ask once more for just the JSON (free — counts as one review).
    if (!text.includes('{') && d.stop_reason !== 'refusal') {
      const again = await call([{ role: 'user', content }, { role: 'assistant', content: text || '(no reply)' }, { role: 'user', content: 'Please reply again with ONLY the JSON object in the format asked for — start with { and end with }, no other text.' }]);
      if (again.r.ok) { const t2 = (again.d.content || []).filter(b => b.type === 'text').map(b => b.text).join(''); if (t2.includes('{')) { text = t2; d = again.d; } }
    }
    if (d.stop_reason === 'refusal' && !text.includes('{')) return res.status(422).json({ error: 'The AI couldn’t review these screenshots. Try different charts or remove anything that isn’t a price chart.' });
    let allowance = null;
    if (plan) {
      try { used = await usage(user, 1); } catch (e) { used += 1; }
      allowance = { plan: plan.plan, used, limit: plan.limit === Infinity ? null : plan.limit };
    }
    return res.status(200).json({ text, truncated: d.stop_reason === 'max_tokens', allowance });
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach the AI right now' });
  }
}
