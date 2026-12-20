// E2E of the one-screen registration via the firm link (…/app/?neu=CODE), 20.12.2026 – fake Supabase and fake Photon.
// Checks: name + phone + city on one screen, a typed-but-not-tapped city is taken, cities and job offers are sent with the new token,
// and in the profile a picked city hides the red note at once and is saved without "Speichern". Phone (390) and PC (1280).
// Run: (cd worker && npm ci && node build.mjs) && node test/ui/e2e-join.cjs [outDir]     (CHROME=/path/to/chrome optional)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../../worker/www'), OUT = process.argv[2] || path.join(__dirname, 'out-e2e-join');
fs.mkdirSync(OUT, { recursive:true });
const types = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.png':'image/png', '.woff2':'font/woff2', '.json':'application/json', '.svg':'image/svg+xml', '.mp4':'video/mp4' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if(p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
  fs.readFile(f, (e, b) => { if(e){ s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type':types[path.extname(f)] || 'application/octet-stream' }); s.end(b); }); });
let fail = 0; const ok = (n, c, i) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (i != null ? '  ' + i : '')); if(!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TOKEN = '11111111-2222-3333-4444-555555555555';
const photon = q => ({ features:[{ geometry:{ coordinates:[6.96, 50.94] }, properties:{ name:/^d/i.test(q) ? 'Düsseldorf' : 'Köln', countrycode:'DE', osm_key:'place', osm_value:'city', state:'NRW' } }] });

async function run(b, vw, tag){
  const rpcs = []; let me = { id:'w1', name:'Test Person', phone:'+491701234567', cities:[], company:{ name:'Fityes' }, tasks:[], open:[], inbox:[], contract_ok:true, intro:true };
  const ctx = await b.newContext({ viewport:vw, locale:'de-DE' });
  await ctx.addInitScript(() => { try{ localStorage.setItem('introSeen', '1'); }catch{} });
  await ctx.route(/.*/, async route => {
    const rq = route.request(), u = new URL(rq.url());
    if(u.hostname === 'localhost') return route.continue();
    if(u.hostname === 'photon.komoot.io') return route.fulfill({ json:photon(u.searchParams.get('q') || '') });
    if(/supabase\.co$/.test(u.hostname)){
      const m = u.pathname.match(/^\/rest\/v1\/rpc\/([a-z_0-9]+)/);
      if(m){ const fn = m[1], a = rq.postDataJSON() || {}; rpcs.push({ fn, a });
        if(fn === 'firm_by_link') return route.fulfill({ json:'Fityes' });
        if(fn === 'join_by_link2') return route.fulfill({ json:TOKEN });
        if(fn === 'update_worker_profile'){ me.cities = a.p_cities; return route.fulfill({ json:null }); }
        if(/^worker_me/.test(fn)) return route.fulfill({ json:me });
        return route.fulfill({ json:null }); }
      return route.fulfill({ json:[] });
    }
    return route.fulfill({ status:204, body:'' });
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4524/?neu=ABCD2345'); await p.waitForSelector('#jName', { timeout:15000 });
  ok(tag + ': one screen has name, phone, city, offers', await p.isVisible('#jPhone') && await p.isVisible('#cityQ') && await p.isVisible('#jOffers'));
  await p.screenshot({ path:path.join(OUT, tag + '-join.png'), fullPage:true });
  await p.click('#jGo'); ok(tag + ': empty name → message', /Namen/.test(await p.textContent('#jErr')));
  await p.fill('#jName', 'Anna Muster'); ok(tag + ': typing clears the message', (await p.textContent('#jErr')) === '');
  await p.fill('#jPhone', '0170 1234567');
  await p.fill('#cityQ', 'Köln');   // typed, not tapped in the list
  await p.check('#jOffers');
  await p.click('#jGo'); await sleep(2500);
  const up = rpcs.find(r => r.fn === 'update_worker_profile'), off = rpcs.find(r => r.fn === 'set_offers');
  ok(tag + ': join_by_link2 called', rpcs.some(r => r.fn === 'join_by_link2' && r.a.p_name === 'Anna Muster'));
  ok(tag + ': typed city saved with the new token', up && up.a.p_token === TOKEN && up.a.p_cities[0] && up.a.p_cities[0].name === 'Köln', JSON.stringify(up && up.a.p_cities));
  ok(tag + ': job offers on', off && off.a.p_on === true);
  ok(tag + ': goes on into the app (no profile detour)', !(await p.$('#pCityWarn')));
  await p.screenshot({ path:path.join(OUT, tag + '-after.png') });

  // profile of an older account without a city: the red note goes as soon as a city is picked, saved without the button
  me = { ...me, cities:[] }; rpcs.length = 0;
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto('http://localhost:4524/'); await p2.waitForSelector('#pCityWarn', { timeout:15000 });
  ok(tag + ': profile shows the red note without a city', await p2.isVisible('#pCityWarn'));
  await p2.fill('#cityQ', 'Düss'); await p2.waitForSelector('#cityQR .res[data-i]'); await p2.click('#cityQR .res[data-i]'); await sleep(800);
  ok(tag + ': note hidden right after picking', !(await p2.isVisible('#pCityWarn')));
  ok(tag + ': city saved without pressing Speichern', rpcs.some(r => r.fn === 'update_worker_profile' && r.a.p_cities.length === 1 && r.a.p_cities[0].name === 'Düsseldorf'));
  await p2.screenshot({ path:path.join(OUT, tag + '-profile.png') });
  ok(tag + ': no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}

(async () => {
  await new Promise(r => srv.listen(4524, r));
  const b = await chromium.launch(process.env.CHROME ? { executablePath:process.env.CHROME, args:['--no-sandbox'] } : {});
  try{ await run(b, { width:390, height:844 }, 'phone'); await run(b, { width:1280, height:800 }, 'pc'); }
  catch(e){ console.log('FAIL exception ' + e.message); fail++; }
  await b.close(); srv.close();
  console.log(fail ? `\n${fail} FAILED` : '\nall ok'); process.exit(fail ? 1 : 0);
})();
