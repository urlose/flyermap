// Linnich Winteraktion (11.12.2026): why are Gevenich, Floßdorf, Rurich (nearly) left out of the drive-time plan?
// Real map data (Supabase tiles, census) – runs on GitHub Actions (diag-linnich workflow), writes diag-out/linnich.txt.
import { mkdirSync, writeFileSync } from 'node:fs';
const { createPlanService } = await import('../worker/src/plancore.js');
const start = [50.979014, 6.268058], out = [];
const log = (...a) => { const l = a.join(' '); out.push(l); console.log(l); };
const seg = (a, b) => 111320 * Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180));
for(const mode of ['drive']){
  let L = null;
  const { plan } = await createPlanService(null).plan({ start, flyers:6531, n:2, days:2, hours:8, quota:2500, travel:'zones', split:'even', exact:true, must:[], zone:null, side:[], mainName:'Linnich',
    budget:{ strategy:'near-first', mode, tolerance:0, hours:32, driveMin:15, maxFlyers:null, _diag:(x, g, lm) => { L = x; L.G = g; L.loadM = lm; } } }, () => {}, () => false);
  log('\n===== mode', mode, '·', plan.mailboxes, 'flyers ·', Math.round((plan.budget?.actual_minutes || 0) / 6) / 10, 'h');
  log('villages (plan):', (plan.budget?.drive?.villages || []).map(v => v.name + ' ' + v.min + "'" + (v.noWalk ? ' [kein Fußweg]' : '')).join(', '));
  if(L){
    const byA = new Map(); for(const it of L.items){ const x = byA.get(it.ai) || { n:0, mb:0, minMin:99, maxMin:0 }; x.n++; x.mb += it.mb; x.minMin = Math.min(x.minMin, it.min); x.maxMin = Math.max(x.maxMin, it.min); byA.set(it.ai, x); }
    log('areas (all loaded, in planning order):');
    const order = [...new Set(L.items.map(it => it.ai))];
    L.areas.forEach((a, ai) => { if(!order.includes(ai)) order.push(ai); });
    for(const ai of order){ const a = L.areas[ai], x = byA.get(ai) || { n:0, mb:0, minMin:'-', maxMin:'-' };
      const gb = a.g.edges.reduce((s, e) => s + (e.boxes || []).length, 0), gm = a.g.edges.reduce((s, e) => s + (+e.mb || 0), 0);
      log(`  #${ai} ${a.name || '(main)'} ${a.isMain ? '[MAIN]' : ''}${a.manual ? '[hand]' : ''} at ${(seg(start, a.st) / 1000).toFixed(1)} km · census hh ${a.cand?.households ?? '?'} · cand min ${a.cand?.min ?? '?'} · graph boxes ${gb} (mb ${Math.round(gm)}) · edges ${a.g.edges.length} · items ${x.n} (mb ${Math.round(x.mb)}) min ${x.minMin}..${x.maxMin}`); }
    const G = L.G; log('main walking map: radius', L.loadM, 'm · edges', G.edges.length, '· pts', G.pts.length);
    const probe = { 'Floßdorf':[50.9576, 6.2871], 'Glimbach/Gevenich':[50.9880, 6.3089], 'Gevenich':[50.9815, 6.3133], 'Glimbach':[50.9950, 6.2985], 'Rurich':[51.0138, 6.2698], 'Kofferen':[51.0010, 6.3193], 'Rurdorf (ok)':[50.9645, 6.2752] };
    for(const [nm, c] of Object.entries(probe)){
      const near = G.edges.filter(e => { const p = e.coords?.[Math.floor((e.coords.length || 1) / 2)] || G.pts[e.a]; return p && seg(c, p) < 500; });
      const owner = L.areas.map((a, ai) => [ai, a.g.edges.filter(e => (e.boxes || []).some(b => seg(c, b) < 500)).reduce((s, e) => s + (e.boxes || []).filter(b => seg(c, b) < 500).length, 0)]).filter(x => x[1] > 0);
      log(`  probe ${nm} (${(seg(start, c) / 1000).toFixed(1)} km): G edges within 500 m ${near.length}, with mb ${near.filter(e => e.mb > 0).length}, mb ${Math.round(near.reduce((s, e) => s + (+e.mb || 0), 0))}, boxes ${near.reduce((s, e) => s + (e.boxes || []).length, 0)} · boxes in areas: ${owner.map(x => '#' + x[0] + ':' + x[1]).join(' ') || 'none'}`);
    }
    log('skipped as outliers (mb):', L.skippedMb, '· failed loads:', JSON.stringify(L.failed || []));
  } else log('(no layout – walk plan won?)', plan.budget?.travel ? JSON.stringify(plan.budget.travel).slice(0, 200) : '');
  for(const r of plan.routes){ const w = {}; for(const p of r.parts || []){ let m = 0; for(let i = p.i0 + 1; i <= p.i1; i++) if(r.path[i][2] !== 1) m += seg(r.path[i - 1], r.path[i]); w[p.place] = (w[p.place] || 0) + m; }
    log('route', r.w + 1, Object.entries(w).map(([k, v]) => k + ' ' + Math.round(v) + ' m').join(' | ')); }
}
mkdirSync('diag-out', { recursive:true }); writeFileSync('diag-out/linnich.txt', out.join('\n') + '\n');
