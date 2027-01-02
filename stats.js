// Anonymous visit counter for the owner dashboard.
// No cookies and nothing saved on the visitor's device: a random id lives only while the page is open.
// Sends: first section opened, where the visit came from, device type, installed app or not.
(() => {
  try {
    if (localStorage.getItem('sl-no-stats') === '1') return;         // the owner's own devices aren't counted
    if (/^(localhost|127\.|192\.168\.)/.test(location.hostname)) return;
  } catch (e) {}
  const sid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 24);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ua = navigator.userAgent;
  const device = /iPad|Tablet/i.test(ua) ? 'tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'mobile' : 'desktop';
  const path = (location.hash.replace(/^#/, '').split(/[?&/]/)[0] || 'home').slice(0, 30);
  const source = (() => {
    const q = new URLSearchParams(location.search), utm = q.get('utm_source');
    if (utm) return utm.slice(0, 30);
    if (installed || q.get('source') === 'app') return 'Installed app';
    let h = ''; try { h = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch (e) {}
    if (!h || h === location.hostname.replace(/^www\./, '')) return 'Direct';
    const known = [[/tiktok/, 'TikTok'], [/instagram/, 'Instagram'], [/youtube|youtu\.be/, 'YouTube'], [/google\./, 'Google'],
      [/bing\./, 'Bing'], [/facebook|fb\./, 'Facebook'], [/t\.co$|twitter|x\.com/, 'X'], [/reddit/, 'Reddit'], [/linkedin/, 'LinkedIn']];
    for (const [re, name] of known) if (re.test(h)) return name;
    return h.slice(0, 30);
  })();
  let cfg = null, last = 0;
  const token = () => {
    try { const k = Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k)); const v = k && JSON.parse(localStorage.getItem(k)); return v?.access_token || null; } catch (e) { return null; }
  };
  const ping = async () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < 25000) return;
    last = Date.now();
    try {
      if (!cfg) cfg = await (await fetch('/api/config')).json();
      if (!cfg?.url || !cfg?.anon) return;
      const send = bearer => fetch(cfg.url + '/rest/v1/rpc/slfx_ping', {
        method: 'POST', keepalive: true,
        headers: { apikey: cfg.anon, Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_sid: sid, p_path: path, p_source: source, p_device: device, p_installed: installed }),
      });
      const t = token(), r = await send(t || cfg.anon);
      if (t && r.status === 401) await send(cfg.anon);   // expired sign-in: count it anonymously
    } catch (e) {}
  };
  setTimeout(ping, 1500);
  setInterval(ping, 60000);
  document.addEventListener('visibilitychange', ping);
})();
