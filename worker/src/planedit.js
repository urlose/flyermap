// 30.12.2026 (Asad, Nittenau): ✕ on a place of the plan only takes that place OUT of the finished plan – no new calculation. Every
// other street stays with the same person in the same order; only the way from the place before to the place after it is new.
// Pure (no DOM, no network), tested in test/drop-place.mjs. A plan is never changed in place: a new one is returned (↩ needs the old one).
import { estimate } from './carroute.js';

const R = 6371000, rad = Math.PI / 180;
const dist = (a, b) => { const x = Math.sin((b[0] - a[0]) * rad / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const lenOf = pts => { let s = 0; for(let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; };
const WALK_M_MIN = 3200 / 60, SHORT_WALK = 800, NEAR = 30;   // pieces under ~800 m are walked, not driven (10.12.2026)
const listOf = plan => { const b = plan && plan.budget; return b ? (b.drive || b.walk || {}).villages || [] : []; };
export const sameVillage = (a, b) => !!(a && b && (a.cid != null && b.cid != null ? String(a.cid) === String(b.cid) : a.name && a.name === b.name));

// shortest way from a to b over the given lines (their points are the crossings); null = not connected
export function wayOver(lines, a, b, snapM){
  const key = p => p[0].toFixed(5) + ',' + p[1].toFixed(5), pts = new Map(), adj = new Map();
  const node = p => { const k = key(p); if(!pts.has(k)){ pts.set(k, [p[0], p[1]]); adj.set(k, []); } return k; };
  for(const l of lines) for(let i = 1; i < l.length; i++){ const u = node(l[i - 1]), v = node(l[i]); if(u === v) continue; const d = dist(l[i - 1], l[i]); adj.get(u).push([v, d]); adj.get(v).push([u, d]); }
  const near = p => { let k = null, m = snapM; for(const [q, c] of pts){ const x = dist(p, c); if(x < m){ m = x; k = q; } } return k; };
  const s = near(a), e = near(b); if(!s || !e) return null;
  const D = new Map([[s, 0]]), par = new Map(), open = new Set([s]), done = new Set();
  while(open.size){
    let u = null; for(const k of open) if(u == null || D.get(k) < D.get(u)) u = k;
    open.delete(u); done.add(u); if(u === e) break;
    for(const [v, w] of adj.get(u)) if(!done.has(v)){ const x = D.get(u) + w; if(x < (D.get(v) ?? Infinity)){ D.set(v, x); par.set(v, u); open.add(v); } }
  }
  if(!D.has(e)) return null;
  const out = []; for(let k = e; k != null; k = par.get(k)) out.unshift(pts.get(k));
  return { pts:out, m:D.get(e) };
}

// drive-time plan: a route is a row of parts (one per place) with a transfer before each
function cutParts(r, gone, start, rideLines){
  const parts = r.parts, keep = parts.map((p, i) => i).filter(i => !gone(parts[i].place));
  if(keep.length === parts.length) return r;
  if(!keep.length) return null;
  const jumpAt = i => (r.jumps || []).find(j => j.idx === parts[i].i0) || null, day = (r.days || []), dayAt = i => { const k = day.findIndex(x => i <= x.i1); return k < 0 ? day.length - 1 : k; };
  const boxFrom = []; let n = 0; for(const p of parts){ boxFrom.push(n); n += p.nb; }
  const path = [], dayOf = [], steps = [], boxes = [], jumps = [], newParts = [], map = new Map();
  const put = (q, d, old) => { if(old != null) map.set(old, path.length); path.push(q); dayOf.push(d); };
  const sums = day.map(() => ({ minutes:0, mailboxes:0, street_m:0, length_m:0, place:[] }));
  let ride = 0, walkHop = 0, walkLen = 0, streets = 0, mb = 0, walkMin = 0;
  const add = (j, d) => { jumps.push(j); if(j.walk){ walkHop += j.min; walkLen += j.km * 1000; } else ride += j.min; if(sums[d]) sums[d].minutes += j.min; };
  keep.forEach((i, k) => {
    const p = parts[i], before = k ? keep[k - 1] : -1, d0 = dayAt(p.i0);
    if(before === i - 1){   // the way here is the one of the old plan
      for(let x = i ? parts[i - 1].i1 + 1 : 0; x < p.i0; x++) put(r.path[x], d0, x);
      const j = jumpAt(i); if(j) add({ ...j, idx:path.length }, d0);
      put(r.path[p.i0], d0, p.i0);
    }else{
      const from = k ? path[path.length - 1] : start, to = r.path[p.i0], air = dist(from, to);
      if(!k && air > NEAR) put([start[0], start[1]], d0);
      if(air > NEAR || k){
        let j;
        if(air <= SHORT_WALK) j = { km:Math.round(air * 1.3) / 1000, min:Math.max(air > NEAR ? 1 : 0, Math.round(air * 1.3 / WALK_M_MIN)), known:true, walk:true, geom:[] };
        else{
          const w = wayOver(rideLines, from, to, 250), e = estimate(from, to);
          // the roads the plan drives anyway; a big detour over them (> 1.8 × the straight line) says nothing about the direct road
          j = w && w.m <= air * 1.8 ? { km:Math.round(w.m / 100) / 10, min:Math.max(2, Math.round(w.m / 1000 / 50 * 60 + 1)), known:true, walk:false, geom:[[+from[0].toFixed(5), +from[1].toFixed(5)], ...w.pts, [+to[0].toFixed(5), +to[1].toFixed(5)]] } : { ...e, walk:false };
        }
        add({ w:r.w, from:k ? parts[before].place : 'Start', to:p.place, idx:path.length, manual:false, far:j.km > 3, same:false, ...j }, d0);
        put([to[0], to[1], 1], d0, p.i0);
      }else put([to[0], to[1]], d0, p.i0);
    }
    const i0 = path.length - 1; for(let x = p.i0 + 1; x <= p.i1; x++) put(r.path[x], dayAt(x), x);
    newParts.push({ ...p, i0, i1:path.length - 1 });
    boxes.push(...r.boxes.slice(boxFrom[i], boxFrom[i] + p.nb));
    // the hours, streets and mailboxes of a place that two days share: by the length walked on each
    const seg = day.map(() => 0); for(let x = p.i0 + 1; x <= p.i1; x++) seg[dayAt(x)] += dist(r.path[x - 1], r.path[x]);
    const all = seg.reduce((a, x) => a + x, 0);
    seg.forEach((s, d) => { const f = all ? s / all : d === d0 ? 1 : 0; if(!f) return; const t = sums[d]; t.minutes += p.min * f; t.mailboxes += p.mb * f; t.street_m += p.st * f; t.length_m += s; if(!t.place.includes(p.place)) t.place.push(p.place); });
    streets += p.st; mb += p.mb; walkMin += p.min; walkLen += p.len;
  });
  for(const s of r.steps || []) if(map.has(s[0]) && newParts.some(p => map.get(s[0]) >= p.i0 && map.get(s[0]) <= p.i1)) steps.push([map.get(s[0]), s[1], s[2]]);
  const days = []; let i0 = 0;
  day.forEach((x, d) => { const i1 = dayOf.lastIndexOf(d); if(i1 < 0 || !sums[d].place.length) return; const s = sums[d];
    days.push({ ...x, i0, i1, minutes:Math.round(s.minutes), mailboxes:Math.round(s.mailboxes), street_m:Math.round(s.street_m), length_m:Math.round(s.length_m), place:s.place.join(' + ') || undefined }); i0 = i1; });
  if(days.length) days[days.length - 1].i1 = path.length - 1;
  const rideMin = Math.round(ride), minutes = Math.round(walkMin + walkHop + ride);
  return { ...r, path, steps, boxes, days, parts:newParts, jumps, length_m:walkLen, street_m:streets, mailboxes:mb, minutes, ride_minutes:rideMin, work_minutes:minutes - rideMin, place:[...new Set(newParts.map(p => p.place))].join(' + ') };
}

// walking plan: one line through everything. The stretches whose nearest mailboxes belong to the place are cut out; where the walk goes
// on behind the place, only the shortest way through stays.
function cutWalk(r, out){
  if(!out || !out.length) return r;
  const gone = new Set(out), P = r.path, cell = q => Math.floor(q[0] / .002) + ':' + Math.floor(q[1] / .003), grid = new Map();
  r.boxes.forEach((b, i) => { const k = cell(b); if(!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const nearest = q => { let m = Infinity, w = -1; const y = Math.floor(q[0] / .002), x = Math.floor(q[1] / .003);
    for(let ring = 1; ring <= 6 && w < 0; ring++) for(let a = -ring; a <= ring; a++) for(let c = -ring; c <= ring; c++) for(const i of grid.get((y + a) + ':' + (x + c)) || []){ const d = dist(q, r.boxes[i]); if(d < m){ m = d; w = i; } }
    return w; };
  const cut = P.map(q => gone.has(nearest(q)));
  const boxes = r.boxes.filter((_, i) => !gone.has(i)); if(!boxes.length || cut.every(Boolean)) return null;
  const path = [], from = [];   // from: old index of each point (null = the way through)
  for(let i = 0; i < P.length; i++){
    if(!cut[i]){ path.push(P[i]); from.push(i); continue; }
    let e = i; while(e < P.length && cut[e]) e++;
    if(path.length && e < P.length){ const a = P[i - 1], b = P[e], w = dist(a, b) > 1 ? wayOver([P.slice(i - 1, e + 1)], a, b, 5) : null; if(w) w.pts.slice(1, -1).forEach(q => { path.push(q); from.push(null); }); }
    i = e - 1;
  }
  // a road out to the place and back that has no other mailbox: not walked any more
  const busy = q => boxes.some(b => Math.abs(b[0] - q[0]) < .0006 && dist(b, q) < 45);
  for(let i = path.length - 1; i > 0; i--) if(dist(path[i - 1], path[i]) < .5){ path.splice(i, 1); from.splice(i, 1); }   // the turning point twice
  for(let i = 1; i < path.length - 1; i++){ let l = i - 1, h = i + 1;
    while(l >= 0 && h < path.length && dist(path[l], path[h]) < 1 && !busy(path[h - 1]) && !busy(path[l + 1])){ l--; h++; }
    const k = h - 1 - i; if(k > 0){ path.splice(l + 2, 2 * k); from.splice(l + 2, 2 * k); i = Math.max(0, l); } }
  const map = new Map(from.map((o, k) => [o, k])), len = lenOf(path), f = lenOf(P) ? len / lenOf(P) : 0;
  const mb = boxes.reduce((s, b) => s + (+b[2] || 0), 0), all = r.boxes.reduce((s, b) => s + (+b[2] || 0), 0) || 1, mailboxes = r.mailboxes * mb / all;
  const box = 2 / 60, minutes = Math.round(Math.max(0, r.minutes - r.mailboxes * box) * f + mailboxes * box);
  const days = []; let i0 = 0;
  (r.days || []).forEach((x, d, L) => { let i1 = -1; from.forEach((o, k) => { if(o != null && o <= x.i1) i1 = k; }); if(d === L.length - 1) i1 = path.length - 1; if(i1 <= i0) return; days.push({ ...x, i0, i1, m:lenOf(path.slice(i0, i1 + 1)) }); i0 = i1; });
  days.forEach(x => { const q = len ? x.m / len : 1; x.minutes = Math.round(minutes * q); x.mailboxes = Math.round(mailboxes * q); x.length_m = Math.round(x.m); x.street_m = Math.round((r.street_m || 0) * f * q); delete x.m; });
  const near = q => path.some(p => dist(p, q) < 60);
  return { ...r, path, boxes, days, steps:(r.steps || []).filter(s => map.has(s[0])).map(s => [map.get(s[0]), s[1], s[2]]), mailboxes, minutes, work_minutes:minutes, length_m:len, street_m:Math.round((r.street_m || 0) * f),
    ...(r.streets ? { streets:r.streets.filter(s => near(s.m)) } : {}), parts:[{ ...r.parts[0], i0:0, i1:path.length - 1, mailboxes:Math.round(mailboxes), minutes }] };
}

// takes the places out; null = this plan cannot be cut (old kind of plan, place not found, nothing left) → calculate as before
export function dropPlaces(plan, places, start){
  const b = plan && plan.budget; if(!b || !(b.drive || b.walk) || !places.length || !(plan.routes || []).length) return null;
  const list = listOf(plan), gone = places.map(x => list.find(v => sameVillage(v, x)) || (b.drive && (plan.split || []).find(s => s.name === x.name)));
  if(gone.some(x => !x)) return null;
  const names = new Set(gone.map(x => x.name));
  let routes;
  if(b.drive){
    if(plan.routes.some(r => !(r.parts || []).length || r.parts.some(p => p.nb == null || p.len == null))) return null;
    const lines = plan.routes.flatMap(r => (r.jumps || []).filter(j => !j.walk && j.known && (j.geom || []).length > 1).map(j => j.geom));
    routes = plan.routes.map(r => cutParts(r, n => names.has(n), start, lines));
  }else{
    if(gone.some(v => !v.bx)) return null;
    routes = plan.routes.map((r, i) => cutWalk(r, gone.flatMap(v => v.bx[i] || [])));
  }
  const kept = routes.map((r, i) => i).filter(i => routes[i]); if(!kept.length) return null;
  // the box numbers of the villages that stay (walking plan) follow the shorter lists
  let villages = list.filter(v => !gone.includes(v));
  if(b.walk) villages = villages.map(v => ({ ...v, bx:kept.map(i => { const out = new Set(gone.flatMap(g => g.bx[i] || [])), nr = new Map(); let n = 0; plan.routes[i].boxes.forEach((_, k) => { if(!out.has(k)) nr.set(k, n++); }); return (v.bx[i] || []).filter(k => nr.has(k)).map(k => nr.get(k)); }) }));
  routes = kept.map((i, k) => ({ ...routes[i], idx:k }));
  const sum = f => routes.reduce((s, r) => s + (f(r) || 0), 0), mailboxes = Math.round(sum(r => r.mailboxes)), walk = Math.round(sum(r => r.work_minutes)), ride = Math.round(sum(r => r.ride_minutes)), actual = walk + ride;
  const jumps = routes.flatMap(r => r.jumps || []), rides = jumps.filter(j => !j.walk), left = Math.max(0, Math.round((b.max_minutes || 0) - actual));
  const budget = { ...b, actual_minutes:actual, work_minutes:walk, planned:mailboxes, flyers_max:mailboxes, length_m:Math.round(sum(r => r.length_m)), over:actual > b.max_minutes, over_target:actual > b.target_minutes,
    workers:routes.map(r => ({ w:r.w, minutes:r.minutes, walk:r.work_minutes, ride:r.ride_minutes || 0, mailboxes:Math.round(r.mailboxes || 0), km:Math.round((r.length_m || 0) / 100) / 10 })),
    travel:{ ...b.travel, known:rides.every(j => j.known), moves:rides.length, minutes:ride, far:jumps.filter(j => j.far).length, jumps },
    ...(b.drive ? { drive:{ ...b.drive, villages, left_minutes:left } } : { walk:{ ...b.walk, villages, left_minutes:left } }),
    ...(b.fixed ? { fixed:{ ...b.fixed, planned:mailboxes, feasible:mailboxes, missing:Math.max(0, b.fixed.ordered - mailboxes), missing_pct:b.fixed.ordered ? Math.round(Math.max(0, b.fixed.ordered - mailboxes) / b.fixed.ordered * 1000) / 10 : 0 } } : {}),
    ...(b.cap ? { cap:{ ...b.cap, planned:mailboxes, ...(b.cap.places ? { places:b.cap.places.map(x => gone.some(g => g.cid != null && String(g.cid) === String(x.id)) ? { ...x, planned:0 } : x) } : {}) } } : {}) };
  return { plan:{ ...plan, routes, mailboxes, per_worker:(plan.per_worker || []).map((_, w) => routes.filter(r => r.w === w).reduce((s, r) => s + r.minutes, 0)),
    split:b.drive ? plan.split.filter(s => !names.has(s.name)) : plan.split.map((s, i) => i ? s : { ...s, flyers:mailboxes }), budget }, kept };
}
