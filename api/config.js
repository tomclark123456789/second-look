// Public settings the app needs in the browser. The Supabase anon/publishable key
// is designed to be public — your data is protected by the database's row-level security.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=300');
  res.status(200).json({
    url: process.env.SUPABASE_URL || null,
    anon: process.env.SUPABASE_ANON_KEY || null,
    requireLogin: process.env.REQUIRE_LOGIN === '1',
  });
}
