/* Second LookFx landing page for first-time visitors (website only).
   Shown to signed-out visitors on each visit until they've used the app (reviewed, logged a trade or edited a checklist).
   To switch it off: set ON to false, or remove the landing.js line from the page. */
(function(){
 var ON=true;
 if(!ON)return;
 try{
  var q=new URLSearchParams(location.search);
  if(q.has('nolanding')||q.get('source')==='app')return;
  if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)return;
  if(location.hash&&location.hash.length>1)return;
  var ls=localStorage;
  /* shown to signed-out visitors until they've actually used the app; once per visit */
  if(ls.getItem('sl-used')||ls.getItem('tk-trades'))return;
  if(sessionStorage.getItem('sl-landed'))return;
  for(var i=0;i<ls.length;i++){if(/^sb-.*-auth-token$/.test(ls.key(i)))return}
 }catch(e){return}
 window.__slLanding=true;

 var LOGO='<svg viewBox="0 0 112 112" aria-hidden="true"><defs><radialGradient id="lpg" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#3A3F48"/><stop offset="1" stop-color="#121418"/></radialGradient><clipPath id="lpc"><circle cx="50" cy="50" r="31"/></clipPath></defs><circle cx="50" cy="50" r="31" fill="url(#lpg)"/><g clip-path="url(#lpc)"><path d="M14 50 H86" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" opacity=".75"/><path d="M24 56.5V66.6M37 54V66.5M43.5 39.5V58M50 36V47M69.5 40.5V51.5M76 34V46" stroke="#4ADE80" stroke-width="1.3"/><path d="M30.5 58V64M56.5 40V48M63 44V54" stroke="#F87171" stroke-width="1.3"/><g fill="#4ADE80"><rect x="22" y="60" width="4" height="4"/><rect x="35" y="56" width="4" height="6"/><rect x="41.5" y="44" width="4" height="12"/><rect x="48" y="41" width="4" height="3"/><rect x="67.5" y="44" width="4" height="5"/><rect x="74" y="37" width="4" height="7"/></g><g fill="#F87171"><rect x="28.5" y="60" width="4" height="2"/><rect x="54.5" y="41" width="4" height="5"/><rect x="61" y="46" width="4" height="3"/></g></g><circle cx="50" cy="50" r="35" fill="none" stroke="#fff" stroke-width="5"/><path d="M75 75 L104 104" stroke="#fff" stroke-width="8.5" stroke-linecap="round"/></svg>';
 var I=function(d){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'};
 var ic={review:I('M4 5h16v11H4zM8 20h8M12 16v4M7 12l3-3 2 2 4-4'),fix:I('M4 17l4-4 3 3 7-7M14 9h4v4'),journal:I('M6 3h11a1 1 0 0 1 1 1v16l-3-2-3 2-3-2-3 2V4a1 1 0 0 1 1-1zM9 8h6M9 12h6'),back:I('M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v4l3 2'),list:I('M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2'),game:I('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.5-4.5'),calc:I('M6 3h12v18H6zM9 7h6M9 11h1M12 11h1M15 11h0M9 15h1M12 15h1M15 15v3'),learn:I('M3 7l9-4 9 4-9 4zM7 9v5c0 1.5 2.5 3 5 3s5-1.5 5-3V9')};
 var css='\
#slLand{position:fixed;inset:0;z-index:2147483000;overflow-y:auto;overscroll-behavior:contain;color:#fff;font-family:Inter,system-ui,sans-serif;background:\
 radial-gradient(60vmax 45vmax at 90% 6%,#575C66 0,rgba(87,92,102,0) 100%),radial-gradient(40vmax 32vmax at 4% 18%,#4A4F58 0,rgba(74,79,88,0) 100%),\
 radial-gradient(44vmax 34vmax at 30% 30%,#0B0C0F 0,rgba(11,12,15,0) 100%),radial-gradient(50vmax 38vmax at 60% 60%,#4C515A 0,rgba(76,81,90,0) 100%),\
 radial-gradient(44vmax 34vmax at 86% 80%,#0B0C0F 0,rgba(11,12,15,0) 100%),radial-gradient(50vmax 40vmax at 12% 92%,#4A4E57 0,rgba(74,78,87,0) 100%),#1B1D22;background-attachment:fixed}\
#slLand *{box-sizing:border-box}\
#slLand a{color:#86EFAC}\
.lp-in{max-width:1120px;margin:0 auto;padding:18px 20px 40px}\
.lp-top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0 10px}\
.lp-brand{display:flex;align-items:center;gap:10px}.lp-brand svg{width:40px;height:40px}\
.lp-brand b{display:block;font-size:19px;letter-spacing:-.3px}.lp-brand small{display:block;color:#4ADE80;font-size:11.5px;font-weight:600;margin-top:1px}\
.lp-ghost{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.22);color:#fff;border-radius:999px;padding:10px 18px;font:600 14px Inter,sans-serif;cursor:pointer;min-height:44px;box-shadow:inset 0 1px 0 rgba(255,255,255,.2)}\
.lp-ghost:hover{background:rgba(255,255,255,.16)}\
.lp-go{background:linear-gradient(180deg,rgba(255,255,255,.34) 0%,rgba(255,255,255,.1) 48%,rgba(255,255,255,0) 52%),linear-gradient(180deg,#189A4A,#0F6630);color:#fff;border:0;border-radius:14px;padding:16px 30px;font:700 17px Inter,sans-serif;cursor:pointer;min-height:52px;text-shadow:0 1px 2px rgba(0,0,0,.35);box-shadow:0 3px 8px rgba(0,0,0,.3),0 0 14px rgba(34,197,94,.18),inset 0 1px 0 rgba(255,255,255,.4)}\
.lp-go:hover{filter:brightness(1.1)}\
.lp-glass{background:linear-gradient(160deg,rgba(255,255,255,.09),rgba(255,255,255,.03) 40%,rgba(255,255,255,.02)),rgba(30,33,38,.5);-webkit-backdrop-filter:blur(24px) saturate(170%);backdrop-filter:blur(24px) saturate(170%);border:1px solid rgba(255,255,255,.18);border-radius:20px;box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 10px 28px rgba(0,0,0,.3)}\
.lp-hero{display:flex;flex-wrap:wrap;align-items:center;gap:40px;padding:42px 0 30px}\
.lp-hero>div:first-child{flex:1 1 420px;min-width:0}\
.lp-hero h1{font-size:clamp(34px,5.4vw,58px);line-height:1.04;letter-spacing:-1.5px;margin:0 0 16px}\
.lp-hero h1 em{font-style:normal;color:#4ADE80}\
.lp-lead{font-size:18px;line-height:1.5;color:#E3E7ED;margin:0 0 24px;max-width:540px}\
.lp-ctas{display:flex;flex-wrap:wrap;align-items:center;gap:14px}\
.lp-note{font-size:13.5px;color:#D1D5DB}\
.lp-demo{flex:1 1 360px;max-width:440px;padding:18px;display:flex;flex-direction:column;gap:12px}\
.lp-score{display:flex;gap:14px;align-items:center}\
.lp-ring{width:84px;height:84px;border-radius:50%;background:conic-gradient(#4ADE80 82%,rgba(255,255,255,.12) 0);display:grid;place-items:center;flex:none;box-shadow:0 0 14px rgba(74,222,128,.18)}\
.lp-ring span{width:64px;height:64px;border-radius:50%;background:#23262C;display:grid;place-items:center;font-weight:800;font-size:20px}\
.lp-score b{font-size:17px;display:block}.lp-score p{margin:3px 0 0;font-size:13.5px;color:#D1D5DB}\
.lp-ck{display:flex;flex-direction:column;gap:7px;font-size:13.5px}\
.lp-ck div{display:flex;gap:8px;align-items:center}\
.lp-ck i{width:18px;height:18px;border-radius:50%;flex:none;display:grid;place-items:center;font-style:normal;font-size:11px;font-weight:800}\
.lp-ck .y{background:#16A34A}.lp-ck .n{background:#DC2626}\
.lp-fix{display:grid;grid-template-columns:auto 1fr 1fr;gap:6px 12px;font-size:13px;padding:10px 12px;border-radius:12px;background:rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.1)}\
.lp-fix .h{color:#D1D5DB;font-weight:600}.lp-fix .g{color:#4ADE80;font-weight:700}\
.lp-sec{padding:34px 0 10px}\
.lp-sec h2{font-size:clamp(26px,3.4vw,36px);letter-spacing:-.8px;margin:0 0 8px}\
.lp-sec>p{color:#E3E7ED;margin:0 0 22px;font-size:16px}\
.lp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}\
.lp-f{padding:18px}.lp-f svg{width:28px;height:28px;color:#4ADE80}.lp-f b{display:block;font-size:16px;margin:10px 0 4px}.lp-f p{margin:0;font-size:14px;line-height:1.45;color:#D9DDE3}\
.lp-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;counter-reset:s}\
.lp-step{padding:18px;counter-increment:s}.lp-step::before{content:counter(s);display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:linear-gradient(180deg,#189A4A,#0F6630);font-weight:800;margin-bottom:10px}\
.lp-step b{display:block;margin-bottom:4px}.lp-step p{margin:0;font-size:14px;color:#D9DDE3;line-height:1.45}\
.lp-plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}\
.lp-plan{padding:22px}.lp-plan h3{margin:0;font-size:20px}.lp-price{font-size:30px;font-weight:800;margin:8px 0 2px}.lp-price small{font-size:15px;font-weight:600;color:#D1D5DB}\
.lp-plan ul{margin:14px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px;font-size:14.5px}\
.lp-plan li{display:flex;gap:8px}.lp-plan li::before{content:"\\2713";color:#4ADE80;font-weight:800}\
.lp-pro{border-color:rgba(74,222,128,.45)}\
.lp-tag{display:inline-block;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:rgba(74,222,128,.18);color:#86EFAC;margin-left:8px;vertical-align:middle}\
.lp-end{text-align:center;padding:44px 0 20px}.lp-end h2{margin:0 0 16px;font-size:clamp(26px,3.4vw,36px)}\
.lp-foot{border-top:1px solid rgba(255,255,255,.12);margin-top:26px;padding-top:18px;font-size:12.5px;line-height:1.55;color:#C9CED6}\
@media (max-width:560px){.lp-hero{padding-top:22px;gap:26px}.lp-lead{font-size:16px}.lp-go{width:100%}}\
';
 var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
 var d=document.createElement('div');d.id='slLand';d.setAttribute('role','region');d.setAttribute('aria-label','Welcome to Second LookFx');
 d.innerHTML='<div class="lp-in">\
<header class="lp-top"><div class="lp-brand">'+LOGO+'<div><b>Second LookFx</b><small>Trade Review</small></div></div><button type="button" class="lp-ghost" data-lp="signin">Sign in</button></header>\
<section class="lp-hero"><div>\
<h1>Get a <em>second look</em> at every trade before you take it</h1>\
<p class="lp-lead">Upload a screenshot of your chart and get a clear review against your own strategy and checklist, with corrections drawn on your chart. Plus a journal, tracker, backtester and more, in one place.</p>\
<div class="lp-ctas"><button type="button" class="lp-go" data-lp="go">Try it free</button><span class="lp-note">Free plan, no card needed</span></div>\
</div>\
<div class="lp-glass lp-demo" aria-label="Example review">\
<div class="lp-score"><div class="lp-ring"><span>82%</span></div><div><b>Grade B · Potential entry</b><p>Clean retest of the 4H area with the trend</p></div></div>\
<div class="lp-ck"><div><i class="y">&#10003;</i>Daily and 4H trend agree</div><div><i class="y">&#10003;</i>Price at a clear area of interest</div><div><i class="y">&#10003;</i>Break and retest pattern</div><div><i class="n">&#10005;</i>Stop loss inside the wick</div></div>\
<div class="lp-fix"><span class="h">Fix</span><span class="h">Yours</span><span class="h">Better</span><span>Stop loss</span><span>18 pips</span><span class="g">25 pips, above the swing</span></div>\
</div></section>\
<section class="lp-sec"><h2>Everything in one app</h2><p>Built around your rules, whatever strategy you trade.</p><div class="lp-grid">\
<div class="lp-glass lp-f">'+ic.review+'<b>Trade reviews</b><p>Before, during or after a trade. Graded against your checklist, with what\'s good and what to improve.</p></div>\
<div class="lp-glass lp-f">'+ic.fix+'<b>Corrections on your chart</b><p>See a better stop loss or entry drawn straight onto your screenshot.</p></div>\
<div class="lp-glass lp-f">'+ic.list+'<b>Any strategy</b><p>Set &amp; forget, ICT, supply &amp; demand, trend, breakout, scalping, or your own custom rules.</p></div>\
<div class="lp-glass lp-f">'+ic.journal+'<b>Journal and tracker</b><p>Every trade logged with your stats, plus a monthly report on your habits.</p></div>\
<div class="lp-glass lp-f">'+ic.back+'<b>Backtester</b><p>Practise on demo charts, or add free real price data. 1 minute to weekly, with indicators, sessions and drawing tools.</p></div>\
<div class="lp-glass lp-f">'+ic.game+'<b>Spot the pattern</b><p>A daily challenge and pattern game to sharpen your eye.</p></div>\
<div class="lp-glass lp-f">'+ic.calc+'<b>Lot size calculator</b><p>Position size from your risk and stop, with live rates.</p></div>\
<div class="lp-glass lp-f">'+ic.learn+'<b>Learn</b><p>Short lessons on structure, areas of interest, patterns, risk and psychology.</p></div>\
</div></section>\
<section class="lp-sec"><h2>How it works</h2><p>Three steps, about a minute.</p><div class="lp-steps">\
<div class="lp-glass lp-step"><b>Pick your strategy</b><p>Choose a preset or write your own checklist.</p></div>\
<div class="lp-glass lp-step"><b>Upload your charts</b><p>Add screenshots from TradingView or your broker, plus your entry and stop.</p></div>\
<div class="lp-glass lp-step"><b>Get your review</b><p>A grade, your checklist ticked off, and corrections on the chart.</p></div>\
</div></section>\
<section class="lp-sec"><h2>Plans</h2><p>Start free. Upgrade when you want more.</p><div class="lp-plans">\
<div class="lp-glass lp-plan"><h3>Free</h3><div class="lp-price">£0</div><ul><li>3 trade reviews a month</li><li>Track 3 trades a month</li><li>2 checklists</li><li>Backtest 6 pairs: EUR/USD, GBP/USD, USD/JPY, EUR/GBP, EUR/JPY, GBP/JPY</li><li>Daily challenge, lot size calc and Learn</li></ul></div>\
<div class="lp-glass lp-plan lp-pro"><h3>Pro<span class="lp-tag">7-day free trial</span></h3><div class="lp-price">£9.89<small>/month</small></div><div class="lp-note">or £99.89 a year, saving £18.79</div><ul><li>100 trade reviews a month</li><li>Unlimited trade tracking</li><li>6 checklists</li><li>Every pair in the backtester</li><li>Expert mode, monthly AI report and share card</li></ul></div>\
</div></section>\
<section class="lp-end"><h2>Take your next trade with a second look</h2><button type="button" class="lp-go" data-lp="go">Try it free</button></section>\
<footer class="lp-foot">Second LookFx is an educational tool for reviewing and journaling your own trades. It does not give financial advice or tell you which trades to take. Trading forex carries a high risk of losing money. <a href="/legal.html">Terms and privacy</a></footer>\
</div>';
 document.body.appendChild(d);
 var prevOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';
 function close(then){try{sessionStorage.setItem('sl-landed','1')}catch(e){}window.__slLanding=false;document.documentElement.style.overflow=prevOverflow;d.remove();if(then)then()}
 d.addEventListener('click',function(e){var b=e.target.closest('[data-lp]');if(!b)return;
  if(b.dataset.lp==='go')close(function(){setTimeout(function(){try{if(!localStorage.getItem('sl-welcomed')&&window.slWelcome)window.slWelcome()}catch(e){}},200)});
  else close(function(){setTimeout(function(){try{window.__slMenu&&window.__slMenu.open&&window.__slMenu.open()}catch(e){}},300)})});
})();
