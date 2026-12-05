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
// what the order's own planner would add with 3,5 h more: the near-first plan for (old team hours + extra), minus the streets already in a route
const H0 = REQ.oldTeamMinutes / 60, H1 = H0 + REQ.teamMinutes / 60;
const big = (await svc.plan({ start:START, flyers:0, n:REQ.n, days:2, hours:8, quota:REQ.quota, travel:'zones', split:'even', exact:true, mainName:REQ.mainName,
  budget:{ on:true, strategy:'near-first', mode:'walk', hours:H1, tolerance:0, maxFlyers:40000 } }, () => {}, () => false)).plan;
const G2 = svc._graph();
const extra = [...new Set(big.routes.flatMap(x => x.part))].filter(i => { const e = G2.edges[i], d = Planner.densifyPath(e.coords, 8); return d.filter(near).length < d.length * 0.6; });
console.log('big plan', big.routes.map(x => Math.round(x.minutes)), 'extra streets', extra.length);
const opt = { days:1, hoursPerDay:REQ.teamMinutes * 3, walkTree:Planner.walkingTreeCache(), compact:true };
// nearest first (walking from the start), as many as fit into the extra team minutes
const ord = outwardStreetOrder(G2, START).streets.map(q => q.i), ex = new Set(extra), list = ord.filter(i => ex.has(i)).concat(extra.filter(i => !ord.includes(i)));
const plan2 = ids => Planner.planFlyers(G2, START, Infinity, REQ.n, { ...opt, selectedEdgeIds:ids }).routes;
let lo = 1, hi = list.length, rs = null;
while(lo <= hi){ const k = (lo + hi) >> 1, x = plan2(list.slice(0, k)); if(x.reduce((a, y) => a + y.minutes, 0) <= REQ.teamMinutes){ rs = x; lo = k + 1; } else hi = k - 1; }
console.log('fits', lo - 1, 'of', list.length);
const out = rs.map((x, k) => ({ path:x.path, boxes:x.boxes, steps:x.steps, minutes:Math.round(x.minutes), mailboxes:Math.round(x.mailboxes), length_m:Math.round(x.length_m), street_m:Math.round(x.street_m || 0) }));
out.forEach((x, k) => console.log('route', k, 'min', x.minutes, 'mb', x.mailboxes, 'm', x.length_m, 'pts', x.path.length, 'end', JSON.stringify(x.path[x.path.length - 1])));
console.log('plan ends', plans.map(p => JSON.stringify([...p.path].reverse().find(q => q[2] !== 1))));
mkdirSync(new URL('./out/', import.meta.url), { recursive:true });
writeFileSync(new URL('./out/extra.json', import.meta.url), JSON.stringify({ req:{ ...REQ, key:undefined }, at:new Date().toISOString(), routes:out }));
