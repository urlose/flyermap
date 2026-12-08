// Open routes (08.12.2026): a route starts at the start point but ends where its last street is – the GPS tracks of the
// finished orders showed that the distributors do not walk back to the start (bus / train). Real map data, no network.
// Run: node test/open-routes.mjs
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
const require = createRequire(import.meta.url);
const P = require(process.env.PLANNER || '../admin/planner.js');
let fail = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if(!ok) fail++; };
const load = f => { let S = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/' + f, import.meta.url)))); if(S.graph) S = { ...S.graph, start:S.start }; return S; };
const graphOf = S => () => { const adj = S.pts.map(() => []), edges = S.edges.map(e => ({ ...e, boxes:e.boxes || [] })); edges.forEach((e, i) => { adj[e.a].push({ e:i, to:e.b }); if(e.a !== e.b) adj[e.b].push({ e:i, to:e.a }); }); return { pts:S.pts, edges, adj }; };
const km = p => p.routes.reduce((a, r) => a + r.length_m, 0) / 1000;
for(const [f, flyers, n, days] of [['weidenberg-8000.json.gz', 8000, 2, 2], ['weidenberg-8000.json.gz', 8000, 1, 3], ['leipheim-2026-11-16.json.gz', 3200, 2, 1]]){
  const S = load(f), graph = graphOf(S);
  const closed = P.planFlyers(graph(), S.start, flyers, n, { days, hoursPerDay:8, closed:true });
  const open = P.planFlyers(graph(), S.start, flyers, n, { days, hoursPerDay:8 });
  const tag = `${f.split('-')[0]} ${n} worker(s) ${days} day(s)`;
  check(open.mailboxes === closed.mailboxes, `${tag}: same mailboxes (${open.mailboxes})`);
  check(open.routes.every(r => r.covered !== false), `${tag}: every open route walks all of its streets`);
  check(km(open) < km(closed) - 0.3, `${tag}: walking ${km(open).toFixed(1)} km open < ${km(closed).toFixed(1)} km with the way back`);
  const s0 = open.routes.map(r => r.path[0]);
  check(s0.every(p => P.dist(p, S.start) < 400), `${tag}: every route still begins at the start`);
  check(open.routes.every(r => r.days.every((d, k) => k === 0 || d.i0 === r.days[k - 1].i1 || r.path[d.i0][2] === 1 || d.i0 === r.days[k - 1].i1 + 1)), `${tag}: days follow each other (walk on or a jump)`);
}
// a single street piece: the end is the far end, not back at the start
{
  const S = load('weidenberg-8000.json.gz'), g = graphOf(S)(), sel = P.selectForFlyers(g, S.start, 300);
  const c = P.planPart(g, sel.ids, S.start), o = P.planPart(g, sel.ids, S.start, null, undefined, true);
  check(o.length_m <= c.length_m, `small area: open ${o.length_m} m ≤ loop ${c.length_m} m`);
  check(o.covered, 'small area: open route covers every street');
}
process.exit(fail ? 1 : 0);
