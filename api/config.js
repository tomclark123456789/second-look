// Public settings the app needs in the browser. The Supabase anon/publishable key
// is designed to be public — your data is protected by the database's row-level security.
const clean = v => (v || '').trim().replace(/^["']|["']$/g, '').replace(/^[A-Z_]+=/, '').trim();
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let url = clean(process.env.SUPABASE_URL).replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
  const anon = clean(process.env.SUPABASE_ANON_KEY);
  res.status(200).json({ url: url || null, anon: anon || null, requireLogin: process.env.REQUIRE_LOGIN === '1',
    support: clean(process.env.SUPPORT_EMAIL) || 'tomclark918@gmail.com' });
}
