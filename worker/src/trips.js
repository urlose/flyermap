// 30.12.2026 (Asad, Nittenau): trips to places that have nothing left to deliver. The admin removed the checkpoints of Auhof, Waltenried …
// one by one – the streets were gone, the car rides to them stayed on the map. A trip is only shown when there is work on both sides
// of it; over a place without any, one trip leads from the last street before it to the first street after it.
// Pure (no DOM), tested in test/trips.mjs.
import { makeNav, removedMask, removedOf } from './nav.js';
import { wayOver } from './planedit.js';
import { estimate } from './carroute.js';
const RAD = Math.PI / 180, dist = (a, b) => 12742000 * Math.asin(Math.sqrt(Math.sin((b[0] - a[0]) * RAD / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin((b[1] - a[1]) * RAD / 2) ** 2));
const ridesOfPlan = p => [...(p.jumps || []), ...((p.days || []).flatMap(d => d.rides || []))].filter(r => r && r.idx != null && Array.isArray(r.geom));

// { path, rides } for drawJumps: the whole route without removals, otherwise only the ends of the trips that are left
export function tripsLeft(plan){
  const path = (plan && plan.path) || [], rides = plan ? ridesOfPlan(plan) : [];
  if(!removedOf(plan).length || !path.some(q => q[2] === 1 && q[3] !== 'r')) return { path, rides };
  // pieces between two jumps: where the first and the last street lies that is still in the order
  const nav = makeNav(plan), mask = removedMask(plan), P = nav.posOf, pieces = []; let cur = null;
  const at = q => { const j = Math.min(path.length - 1, Math.floor(q)), a = path[j], b = path[Math.min(path.length - 1, j + 1)], f = q - j; return f > 0 && b[2] !== 1 ? [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] : [a[0], a[1]]; };
  const cuts = []; path.forEach((q, i) => { if(i && q[2] === 1 && q[3] !== 'r') cuts.push(i); });
  const starts = [0, ...cuts]; let s = 0;
  starts.forEach((i0, k) => pieces.push({ i0, i1:(starts[k + 1] ?? path.length) - 1, q0:null, q1:null, n:0 }));
  for(let i = 0; i < P.length; i++){ while(s < pieces.length - 1 && P[i] >= pieces[s + 1].i0) s++; cur = pieces[s]; if(P[i] > cur.i1 + 1e-9 || mask[i]) continue; if(cur.q0 == null) cur.q0 = P[i]; cur.q1 = P[i]; cur.n++; }
  // a rest of under ~25 m is the end of a street next to a removed one, not a place; the bare start point (first piece) stays
  const live = pieces.filter((x, k) => x.n > 3 || (k === 0 && x.i1 === 0));
  const outP = [], outR = [], lines = rides.filter(r => !r.walk && r.known && r.geom.length > 1).map(r => r.geom);
  for(let k = 1; k < live.length; k++){
    const a = live[k - 1], b = live[k], from = a.q1 != null ? at(a.q1) : at(a.i1), to = at(b.q0), old = rides.find(r => r.idx === b.i0);
    const next = pieces.indexOf(b) === pieces.indexOf(a) + 1, same = next && dist(from, path[a.i1]) < 60 && dist(to, path[b.i0]) < 60;
    const i = outP.length + 1; let ride = null;
    if(same) ride = old ? { ...old, idx:i } : null;
    else if(rides.length){
      const air = dist(from, to);
      if(air <= 800) ride = { from:(old || {}).from, to:(old || {}).to, km:Math.round(air * 1.3) / 1000, min:Math.round(air * 1.3 / (3200 / 60)), known:true, walk:true, geom:[], idx:i };
      else{ const w = wayOver(lines, from, to, 250), e = estimate(from, to);
        ride = { from:(old || {}).from, to:(old || {}).to, walk:false, idx:i, ...(w && w.m <= air * 1.8 ? { km:Math.round(w.m / 100) / 10, min:Math.max(2, Math.round(w.m / 1000 / 50 * 60 + 1)), known:true, geom:w.pts } : e) }; }
    }
    outP.push(from, [to[0], to[1], 1]); if(ride) outR.push(ride);
  }
  return { path:outP, rides:outR };
}

// planned minutes of a route at a new pace: only the streets still in the order (removed ones were counted again before), the
// mailboxes and the trips that are left
export function minutesAt(plan, quota, boxSec){
  const m = removedOf(plan).length ? removedMask(plan) : null; let kept = 1;
  if(m && m.length){ let n = 0; for(const x of m) if(!x) n++; kept = n / m.length; }
  const ride = tripsLeft(plan).rides.reduce((s, r) => s + (+r.min || 0), 0);
  return Math.round((plan.length_m || 0) * kept / quota * 30 + (plan.mailboxes || 0) * boxSec / 60 + ride);
}
