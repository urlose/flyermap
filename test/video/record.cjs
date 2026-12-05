// Onboarding video for distributors (05.12.2026): the real worker app (worker/www) with a FAKE backend (no real data), filmed step by
// step. Each step: a JPEG screenshot + the box of the element to tap (for the finger/ring added later) + the caption key.
// node test/video/record.cjs <outDir> [lang]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../../worker/www'), OUT = process.argv[2] || 'out', LANG = process.argv[3] || 'ru';
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'routes.json'), 'utf8'));
const types = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.png':'image/png', '.woff2':'font/woff2', '.json':'application/json', '.svg':'image/svg+xml', '.mp4':'video/mp4' };
const START = [52.206232, 8.699767];
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const plan0 = R[0];
const PLAN = { id:'p1', idx:0, days:plan0.days && plan0.days.length ? plan0.days : [{ i0:0, i1:plan0.path.length - 1 }], path:plan0.path, color:'#2563EB', place:'Löhne', status:'open',
  minutes:plan0.minutes, skipped:[], length_m:plan0.length_m, street_m:plan0.street_m, mailboxes:plan0.mailboxes, work_dates:[], boxes:plan0.boxes || [], steps:plan0.steps || [] };
const TASK = { id:'t1', title:'FITYES Löhne', bike:false, plan:PLAN, notes:null, plans:null, others:null, flyers:plan0.mailboxes, travel:'zones', deadline:day(4), district:null, no_quota:false,
  city_name:'Löhne', quota_m30:3000, start_lat:START[0], start_lng:START[1], work_date:null, work_days:1, work_hours:8, walk_minutes:15, zone_polygon:[] };
const S = { registered:false, claimed:false, contract:null, privacy:null };
const me = () => ({ id:'w1', name:'Max Muster', phone:'+491701234567', cities:[{ name:'Löhne', lat:52.199, lng:8.714 }], company:{ id:'c1', name:'Fityes' }, offers_ok:true,
  open:S.claimed ? [] : [TASK], inbox:[], today:{ m:0, n:0, s:0 }, active_route:null, active_route_id:null, start_anywhere:false,
  tasks:S.claimed ? [{ ...TASK, plan:{ ...PLAN, status:'accepted', work_dates:[day(1)] } }] : [], privacy_ack_at:S.privacy, privacy_version:S.privacy ? 'x' : null });
const RPC = {
  wa_enabled:() => true,
  wa_start:() => ({ enabled:true, number:'4915112345678', code:'K7Q4', nonce:'n1' }),
  wa_check:() => ({ state:'new' }),
  company_by_code:() => ({ name:'Fityes' }),
  wa_register:() => { S.registered = true; return 'tok-1'; },
  worker_me2:() => me(), worker_me:() => me(),
  worker_contract:() => ({ text:null, acked:S.contract, version:'RV-1', acked_at:S.contract ? new Date().toISOString() : null, required:true, penalty_eur:30, cancel_hours:48 }),
  company_contract:() => null,
  ack_contract:() => { S.contract = 'RV-1'; return true; },
  ack_privacy:() => { S.privacy = new Date().toISOString(); return true; },
  claim_plan:() => { S.claimed = true; return true; }, respond_plan:() => true,
  plan_progress:() => [], route_elsewhere:() => ({ busy:false }), start_route:() => 'r1', push_points2:() => ({ state:'ok' }),
  pause_route:() => true, resume_route:() => true, end_route:() => true, colleague_plans:() => [], task_coverage:() => null,
  my_help:() => [], help_request2:() => ({ ok:true }), help_request:() => ({ ok:true }), set_nav_target:() => true, mark_notifications_read:() => true,
};
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if(p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
  fs.readFile(f, (e, b) => { if(e){ s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type':types[path.extname(f)] || 'application/octet-stream' }); s.end(b); }); });

(async () => {
  fs.mkdirSync(OUT, { recursive:true });
  await new Promise(r => srv.listen(4518, r));
  const b = await chromium.launch(process.env.CHROME ? { executablePath:process.env.CHROME } : {});
  const W = 390, H = 600;
  const ctx = await b.newContext({ viewport:{ width:W, height:H }, deviceScaleFactor:1000 / W, hasTouch:true, isMobile:true, locale:LANG === 'ru' ? 'ru-RU' : 'de-DE',
    geolocation:{ latitude:START[0], longitude:START[1], accuracy:8 }, permissions:['geolocation'], timezoneId:'Europe/Berlin' });
  const pg = await ctx.newPage(); const logs = [];
  pg.on('pageerror', e => logs.push('ERR ' + e.message));
  await pg.route(/supabase\.co/, async route => {
    const u = new URL(route.request().url()), m = u.pathname.match(/^\/rest\/v1\/(rpc\/)?([a-z_0-9]+)/);
    if(m && m[1]){ const f = RPC[m[2]]; if(!f) logs.push('rpc? ' + m[2]); return route.fulfill({ json:f ? f(JSON.parse(route.request().postData() || '{}')) : null }); }
    return route.fulfill({ json:m ? [] : null });
  });
  await pg.route(/photon\.komoot/, r => r.fulfill({ json:{ features:[{ type:'Feature', geometry:{ type:'Point', coordinates:[8.714, 52.199] }, properties:{ name:'Löhne', osm_key:'place', osm_value:'town', state:'Nordrhein-Westfalen', countrycode:'DE' } }] } }));
  await pg.addInitScript(lg => { localStorage.setItem('CapacitorStorage.lang', JSON.stringify(lg)); localStorage.setItem('CapacitorStorage.introSeen', '1'); }, LANG);
  const meta = []; let n = 0;
  const wait = ms => pg.waitForTimeout(ms);
  // one picture: what is on screen + the element to tap (css px → image px)
  async function shot(key, sel, opt = {}){
    await wait(opt.wait || 900);
    let box = null;
    if(sel){ const el = await pg.$(sel); if(el){ if(opt.scroll !== false) await el.scrollIntoViewIfNeeded().catch(() => {}); await wait(300); const bb = await el.boundingBox(); if(bb) box = { x:bb.x, y:bb.y, w:bb.width, h:bb.height }; } else logs.push('no ' + sel); }
    const f = String(++n).padStart(2, '0') + '-' + key + '.jpg';
    await pg.screenshot({ path:path.join(OUT, f), type:'jpeg', quality:92 });
    meta.push({ f, key, box, css:{ w:W, h:H } });
    if(sel && opt.tap !== false){ try{ await pg.click(sel, { timeout:4000 }); }catch(e){ logs.push('click ' + sel + ' ' + e.message.split('\n')[0]); } }
  }
  await pg.goto('http://localhost:4518/', { waitUntil:'load' }); await wait(2500);
  // 1 registration
  await shot('welcome', '#lWa');
  await shot('wacode', '.wa-code', { tap:false, wait:1200 });
  await wait(3500);   // wa_check answers "new" → the form
  await pg.fill('#rCode', 'FITY2345'); await pg.fill('#rName', 'Max Muster');
  await pg.fill('#cityQ', 'Löhne'); await wait(1500);
  const sug = await pg.$('.sf-list button, .sug button, .search-results button, [data-i]'); if(sug) await sug.click().catch(() => {}); else logs.push('no city suggestion');
  await shot('code', '#rCode', { tap:false });
  await shot('form', '#rGo');
  await shot('offers', '.modal [data-y]');
  await wait(1500);
  // 2 contract (before the first order)
  const ok = await pg.$('#ctOk'); if(ok){ await shot('contract', '#ctOk'); await shot('contractok', '#ctYes'); } else logs.push('no contract');
  await wait(1500);
  // 3 orders
  await shot('orders', '.open-card');
  await wait(1500);
  await shot('detail', '#tdMap', { tap:false });
  await shot('dates', '.dates input', { tap:false });
  await shot('claim', '#claim');
  await wait(2000);
  await shot('mine', '#go');
  await wait(1200);
  if(await pg.$('.modal [data-ok]')) await shot('location', '.modal [data-ok]');
  await wait(4000);
  // 4 walking: a few positions along the route
  const P = PLAN.path; for(let i = 1; i < Math.min(P.length, 160); i += 2){ await ctx.setGeolocation({ latitude:P[i][0], longitude:P[i][1], accuracy:6 }); await wait(400); }
  await pg.click('#fcSize').catch(() => {}); await wait(1500);
  await shot('walk', '.nav', { tap:false, wait:2500 });
  await pg.click('#fcSize').catch(() => {}); await wait(1200);
  await shot('pause', '#pause', { tap:false });
  await shot('stop', '#stop', { tap:false });
  await shot('problem', '#navHelp');
  await wait(1500);
  await shot('help', '.reasons', { tap:false });
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ lang:LANG, scale:1000 / W, shots:meta }, null, 1));
  fs.writeFileSync(path.join(OUT, 'log.txt'), logs.join('\n'));
  console.log(meta.map(x => x.f + (x.box ? '' : ' (no box)')).join('\n')); console.log(logs.join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
