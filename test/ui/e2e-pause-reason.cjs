// E2E of the worker app: a running pause asks for a reason (voluntary); the tap is sent after the pause. Fake Supabase, 02.01.2027.
// Run: (cd worker && npm ci && node build.mjs) && node test/ui/e2e-pause-reason.cjs [outDir]     (CHROME=/path/to/chrome optional)
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../../worker/www'), OUT = process.argv[2] || path.join(__dirname, 'out-e2e-pause'); fs.mkdirSync(OUT, { recursive:true });
const types = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.woff2':'font/woff2', '.json':'application/json', '.svg':'image/svg+xml' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if(p.endsWith('/')) p += 'index.html';
  fs.readFile(path.join(ROOT, p), (e, b) => { if(e){ s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type':types[path.extname(p)] || 'application/octet-stream' }); s.end(b); }); });
let fail = 0; const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if(!c) fail++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => srv.listen(4525, r)); const b = await chromium.launch(process.env.CHROME ? { executablePath:process.env.CHROME } : {});
  for(const auto of [false, true]){
    const rpcs = [], me = { id:'w1', name:'Test Person', phone:'+491701234567', cities:[{ name:'Köln', lat:50.94, lng:6.96 }], company:{ name:'X' }, tasks:[], open:[], inbox:[], contract_ok:true, intro:true };
    const ctx = await b.newContext({ viewport:{ width:390, height:844 }, locale:'de-DE', permissions:['geolocation'], geolocation:{ latitude:50.94, longitude:6.96 } });
    await ctx.addInitScript(([auto]) => { if(sessionStorage.getItem('x')) return; sessionStorage.setItem('x', 1); const set = (k, v) => localStorage.setItem('CapacitorStorage.' + k, JSON.stringify(v)), n = Date.now();
      set('role', 'worker'); set('token', '11111111-2222-3333-4444-555555555555'); localStorage.setItem('introSeen', '1');
      set('route', { id:'r1', taskId:null, planId:null, task:null, startedAt:n - 36e5, endedAt:null, distance:900, paused:true, pausedAt:n - 3e5, autoPaused:auto, stillPos:[50.94, 6.96], stillAt:n - 3e5, breakMs:0, ops:[] }); }, [auto]);
    await ctx.route(/.*/, async route => { const u = new URL(route.request().url()); if(u.hostname === 'localhost') return route.continue();
      const m = /supabase\.co$/.test(u.hostname) && u.pathname.match(/\/rpc\/([a-z_0-9]+)/); if(m){ rpcs.push({ fn:m[1], a:route.request().postDataJSON() || {} }); return route.fulfill({ json:/^worker_me/.test(m[1]) ? me : null }); }
      return route.fulfill({ status:204, body:'' }); });
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); const tag = auto ? 'auto' : 'button';
    await p.goto('http://localhost:4525/'); await p.waitForSelector('[data-why]', { timeout:15000 });
    ok(tag + ': "I was working" only for an automatic pause', !!(await p.$('[data-why="work"]')) === auto);
    const k = auto ? 'work' : 'food'; await p.click(`[data-why="${k}"]`); await sleep(900);
    const r = rpcs.filter(x => x.fn === 'pause_reason'); ok(tag + ': reason sent once', r.length === 1 && r[0].a.p_reason === k && r[0].a.p_route_id === 'r1');
    ok(tag + ': marked, pause goes on', await p.getAttribute(`[data-why="${k}"]`, 'aria-pressed') === 'true' && await p.isVisible('#resume'));
    ok(tag + ': no page errors', !errs.length); if(errs.length) console.log(errs);
    await p.screenshot({ path:path.join(OUT, tag + '.png') }); await ctx.close();
  }
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
