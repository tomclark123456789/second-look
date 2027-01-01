// Serverless function (Vercel): returns how many units of `to` one unit of `from` buys.
// Uses free daily reference rates from the European Central Bank (via Frankfurter),
// which may be shown to users. (OANDA's API licence only allows personal use, so it isn't used here.)

const CCY = ['GBP', 'USD', 'EUR', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'];

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function ecbRate(from, to) {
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
  throw new Error('Rate service not available');
}

export default async function handler(req, res) {
  const from = String(req.query.from || '').toUpperCase();
  const to = String(req.query.to || '').toUpperCase();
  if (!CCY.includes(from) || !CCY.includes(to)) {
    return res.status(400).json({ error: 'Unsupported currency' });
  }
  if (from === to) return res.status(200).json({ rate: 1, source: 'same currency', time: null });
  try {
    const out = await ecbRate(from, to);
    // Daily rates: cache at the edge for an hour.
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=600');
    return res.status(200).json(out);
  } catch (e) {
    return res.status(502).json({ error: 'Could not get an exchange rate right now' });
  }
}
