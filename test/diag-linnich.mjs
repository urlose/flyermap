// Linnich Winteraktion (11.12.2026): why are Gevenich, Floßdorf, Rurich (nearly) left out of the drive-time plan?
// Real map data (Supabase tiles, census) – runs on GitHub Actions (diag-linnich workflow), writes diag-out/linnich.txt.
import { mkdirSync, writeFileSync } from 'node:fs';
const { createPlanService } = await import('../worker/src/plancore.js');
const start = [50.979014, 6.268058], out = [];
const log = (...a) => { const l = a.join(' '); out.push(l); console.log(l); };
const seg = (a, b) => 111320 * Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180));
for(const mode of ['auto', 'drive']){
  let L = null;
  const { plan } = await createPlanService(null).plan({ start, flyers:6531, n:2, days:2, hours:8, quota:2500, travel:'zones', split:'even', exact:true, must:[], zone:null, side:[], mainName:'Linnich',
    budget:{ strategy:'near-first', mode, tolerance:0, hours:32, driveMin:15, maxFlyers:null, _diag:x => { L = x; } } }, () => {}, () => false);
  log('\n===== mode', mode, '·', plan.mailboxes, 'flyers ·', Math.round((plan.budget?.actual_minutes || 0) / 6) / 10, 'h');
  log('villages (plan):', (plan.budget?.drive?.villages || []).map(v => v.name + ' ' + v.min + "'").join(', '));
  if(L){
    const byA = new Map(); for(const it of L.items){ const x = byA.get(it.ai) || { n:0, mb:0, minMin:99, maxMin:0 }; x.n++; x.mb += it.mb; x.minMin = Math.min(x.minMin, it.min); x.maxMin = Math.max(x.maxMin, it.min); byA.set(it.ai, x); }
    log('areas (all loaded, in planning order):');
    const order = [...new Set(L.items.map(it => it.ai))];
    L.areas.forEach((a, ai) => { if(!order.includes(ai)) order.push(ai); });
    for(const ai of order){ const a = L.areas[ai], x = byA.get(ai) || { n:0, mb:0, minMin:'-', maxMin:'-' };
      const gb = a.g.edges.reduce((s, e) => s + (e.boxes || []).length, 0), gm = a.g.edges.reduce((s, e) => s + (+e.mb || 0), 0);
      log(`  #${ai} ${a.name || '(main)'} ${a.isMain ? '[MAIN]' : ''}${a.manual ? '[hand]' : ''} at ${(seg(start, a.st) / 1000).toFixed(1)} km · census hh ${a.cand?.households ?? '?'} · cand min ${a.cand?.min ?? '?'} · graph boxes ${gb} (mb ${Math.round(gm)}) · edges ${a.g.edges.length} · items ${x.n} (mb ${Math.round(x.mb)}) min ${x.minMin}..${x.maxMin}`); }
    log('skipped as outliers (mb):', L.skippedMb, '· failed loads:', JSON.stringify(L.failed || []));
  } else log('(no layout – walk plan won?)', plan.budget?.travel ? JSON.stringify(plan.budget.travel).slice(0, 200) : '');
  for(const r of plan.routes){ const w = {}; for(const p of r.parts || []){ let m = 0; for(let i = p.i0 + 1; i <= p.i1; i++) if(r.path[i][2] !== 1) m += seg(r.path[i - 1], r.path[i]); w[p.place] = (w[p.place] || 0) + m; }
    log('route', r.w + 1, Object.entries(w).map(([k, v]) => k + ' ' + Math.round(v) + ' m').join(' | ')); }
}
mkdirSync('diag-out', { recursive:true }); writeFileSync('diag-out/linnich.txt', out.join('\n') + '\n');
