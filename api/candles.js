// Historical candles for the backtest replay.
//   GET /api/candles?pair=EURUSD&tf=H4&to=<unix ms>&count=300    → candles ending at `to`
//   GET /api/candles?pair=EURUSD&tf=H4&from=<unix ms>&count=500  → candles starting at `from`
// Needs OANDA_API_KEY in Vercel (a practice/demo token works). Set OANDA_ENV=live for a live-account token.
// PRIVATE: OANDA's API licence is for the account holder's own use, so only signed-in users whose email is in
// OANDA_EMAILS (comma-separated, set in Vercel) get these prices. Everyone else backtests on demo charts or their own data files.
//   GET /api/candles?access=1  → { oanda: true|false } for the signed-in user
import { clean, getUser } from './_lib.js';

const TF = { W: 'W', D: 'D', H4: 'H4', H2: 'H2', H1: 'H1', M30: 'M30', M15: 'M15', M5: 'M5', M1: 'M1' };
const PAIRS = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD',
  'EURGBP', 'EURJPY', 'GBPJPY', 'AUDJPY', 'CADJPY', 'CHFJPY', 'NZDJPY', 'EURAUD', 'EURCAD', 'EURCHF', 'EURNZD',
  'GBPAUD', 'GBPCAD', 'GBPCHF', 'GBPNZD', 'AUDCAD', 'AUDCHF', 'AUDNZD', 'CADCHF', 'NZDCAD', 'NZDCHF'];

export default async function handler(req, res) {
  const key = clean(process.env.OANDA_API_KEY);
  if (!key) return res.status(503).json({ code: 'nodata', error: 'Price history is not connected yet' });

  const allowed = clean(process.env.OANDA_EMAILS).toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  const user = allowed.length ? await getUser(req).catch(() => null) : null;
  const ok = !!(user && user.email && allowed.includes(String(user.email).toLowerCase()));
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.query?.access) return res.status(200).json({ oanda: ok });
  if (!ok) return res.status(403).json({ code: 'private', error: 'Built-in price history is private. Use a demo chart or add your own data.' });
  const pair = String(req.query?.pair || '').toUpperCase();
  const tf = TF[String(req.query?.tf || '')];
  const count = Math.min(5000, Math.max(1, parseInt(req.query?.count, 10) || 300));
  const from = Number(req.query?.from), to = Number(req.query?.to);
  if (!PAIRS.includes(pair) || !tf || !(from > 0 || to > 0)) return res.status(400).json({ error: 'Bad request' });

  const host = clean(process.env.OANDA_ENV).toLowerCase() === 'live' ? 'api-fxtrade.oanda.com' : 'api-fxpractice.oanda.com';
  const q = new URLSearchParams({ price: 'M', granularity: tf, count: String(count) });
  if (from > 0) q.set('from', (from / 1000).toFixed(0)); else q.set('to', (to / 1000).toFixed(0));
  try {
    const r = await fetch(`https://${host}/v3/instruments/${pair.slice(0, 3)}_${pair.slice(3)}/candles?${q}`, {
      headers: { Authorization: 'Bearer ' + key, 'Accept-Datetime-Format': 'UNIX' },
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: d.errorMessage || `Price feed error ${r.status}` });
    const candles = (d.candles || []).filter(c => c.mid && c.complete !== false).map(c => ({
      t: Math.round(parseFloat(c.time) * 1000),
      o: +c.mid.o, h: +c.mid.h, l: +c.mid.l, c: +c.mid.c,
    }));
    // Past prices never change; cache in the user's browser only (a shared CDN copy would skip the Pro check)
    res.setHeader('Cache-Control', 'private, max-age=86400');   // never a shared/CDN copy: private data
    return res.status(200).json({ pair, tf, candles });
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach the price feed' });
  }
}
