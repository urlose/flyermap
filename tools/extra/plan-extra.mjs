// Extra streets for a running order (05.12.2026, Chemnitz Sonnenberg +3,5 h): the nearest streets around the start that no route of the
// order walks yet, planned by the app's own planner for N people up to the given team minutes. Output: out/extra.json (routes).
// node tools/extra/plan-extra.mjs   (needs network: own map squares, Zensus; the order's lines via a temporary key-protected RPC)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import Planner from '../../admin/planner.js';
import { createPlanService } from '../../worker/src/plancore.js';
import { outwardStreetOrder } from '../../worker/src/nearfirst.js';

const REQ = JSON.parse(readFileSync(new URL('./req.json', import.meta.url)));
const core = readFileSync(new URL('../../worker/src/core.js', import.meta.url), 'utf8');
const URL_ = core.match(/https:\/\/[a-z0-9]+\.supabase\.co/)[0], KEY = core.match(/eyJ[A-Za-z0-9._-]+/)[0];
const r = await fetch(URL_ + '/rest/v1/rpc/tmp_export_paths', { method:'POST', headers:{ apikey:KEY, Authorization:'Bearer ' + KEY, 'Content-Type':'application/json' }, body:JSON.stringify({ p_key:REQ.key }) });
const plans = await r.json(); if(!Array.isArray(plans)) throw new Error('no plans: ' + JSON.stringify(plans).slice(0, 200));
console.log('existing routes', plans.map(p => p.path.length));
const START = REQ.start;
Planner.setPace(REQ.quota);
const svc = createPlanService(null);
await svc.plan({ start:START, flyers:0, n:REQ.n, days:2, hours:8, quota:REQ.quota, travel:'zones', split:'even', exact:true, mainName:REQ.mainName,
  budget:{ on:true, strategy:'near-first', mode:'walk', hours:REQ.loadHours || 40, tolerance:0, maxFlyers:40000 } }, () => {}, () => false);
const G = svc._graph();
// streets already in a route: most of the street lies within 15 m of a route line
const cell = 0.0003, grid = new Map(), key = (a, b) => Math.floor(a / cell) + ':' + Math.floor(b / cell);
const seg = (a, b) => 111320 * Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180));
for(const p of plans) for(const q of Planner.densifyPath(p.path, 6)){ const k = key(q[0], q[1]); let l = grid.get(k); if(!l) grid.set(k, l = []); l.push(q); }
const near = q => { const cy = Math.floor(q[0] / cell), cx = Math.floor(q[1] / cell);
  for(let dy = -1; dy <= 1; dy++) for(let dx = -1; dx <= 1; dx++){ const l = grid.get((cy + dy) + ':' + (cx + dx)); if(l && l.some(p => seg(p, q) <= 15)) return true; } return false; };
const covered = new Set();
G.edges.forEach((e, i) => { const d = Planner.densifyPath(e.coords, 8); const n = d.filter(near).length; if(n >= d.length * 0.6) covered.add(i); });
// only streets worth walking (at least one mailbox per 40 m) – the leftovers near the start are mostly empty paths the first plan skipped
const worth = i => (G.edges[i].mb || 0) * 40 >= G.edges[i].len;
// each person goes on from where the own route ends (no walk back through the done area): one route per person, the team minutes split evenly
const taken = new Set(), out = [];
for(const p of plans){
  const end = [...p.path].reverse().find(q => q[2] !== 1) || START, from = [end[0], end[1]];
  const order = outwardStreetOrder(G, from).streets.map(q => q.i).filter(i => !covered.has(i) && !taken.has(i) && worth(i));
  const opt = { days:1, hoursPerDay:REQ.teamMinutes * 3, walkTree:Planner.walkingTreeCache(), compact:true };
  const plan1 = ids => Planner.planFlyers(G, from, Infinity, 1, { ...opt, selectedEdgeIds:ids }).routes;
  const cap = REQ.teamMinutes / plans.length;
  let lo = 1, hi = Math.min(order.length, 800), best = null;
  while(lo <= hi){ const k = (lo + hi) >> 1, rs = plan1(order.slice(0, k)); const m = rs.reduce((a, x) => a + x.minutes, 0); if(m <= cap){ best = { k, rs }; lo = k + 1; } else hi = k - 1; }
  if(!best) throw new Error('nothing fits for ' + p.idx);
  order.slice(0, best.k).forEach(i => taken.add(i));
  const x = best.rs[0];
  out.push({ plan_id:p.id, idx:p.idx, from, path:x.path, boxes:x.boxes, steps:x.steps, minutes:Math.round(x.minutes), mailboxes:Math.round(x.mailboxes), length_m:Math.round(x.length_m), street_m:Math.round(x.street_m || 0), streets:best.k });
  console.log('route', p.idx, 'streets', best.k, 'min', Math.round(x.minutes), 'mb', Math.round(x.mailboxes), 'm', Math.round(x.length_m), 'pts', x.path.length);
}
mkdirSync(new URL('./out/', import.meta.url), { recursive:true });
writeFileSync(new URL('./out/extra.json', import.meta.url), JSON.stringify({ req:{ ...REQ, key:undefined }, at:new Date().toISOString(), routes:out }));
