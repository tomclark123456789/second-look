/* Second LookFx Backtest data sources: Demo chart, Real data (the user's own files) and, for the owner only, OANDA.
   Reads candle files the user picks (Dukascopy, MetaTrader 4/5, HistData), keeps them in this browser
   (IndexedDB), and answers the Backtester's /api/candles requests from them. Nothing is uploaded. */
(function(){
 const PAIRS=['EURUSD','GBPUSD','USDJPY','USDCHF','AUDUSD','USDCAD','NZDUSD','EURGBP','EURJPY','GBPJPY','AUDJPY','CADJPY','CHFJPY','NZDJPY','EURAUD','EURCAD','EURCHF','EURNZD','GBPAUD','GBPCAD','GBPCHF','GBPNZD','AUDCAD','AUDCHF','AUDNZD','CADCHF','NZDCAD','NZDCHF'];
 const FREE=['EURUSD','GBPUSD','USDJPY','EURGBP','EURJPY','GBPJPY'];
 const freeUser=()=>!!(window.slProLocked&&window.slProLocked('btpair'));
 const MAJ7=['EURUSD','GBPUSD','USDJPY','USDCHF','AUDUSD','USDCAD','NZDUSD'];
 const selEl=()=>document.getElementById('btPair');
 const locked=p=>!FREE.includes(p)&&!!(window.slProLocked&&window.slProLocked('btpair'));
 const H=36e5, DAY=864e5, WK=7*DAY, SUN22=3*DAY+22*H;   // 1970-01-04 22:00 UTC, a Sunday: forex week start
 const TF={M1:6e4,M5:3e5,M15:9e5,M30:18e5,H1:H,H2:2*H,H4:4*H,D:DAY,W:WK};
 const bucket=(tf,t)=>{const d=TF[tf];
  if(tf==='W')return Math.floor((t-SUN22)/WK)*WK+SUN22;
  if(tf==='D')return Math.floor((t-22*H)/DAY)*DAY+22*H;          // forex day starts 22:00 UTC (5pm New York)
  if(tf==='H4')return Math.floor((t-2*H)/d)*d+2*H;                 // 4h candles line up with the 22:00 day start
  return Math.floor(t/d)*d};

 /* ---------- storage (IndexedDB) ---------- */
 // Saved per account on this browser: each signed-in account (and signed-out use) has its own set of pairs.
 const DB='sl-local-data';
 const who=()=>{try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^sb-.*-auth-token$/.test(k)){const v=JSON.parse(localStorage.getItem(k)||'null');const id=v&&(v.user&&v.user.id||v.currentSession&&v.currentSession.user&&v.currentSession.user.id);if(id)return 'u:'+id}}}catch(e){}return 'guest'};
 const NS=who();
 const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open(DB,2);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains('pairs'))db.createObjectStore('pairs',{keyPath:'pair'});if(!db.objectStoreNames.contains('data'))db.createObjectStore('data',{keyPath:'k'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
 const tx=async(st,mode,fn)=>{const db=await idb();return new Promise((ok,no)=>{const t=db.transaction(st,mode),s=t.objectStore(st);const r=fn(s);t.oncomplete=()=>ok(r&&r.result);t.onerror=()=>no(t.error)})};
 const store={
  all:async()=>{const rows=await tx('data','readonly',s=>s.getAll());let mine=(rows||[]).filter(r=>r.ns===NS);
   // one-off: data saved before it was per account moves to whoever is using this browser now
   try{const old=await tx('pairs','readonly',s=>s.getAll());if(old&&old.length){for(const r of old){if(!mine.some(m=>m.pair===r.pair)){const v={...r,ns:NS,k:NS+'|'+r.pair};await tx('data','readwrite',s=>s.put(v));mine.push(v)}}await tx('pairs','readwrite',s=>s.clear())}}catch(e){}
   return mine},
  put:v=>tx('data','readwrite',s=>s.put({...v,ns:NS,k:NS+'|'+v.pair})),
  del:pair=>tx('data','readwrite',s=>s.delete(NS+'|'+pair))};

 let saved='practice';try{saved=localStorage.getItem('sl-bt-src')||'practice'}catch(e){}
 const L=window.__slLocal={mode:saved==='oanda'?'practice':saved,oanda:false,pairs:{},sel:null,agg:{},
  pick(){if(this.mode==='oanda'&&this.oanda)return {oanda:true};if(this.mode!=='mine')return null;const v=selEl()?selEl().value:this.sel;
   if(v==='random'||v==='random-all'){const pool=Object.keys(this.pairs).filter(k=>(v==='random-all'||MAJ7.includes(k)||freeUser())&&!locked(k)&&this.pairs[k].t.length>=2000);
    if(!pool.length)return null;this.sel=pool[Math.floor(Math.random()*pool.length)];draw()}else if(this.pairs[v])this.sel=v;
   const p=this.pairs[this.sel];if(!p||p.t.length<2000)return null;if(locked(p.pair)){say('');return {locked:true,pair:p.pair,T:p.t[Math.floor(p.t.length/2)]*1000,title:pl(p.pair)+' needs Pro',
    body:'Backtesting '+pl(p.pair)+' is part of Pro. On the Free plan you can backtest EUR/USD, GBP/USD, USD/JPY, EUR/GBP, EUR/JPY and GBP/JPY.<br><br><button type="button" class="btb go" id="ydUp" style="pointer-events:auto">Unlock with Pro</button>',
    bind(){const u=document.getElementById('ydUp');if(u)u.onclick=()=>{if(window.slProGate)window.slProGate('btpair')}}}}
   const i=Math.floor(p.t.length*(0.15+Math.random()*0.7));return {pair:p.pair,T:p.t[i]*1000}}};

 /* ---------- candles for the Backtester ---------- */
 const lb=(a,t)=>{let lo=0,hi=a.length;while(lo<hi){const m=(lo+hi)>>1;if(a[m].t<t)lo=m+1;else hi=m}return lo};
 const _fetch=window.fetch.bind(window);
 window.fetch=function(u,o){const s=typeof u==='string'?u:(u&&u.url)||'';
  if(s.indexOf('/api/candles')!==0&&s.indexOf(location.origin+'/api/candles')!==0)return _fetch(u,o);
  if(L.mode==='oanda'||s.indexOf('access=1')>0)return _fetch(u,o);
  const q=new URL(s,location.href).searchParams,pair=q.get('pair'),tf=q.get('tf'),n=Math.min(5000,+q.get('count')||300),from=+q.get('from'),to=+q.get('to');
  const P=L.pairs[pair];
  const json=(st,b)=>Promise.resolve(new Response(JSON.stringify(b),{status:st,headers:{'Content-Type':'application/json'}}));
  if(!P||!TF[tf])return json(404,{error:'Load a data file for '+pair+' first'});
  return json(200,{pair,tf,candles:from>0?fwd(P,tf,from,n):back(P,tf,to,n)})};
  const lbT=(t,sec)=>{let lo=0,hi=t.length;while(lo<hi){const m=(lo+hi)>>1;if(t[m]<sec)lo=m+1;else hi=m}return lo};
  const rnd=(pair,v)=>{const f=/JPY/.test(pair)?1e3:1e5;return Math.round(v*f)/f};
  const fin=(P,c)=>({t:c.t,o:rnd(P.pair,c.o),h:rnd(P.pair,c.h),l:rnd(P.pair,c.l),c:rnd(P.pair,c.c)});
  function fwd(P,tf,from,n){const out=[];let cur=null;const start=tf==='M1'?from:bucket(tf,from);
   for(let i=lbT(P.t,Math.floor(start/1000));i<P.t.length;i++){const t=P.t[i]*1000,b=tf==='M1'?t:bucket(tf,t);if(b<from&&tf==='M1')continue;
    if(!cur||cur.t!==b){if(cur){if(cur.t>=start)out.push(fin(P,cur));if(out.length>=n)return out}cur={t:b,o:P.o[i],h:P.h[i],l:P.l[i],c:P.c[i]}}
    else{if(P.h[i]>cur.h)cur.h=P.h[i];if(P.l[i]<cur.l)cur.l=P.l[i];cur.c=P.c[i]}}
   if(cur&&out.length<n&&cur.t>=start)out.push(fin(P,cur));return out}
  function back(P,tf,to,n){const out=[];let cur=null;
   for(let i=lbT(P.t,Math.floor(to/1000)+1+TF[tf]/1000)-1;i>=0;i--){const t=P.t[i]*1000,b=tf==='M1'?t:bucket(tf,t);if(b>to)continue;
    if(!cur||cur.t!==b){if(cur){out.push(fin(P,cur));if(out.length>=n)break}cur={t:b,o:P.o[i],h:P.h[i],l:P.l[i],c:P.c[i]}}
    else{if(P.h[i]>cur.h)cur.h=P.h[i];if(P.l[i]<cur.l)cur.l=P.l[i];cur.o=P.o[i]}}
   if(cur&&out.length<n)out.push(fin(P,cur));return out.reverse()}

 /* ---------- reading files ---------- */
 const MON={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
 function parseTime(a,b){   // returns UTC ms as written in the file, or NaN
  a=String(a).trim();b=b==null?'':String(b).trim();let m;
  if(/^\d{12,13}$/.test(a))return +a;                                                     // epoch ms
  if(/^\d{9,10}$/.test(a)&&!b)return +a*1000;                                             // epoch s
  if((m=a.match(/^(\d{8})\s+(\d{6})$/)))a=m[1],b=m[2];                                     // HistData "20260101 170000"
  if((m=a.match(/^(\d{4})(\d{2})(\d{2})$/))&&/^\d{6}$/.test(b))return Date.UTC(+m[1],m[2]-1,+m[3],+b.slice(0,2),+b.slice(2,4),+b.slice(4,6));
  const full=(a+' '+b).trim();
  if((m=full.match(/^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?/)))return Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0));   // 2026.12.31 09:00
  if((m=full.match(/^(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{4})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?/)))return Date.UTC(+m[3],m[2]-1,+m[1],+m[4],+m[5],+(m[6]||0));   // 31.12.2026 09:00 (Dukascopy)
  if((m=full.match(/^(\d{1,2})[ \-]([A-Za-z]{3})[a-z]*[ \-](\d{4})[ T]+(\d{1,2}):(\d{2})/))&&MON[m[2].toLowerCase()]!=null)return Date.UTC(+m[3],MON[m[2].toLowerCase()],+m[1],+m[4],+m[5]);
  return NaN}
 function guessPair(name){const s=String(name).toUpperCase().replace(/[^A-Z]/g,' ');const cur='EUR|GBP|USD|JPY|AUD|CAD|CHF|NZD';
  const m=s.replace(/\s+/g,'').match(new RegExp('('+cur+')('+cur+')'));if(m&&PAIRS.includes(m[1]+m[2]))return m[1]+m[2];
  const m2=String(name).toUpperCase().match(new RegExp('('+cur+')[^A-Z]?('+cur+')'));return m2&&PAIRS.includes(m2[1]+m2[2])?m2[1]+m2[2]:null}
 async function unzipText(file){const buf=new Uint8Array(await file.arrayBuffer()),dv=new DataView(buf.buffer);
  let e=-1;for(let i=buf.length-22;i>=Math.max(0,buf.length-65557);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error('That zip file couldn\'t be opened.');
  const n=dv.getUint16(e+10,true);
  for(const want of [/\.csv$/i,/\.txt$/i]){let p=dv.getUint32(e+16,true);
  for(let k=0;k<n;k++){if(dv.getUint32(p,true)!==0x02014b50)break;
   const meth=dv.getUint16(p+10,true),csz=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
   const name=new TextDecoder().decode(buf.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
   if(!want.test(name))continue;
   const start=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true),data=buf.subarray(start,start+csz);
   if(meth===0)return {name,text:new TextDecoder().decode(data)};
   if(meth!==8||typeof DecompressionStream==='undefined')throw new Error('This browser can\'t open zip files. Unzip it first (tap it in the Files app), then pick the .csv.');
   const text=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();return {name,text}}}
  throw new Error('No .csv file found inside that zip.')}
 async function parseFile(file,onProg){
  let text;if(/\.zip$/i.test(file.name)||file.type==='application/zip'){const z=await unzipText(file);text=z.text;file.__inner=z.name}else text=await file.text();const lines=text.split(/\r?\n/);text=null;
  let i0=0;while(i0<lines.length&&!lines[i0].trim())i0++;
  const first=lines[i0]||'';const delim=first.includes('\t')?'\t':first.split(';').length>3?';':',';
  let fmt='Unknown';
  if(/<DATE>/i.test(first))fmt='MetaTrader 5';else if(/gmt time|local time|utc/i.test(first))fmt='Dukascopy';else if(delim===';')fmt='HistData';else if(/^\d{4}\.\d{2}\.\d{2},\d{2}:\d{2},/.test(first))fmt='MetaTrader 4';
  const T=[],O=[],Hh=[],Lo=[],C=[];let bad=0;
  for(let i=i0;i<lines.length;i++){const ln=lines[i];if(!ln)continue;const f=ln.split(delim);if(f.length<5){bad++;continue}
   let t,k;   // k = index of the Open column
   if(/^\d{4}[.\-\/]\d{1,2}[.\-\/]\d{1,2}$/.test(f[0].trim())&&/^\d{1,2}:\d{2}/.test(f[1].trim())){t=parseTime(f[0],f[1]);k=2}
   else if(/^\d{8}$/.test(f[0].trim())&&/^\d{6}$/.test((f[1]||'').trim())){t=parseTime(f[0],f[1]);k=2}
   else{t=parseTime(f[0]);k=1}
   const o=+f[k],h=+f[k+1],l=+f[k+2],c=+f[k+3];
   if(!(t>0)||!(o>0)||!(h>0)||!(l>0)||!(c>0)){if(i!==i0)bad++;continue}
   if(h<l||h<Math.max(o,c)-1e-9||l>Math.min(o,c)+1e-9){bad++;continue}
   T.push(Math.round(t/1000));O.push(o);Hh.push(h);Lo.push(l);C.push(c);
   if(i%50000===0){onProg&&onProg(i/lines.length);await new Promise(r=>setTimeout(r))}}
  if(T.length<100)throw new Error('This file doesn\'t look like candle data. Use a .csv or .zip of 1-minute candles from HistData, MetaTrader 4 or MetaTrader 5.');
  // sort by time and drop duplicates
  const idx=T.map((_,i)=>i).sort((a,b)=>T[a]-T[b]);const keep=[];for(let j=0;j<idx.length;j++)if(!j||T[idx[j]]!==T[idx[j-1]])keep.push(idx[j]);
  const mk=(A,Ty)=>{const r=new Ty(keep.length);keep.forEach((x,j)=>r[j]=A[x]);return r};
  const t=mk(T,Uint32Array);let step=Infinity;for(let j=1;j<Math.min(t.length,500);j++){const d=t[j]-t[j-1];if(d>0&&d<step)step=d}
  return {fmt,bad,t,o:mk(O,Float32Array),h:mk(Hh,Float32Array),l:mk(Lo,Float32Array),c:mk(C,Float32Array),stepMin:Math.round(step/60)}}
 const TZ_DEFAULT={'Dukascopy':0,'MetaTrader 4':2,'MetaTrader 5':2,'HistData':-5,'Unknown':0};
 function shift(d,hours){if(!hours)return d;const s=hours*3600;for(let i=0;i<d.t.length;i++)d.t[i]-=s;return d}
 function merge(a,b){if(!a)return b;const n=a.t.length+b.t.length,out={t:new Uint32Array(n),o:new Float32Array(n),h:new Float32Array(n),l:new Float32Array(n),c:new Float32Array(n)};
  let i=0,j=0,k=0;while(i<a.t.length||j<b.t.length){let src,x;if(j>=b.t.length||(i<a.t.length&&a.t[i]<b.t[j]))src=a,x=i++;else if(i<a.t.length&&a.t[i]===b.t[j]){i++;continue}else src=b,x=j++;
   out.t[k]=src.t[x];out.o[k]=src.o[x];out.h[k]=src.h[x];out.l[k]=src.l[x];out.c[k]=src.c[x];k++}
  ['t','o','h','l','c'].forEach(f=>out[f]=out[f].slice(0,k));return out}

 /* ---------- panel + guide ---------- */
 const fmtM=s=>new Date(s*1000).toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
 const pl=p=>p.slice(0,3)+'/'+p.slice(3);
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 let $=null;
 function draw(){if(!$)return;const keys=Object.keys(L.pairs);
  $.querySelectorAll('[data-src]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.src===L.mode)));
  const mine=L.mode==='mine',oa=L.mode==='oanda';['#ydPairs','#ydMsg','.yd-act'].forEach(q=>{const el=$.querySelector(q);if(el)el.hidden=!mine});
  const ob=$.querySelector('[data-src=oanda]');if(ob)ob.hidden=!L.oanda;
  const bt=document.getElementById('v-backtest');if(bt)bt.classList.toggle('yd-mine',mine||oa);
  try{localStorage.setItem('sl-bt-src',L.mode)}catch(e){}
  const sp=selEl();if(sp){const have=Object.keys(L.pairs);
   sp.querySelectorAll('option').forEach(o=>{if(oa||!mine){o.disabled=false;return}if(o.value==='random')o.disabled=!have.some(k=>(MAJ7.includes(k)||freeUser())&&!locked(k));else if(o.value==='random-all')o.disabled=!have.some(k=>!locked(k));else o.disabled=!L.pairs[o.value]});
   if(mine&&have.length&&(sp.selectedOptions[0]||{}).disabled){sp.value=L.sel&&L.pairs[L.sel]?L.sel:have[0]}
   if(mine&&L.pairs[sp.value])L.sel=sp.value}
  const n=keys.length,lb=$.querySelector('#ydList');if(lb)lb.textContent=n?`Your data (${n})`:'Your data';
  const list=$.querySelector('#ydPairs');list.innerHTML=n?'':'<span class="yd-none">No data yet. Tap <b>How to get data</b> to download it free, then <b>Add data file</b>.</span>';
  const dd=document.getElementById('ydData');if(dd&&dd.open)paintData(dd)}
 const say=(m,err)=>{const e=$&&$.querySelector('#ydMsg');if(e){e.textContent=m||'';e.className='yd-msg'+(err?' err':'')}};
 function restart(){if(window.__btRandom)window.__btRandom()}

 const answers={};
 async function importFiles(list){const files=[...list].sort((a,b)=>a.name.localeCompare(b.name));for(const k in answers)delete answers[k];
  for(let i=0;i<files.length;i++){const ok=await importFile(files[i],files.length>1?` (${i+1} of ${files.length})`:'');if(ok===false)break}}
 async function importFile(file,of){of=of||'';
  say('Reading '+file.name+of+'…');
  try{const d=await parseFile(file,p=>say('Reading '+file.name+of+'… '+Math.round(p*100)+'%'));
   let pair=guessPair(file.__inner||file.name)||guessPair(file.name);
   const key=(pair||'?')+'|'+d.fmt;let ask=answers[key];
   if(!ask){ask=await confirmDlg(file.name,d,pair);if(!ask){say('');return false}answers[key]=ask}pair=ask.pair;
   if(locked(pair)){say(pl(pair)+' needs Pro. On the Free plan you can add EUR/USD, GBP/USD, USD/JPY, EUR/GBP, EUR/JPY and GBP/JPY.',true);if(window.slProGate)window.slProGate('btpair');return false}
   shift(d,ask.tz);const prev=L.pairs[pair];const m=merge(prev,d);
   const rec={pair,t:m.t,o:m.o,h:m.h,l:m.l,c:m.c,src:d.fmt,added:Date.now()};
   L.pairs[pair]=rec;
   try{await store.put(rec)}catch(e){say('Loaded, but this browser couldn\'t save it for next time (storage full?).',true)}
   L.sel=pair;L.mode='mine';draw();if(selEl())selEl().value=pair;
   say(`${pl(pair)} ready: ${m.t.length.toLocaleString('en-GB')} candles, ${fmtM(m.t[0])} – ${fmtM(m.t[m.t.length-1])}.`);restart();
  }catch(e){say((e.message||'That file couldn\'t be read.')+' ('+file.name+')',true)}}

 function confirmDlg(name,d,pair){return new Promise(ok=>{const g=document.createElement('dialog');g.className='setdlg yd-dlg';g.setAttribute('aria-label','Check your file');
  const tz=TZ_DEFAULT[d.fmt]??0;const tzs=[[-5,'New York (UTC−5)'],[0,'UTC / GMT'],[1,'UTC+1'],[2,'UTC+2 (most MetaTrader brokers)'],[3,'UTC+3']];
  g.innerHTML=`<form method="dialog" class="set-in"><div class="set-top"><h2>Check your file</h2><button type="button" class="set-x" data-x aria-label="Close">×</button></div>
   <p class="muted" style="margin:4px 0 12px">${esc(name)} · found <b>${esc(d.fmt)}</b> format · ${d.t.length.toLocaleString('en-GB')} candles · ${fmtM(d.t[0])} – ${fmtM(d.t[d.t.length-1])}${d.stepMin>1?` · <b>${d.stepMin}-minute</b> candles (1-minute works best)`:''}${d.bad?` · ${d.bad.toLocaleString('en-GB')} line${d.bad===1?'':'s'} skipped`:''}</p>
   <label class="yd-f">Pair<select name="pair">${PAIRS.map(p=>`<option value="${p}"${p===pair?' selected':''}>${pl(p)}</option>`).join('')}</select></label>
   <label class="yd-f">Times in the file are in<select name="tz">${tzs.map(([v,l])=>`<option value="${v}"${v===tz?' selected':''}>${l}</option>`).join('')}</select></label>
   ${(window.slProLocked&&window.slProLocked('btpair'))?'<p class="muted small" style="margin:6px 0 0">Free plan: EUR/USD, GBP/USD, USD/JPY, EUR/GBP, EUR/JPY and GBP/JPY. Other pairs need Pro.</p>':''}<p class="muted small" style="margin:6px 0 0">Dukascopy files use UTC. MetaTrader files use your broker's server time, which is usually UTC+2.</p>
   <div class="set-foot"><button type="button" class="btb" data-x>Cancel</button><button type="submit" class="set-done" value="ok">Use this file</button></div></form>`;
  document.body.append(g);g.showModal();const done=v=>{g.close();g.remove();ok(v)};
  g.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>done(null));g.addEventListener('cancel',()=>done(null));
  g.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);done({pair:f.get('pair'),tz:+f.get('tz')})}})}

 const GUIDE={
  ios:{t:'Phone / web',s:[
   ['Open HistData and tap your pair','Tap <a href="https://www.histdata.com/download-free-forex-data/?/ascii/1-minute-bar-quotes" target="_blank" rel="noopener">HistData</a>, then tap your pair (e.g. EUR/USD).','/guide/histdata-1-pair.png'],
   ['Tap a year','Scroll down past the months to the years and tap one (e.g. 2025).','/guide/histdata-2-years.png'],
   ['Tap the .zip link','This downloads the year. Go back and repeat for each year you want (e.g. 2022 to 2025).','/guide/histdata-3-zip.png'],
   ['Add them here','Tap <b>Add data file</b> and select all the zips at once.']],
   note:'No need to unzip. Add more years or months any time.'},
  mt5:{t:'MT5',s:[
   ['Open the Bars tab','In MetaTrader 5 on a computer, press <b>Ctrl + U</b> and open <b>Bars</b>.'],
   ['Export 1-minute bars','Pick your pair, <b>M1</b> and dates. Press <b>Request</b>, then <b>Export Bars</b>.'],
   ['Add it here','Tap <b>Add data file</b> and choose the file.']],note:'Needs a computer: the phone app can\'t export.'},
  mt4:{t:'MT4',s:[
   ['Open the History Center','In MetaTrader 4 on a computer, press <b>F2</b>.'],
   ['Export 1-minute bars','Pick your pair, then <b>1 Minute (M1)</b>, then <b>Export</b>.'],
   ['Add it here','Tap <b>Add data file</b> and choose the file.']],note:'Needs a computer: the phone app can\'t export.'}};
 const MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 function coverage(p){const cnt={};for(let i=0;i<p.t.length;i++){const d=new Date(p.t[i]*1000),k=d.getUTCFullYear()*12+d.getUTCMonth();cnt[k]=(cnt[k]||0)+1}
  const ym={};Object.keys(cnt).forEach(k=>{if(cnt[k]<1440)return;const y=Math.floor(k/12);(ym[y]=ym[y]||new Set()).add(k%12)});   // skip months with under a day of data
  return Object.keys(ym).sort().map(y=>{const m=[...ym[y]].sort((a,b)=>a-b);if(m.length===12)return {y,txt:'Full year'};
   const r=[];let st=m[0],pr=m[0];for(let i=1;i<=m.length;i++){if(m[i]===pr+1){pr=m[i];continue}r.push(st===pr?MN[st]:MN[st]+'–'+MN[pr]);st=pr=m[i]}return {y,txt:r.join(', ')}})}
 function paintData(g){const keys=Object.keys(L.pairs).sort();
  g.innerHTML=`<div class="set-in"><div class="set-top"><h2>Your data</h2><button type="button" class="set-x" data-x aria-label="Close">×</button></div>
   <p class="muted" style="margin:4px 0 12px">Real price data saved for this account on this device. Pick a pair to backtest it.</p>
   ${keys.length?keys.map(k=>{const p=L.pairs[k];return `<div class="yd-row-pair${k===L.sel?' on':''}"><div class="yd-rp-top"><b>${pl(k)}</b>${locked(k)?' <small>🔒 Pro</small>':''}<span class="yd-rp-n">${p.t.length.toLocaleString('en-GB')} candles</span></div>
     <div class="yd-cov">${coverage(p).map(c=>`<span><b>${c.y}</b> ${c.txt}</span>`).join('')}</div>
     <div class="yd-rp-act"><button type="button" class="yd-b go" data-use="${k}">${k===L.sel?'In use':'Use'}</button><button type="button" class="yd-b" data-del="${k}">Remove</button></div></div>`}).join('')
    :'<p class="yd-none">No data yet. Tap <b>How to get data</b> to download it free, then <b>Add data file</b>.</p>'}
   <div class="set-foot"><button type="button" class="yd-b" id="ydAdd2">+ Add data file</button><button type="button" class="set-done" data-x>Done</button></div></div>`}
 function dataDlg(){let g=document.getElementById('ydData');if(!g){g=document.createElement('dialog');g.id='ydData';g.className='setdlg yd-dlg';g.setAttribute('aria-label','Your data');document.body.append(g);
   g.addEventListener('click',async e=>{if(e.target===g||e.target.closest('[data-x]')){g.close();return}
    if(e.target.closest('#ydAdd2')){g.close();$.querySelector('#ydFile').click();return}
    const u=e.target.closest('[data-use]'),d=e.target.closest('[data-del]');
    if(u){L.sel=u.dataset.use;L.mode='mine';if(selEl())selEl().value=L.sel;draw();g.close();restart()}
    if(d){const k=d.dataset.del;if(!confirm('Remove '+pl(k)+' data from this device?'))return;delete L.pairs[k];try{await store.del(k)}catch(err){}
     if(L.sel===k){L.sel=Object.keys(L.pairs)[0]||null;if(!L.sel)L.mode='practice'}draw();restart()}})}
  paintData(g);g.showModal()}
 function guide(){let g=document.getElementById('ydGuide');if(!g){g=document.createElement('dialog');g.id='ydGuide';g.className='setdlg yd-dlg';g.setAttribute('aria-label','How to get data');document.body.append(g);
   g.addEventListener('click',e=>{if(e.target===g||e.target.closest('[data-x]'))g.close();const t=e.target.closest('[data-gt]');if(t)paint(t.dataset.gt)})}
  const paint=k=>{const G=GUIDE[k];g.innerHTML=`<div class="set-in"><div class="set-top"><h2>Get real chart data</h2><button type="button" class="set-x" data-x aria-label="Close">×</button></div>
   <p class="muted" style="margin:4px 0 12px">Download free 1-minute data, then add it here. It stays on this device.</p>
   <div class="yd-tabs" role="tablist">${Object.keys(GUIDE).map(x=>`<button type="button" role="tab" data-gt="${x}" aria-selected="${x===k}">${GUIDE[x].t}</button>`).join('')}</div>
   <ol class="yd-steps">${G.s.map(([h,b,im])=>`<li><b>${h}</b><span>${b}</span>${im?`<img src="${im}" alt="" loading="lazy" class="yd-shot">`:''}</li>`).join('')}</ol><p class="muted small">${G.note}</p>
   <div class="set-foot"><span></span><button type="button" class="set-done" data-x>Got it</button></div></div>`};
  paint('ios');g.showModal()}

 function mount(){const v=document.getElementById('v-backtest');const bar=v&&v.querySelector('.btbar');if(!bar){return setTimeout(mount,200)}
  $=document.createElement('div');$.className='yd card';$.innerHTML=`
   <div class="yd-row"><div class="yd-sw" role="group" aria-label="Chart data"><button type="button" data-src="practice" aria-pressed="true">Demo chart</button><button type="button" data-src="mine" aria-pressed="false">Real data</button><button type="button" data-src="oanda" aria-pressed="false" hidden>OANDA · you</button></div>
   <div class="yd-act"><button type="button" class="btb" id="ydList">Your data</button><button type="button" class="btb go" id="ydAdd">+ Add data file</button><button type="button" class="btb" id="ydHow">How to get data</button><input type="file" id="ydFile" accept=".csv,.txt,.zip,text/csv,text/plain,application/zip" multiple hidden></div></div>
   <div class="yd-pairs" id="ydPairs"></div><div class="yd-msg" id="ydMsg" role="status" aria-live="polite"></div>`;
  bar.parentNode.insertBefore($,bar);
  $.querySelector('#ydAdd').onclick=()=>$.querySelector('#ydFile').click();
  $.querySelector('#ydHow').onclick=guide;
  $.querySelector('#ydList').onclick=dataDlg;
  $.querySelector('#ydFile').onchange=e=>{const f=[...e.target.files];e.target.value='';if(f.length)importFiles(f)};
  $.addEventListener('click',async e=>{const s=e.target.closest('[data-src]'),p=e.target.closest('[data-pick]'),d=e.target.closest('[data-del]');
   if(s){L.mode=s.dataset.src;if(L.mode==='mine'&&!L.sel)L.sel=Object.keys(L.pairs)[0];draw();say('');restart()}
   if(p){L.sel=p.dataset.pick;L.mode='mine';if(selEl())selEl().value=L.sel;draw();restart()}
   if(d){const k=d.dataset.del;if(!confirm('Remove '+pl(k)+' data from this device?'))return;delete L.pairs[k];try{await store.del(k)}catch(e){}
    if(L.sel===k){L.sel=Object.keys(L.pairs)[0]||null;if(!L.sel)L.mode='practice'}draw();restart()}});
  const sp=selEl();if(sp)sp.addEventListener('change',()=>{if(L.mode!=='mine')return;if(L.pairs[sp.value])L.sel=sp.value;draw();setTimeout(restart,0)});
  ['dragover','drop'].forEach(ev=>v.addEventListener(ev,e=>{if(!e.dataTransfer||![...e.dataTransfer.types].includes('Files'))return;e.preventDefault();if(ev==='drop'&&e.dataTransfer.files.length)importFiles(e.dataTransfer.files)}));
  draw()}
 async function checkOanda(){try{const r=await window.fetch('/api/candles?access=1');const d=await r.json();L.oanda=!!d.oanda}catch(e){L.oanda=false}
  if(L.oanda&&saved==='oanda'&&L.mode==='practice'){L.mode='oanda';draw();restart()}else{if(!L.oanda&&L.mode==='oanda')L.mode='practice';draw()}}
 addEventListener('load',()=>setTimeout(checkOanda,300));
 store.all().then(rows=>{(rows||[]).forEach(r=>L.pairs[r.pair]=r);const k=Object.keys(L.pairs);if(k.length){L.sel=k[0];if(saved==='mine')L.mode='mine'}draw();if(L.mode==='mine'&&k.length)setTimeout(restart,400)}).catch(()=>{});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
 window.__slLocalTest={parseFile,guessPair,bucket};
})();
