// Serverless function (Vercel): returns how many units of `to` one unit of `from` buys.
// Uses live OANDA prices if OANDA_API_KEY and OANDA_ACCOUNT_ID are set,
// otherwise free daily reference rates (European Central Bank, via Frankfurter).

const CCY = ['GBP', 'USD', 'EUR', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'];

async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function oandaRate(from, to) {
  const host = process.env.OANDA_ENV === 'live' ? 'api-fxtrade.oanda.com' : 'api-fxpractice.oanda.com';
  const acct = process.env.OANDA_ACCOUNT_ID;
  const headers = { Authorization: `Bearer ${process.env.OANDA_API_KEY}` };
  // OANDA lists each pair one way round only, so try both directions.
  for (const [inst, invert] of [[`${from}_${to}`, false], [`${to}_${from}`, true]]) {
    try {
      const d = await getJson(`https://${host}/v3/accounts/${acct}/pricing?instruments=${inst}`, headers);
      const p = d.prices && d.prices[0];
      if (!p) continue;
      const mid = (parseFloat(p.bids[0].price) + parseFloat(p.asks[0].price)) / 2;
      if (!(mid > 0)) continue;
      return { rate: invert ? 1 / mid : mid, source: 'OANDA live', time: p.time };
    } catch (e) { /* try the other direction */ }
  }
  throw new Error('OANDA price not available');
}

async function freeRate(from, to) {
  const urls = [
    `https://api.frankfurter.dev/v1/latest?from=${from}&to=${to}`,
    `https://api.frankfurter.app/latest?from=${from}&to=${to}`,
  ];
  for (const u of urls) {
    try {
      const d = await getJson(u);
      const rate = d.rates && d.rates[to];
      if (rate > 0) return { rate, source: 'ECB daily reference rate', time: d.date };
    } catch (e) { /* try next */ }
  }
  throw new Error('Free rate service not available');
}

export default async function handler(req, res) {
  const from = String(req.query.from || '').toUpperCase();
  const to = String(req.query.to || '').toUpperCase();
  if (!CCY.includes(from) || !CCY.includes(to)) {
    return res.status(400).json({ error: 'Unsupported currency' });
  }
  if (from === to) return res.status(200).json({ rate: 1, source: 'same currency', time: null });

  const useOanda = process.env.OANDA_API_KEY && process.env.OANDA_ACCOUNT_ID;
  try {
    let out;
    if (useOanda) {
      try { out = await oandaRate(from, to); } catch (e) { out = await freeRate(from, to); }
    } else {
      out = await freeRate(from, to);
    }
    // Cache briefly at the edge: live prices for 30s, daily rates for an hour.
    res.setHeader('Cache-Control', `s-maxage=${out.source === 'OANDA live' ? 30 : 3600}, stale-while-revalidate=60`);
    return res.status(200).json(out);
  } catch (e) {
    return res.status(502).json({ error: 'Could not get an exchange rate right now' });
  }
}
