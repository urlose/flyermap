import Planner from '../../admin/planner.js';
// Turn-by-turn guidance along a planned route (like a walking navigation): where am I on the line, what is the next turn.
// Pure logic, no DOM. path = [[lat,lng],…], steps = [[pathIndex, 'start'|'S'|'SL'|'SR'|'L'|'R'|'U'|'end', streetName],…], days = [{i0,i1,…}]
const R = 6371000, RAD = Math.PI / 180;
const hv = (a, b) => { const x = Math.sin((b[0] - a[0]) * RAD / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin((b[1] - a[1]) * RAD / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const bearing = (a, b) => Math.atan2((b[1] - a[1]) * Math.cos(a[0] * RAD), b[0] - a[0]) / RAD;
const turnCode = d => { const a = Math.abs(d); return a < 25 ? 'S' : a < 60 ? (d < 0 ? 'SL' : 'SR') : a < 150 ? (d < 0 ? 'L' : 'R') : 'U'; };

// plans made before turn data existed: derive the turns from the line itself (no street names)
export function stepsFromPath(path){
  const steps = [];
  if(path.length < 2) return steps;
  steps.push([0, 'start', '']);
  let last = 0;
  for(let i = 1; i < path.length - 1; i++){
    let a = i - 1; while(a > 0 && hv(path[a], path[i]) < 10) a--;
    let b = i + 1; while(b < path.length - 1 && hv(path[i], path[b]) < 10) b++;
    let turn = bearing(path[i], path[b]) - bearing(path[a], path[i]); while(turn > 180) turn -= 360; while(turn < -180) turn += 360;
    if(Math.abs(turn) >= 35 && i - last > 1){ steps.push([i, turnCode(turn), '']); last = i; }
  }
  steps.push([path.length - 1, 'end', '']);
  return steps;
}

export function makeNav(plan){
  const path = plan.path || [];
  const steps = (plan.steps && plan.steps.length ? plan.steps : stepsFromPath(path)).slice().sort((x, y) => x[0] - y[0]);
  // a day without its start/end on the line (older or hand-made plans) covers the whole line instead of breaking the checkpoints
  const last = Math.max(0, path.length - 1), okI = v => Number.isInteger(v) && v >= 0 && v <= last;
  const days = plan.days && plan.days.length ? plan.days.map(d => okI(d && d.i0) && okI(d && d.i1) ? d : { ...(d || {}), i0:okI(d && d.i0) ? d.i0 : 0, i1:okI(d && d.i1) ? d.i1 : last }) : [{ i0:0, i1:last }];
  const sg = (a, b) => b[2] === 1 ? 0 : hv(a, b);   // jump to a far place of the order: no street in between
  const cum = [0]; for(let i = 1; i < path.length; i++) cum.push(cum[i - 1] + sg(path[i - 1], path[i]));
  // position of every tracker sample (8 m steps, same densify as the progress tracker) along the path, as a fractional index
  const posOf = [0];
  for(let i = 1; i < path.length; i++){ const n = Math.max(1, Math.ceil(sg(path[i - 1], path[i]) / 8)); for(let k = 1; k <= n; k++) posOf.push(i - 1 + k / n); }
  let pos = 0, isDone = null, dayR = null, lastP = null;
  const mAt = q => { const j = Math.max(0, Math.min(path.length - 1, Math.floor(q))); return j < path.length - 1 ? cum[j] + (q - j) * (cum[j + 1] - cum[j]) : cum[j]; };   // metres along the line
  const seg = (p, j) => {   // distance from p to segment j (path[j]→path[j+1]) and the fraction along it, in metres (flat approximation)
    const a = path[j], b = path[j + 1], kx = Math.cos(p[0] * RAD) * R * RAD, ky = R * RAD;
    const ax = (a[1] - p[1]) * kx, ay = (a[0] - p[0]) * ky, bx = (b[1] - p[1]) * kx, by = (b[0] - p[0]) * ky;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy; let t = L2 ? -(ax * dx + ay * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
    return { d:Math.hypot(ax + t * dx, ay + t * dy), t };
  };
  const api = {
    path, steps, days, cum, posOf, mAt, get pos(){ return pos; },   // mAt: metres along the line at a (fractional) position
    setPosFromSample(i){ if(i >= 0 && i < posOf.length) pos = posOf[i]; else pos = Math.max(0, path.length - 1); },
    dayAt(p){ const j = Math.floor(p == null ? pos : p); const k = days.findIndex(d => j < d.i1 || (j === d.i1 && d === days[days.length - 1])); return k < 0 ? days.length - 1 : k; },
    // which tracker sample a position on the line belongs to (posOf is ascending)
    sampleAt(p){ let lo = 0, hi = posOf.length - 1; while(lo < hi){ const mid = (lo + hi + 1) >> 1; if(posOf[mid] <= p) lo = mid; else hi = mid - 1; } return lo; },
    // isDone(sampleIndex): walked already (from the progress tracker) – such streets are passed over when an unwalked one is near
    setDoneCheck(fn){ isDone = fn; },
    // the working day the walker is on: pieces of other days (a street that belongs to day 1 and day 2) count only if nothing of this day is near
    setDay(k){ dayR = k == null ? null : days[Math.max(0, Math.min(days.length - 1, k))]; },
    // where on the line the walker is. All pieces within 50 m are candidates; the choice prefers (1) streets not walked yet,
    // (2) not going back along the route, (3) the nearest one. So a gap left behind does not pull the guidance back, and a street
    // walked earlier that runs close by does not catch the walker.
    // init: first fix after opening the screen – the walker stands where they walked last, so walked pieces are preferred there
    locate(lat, lng, init){
      if(path.length < 2) return { off:0 };
      const p = [lat, lng]; let best = null, near = Infinity;
      // the walker's own direction (last fix → this one, at least 4 m): on a street the line runs along twice (into a dead end
      // and back) the leg that goes the walker's way is the right one – without it the position slid back along the way in,
      // 8 m with every fix, and the app re-routed for "walking back" while the walker did exactly what it showed (08.12.2026)
      let mv = null;
      if(lastP && !init){ const kx = Math.cos(lat * RAD) * R * RAD, ky = R * RAD, dx = (lng - lastP[1]) * kx, dy = (lat - lastP[0]) * ky, l = Math.hypot(dx, dy); if(l >= 4) mv = [dx / l, dy / l]; }
      if(!lastP || init || (mv && Math.hypot((lng - lastP[1]) * Math.cos(lat * RAD) * R * RAD, (lat - lastP[0]) * R * RAD) >= 4)) lastP = p;
      for(let j = 0; j <= path.length - 2; j++){
        const s = seg(p, j); if(s.d < near) near = s.d;
        if(s.d > 50) continue;
        const q = j + s.t, done = isDone ? isDone(api.sampleAt(q)) : false;
        const other = dayR && (q < dayR.i0 - 0.5 || q > dayR.i1 + 0.5) ? 45 : 0;
        // back / far are measured in metres along the line (08.12.2026), not in points: one point of the line can be 150 m of
        // street, so "3 points back" let the guidance jump back onto the way out of a dead end while the walker came back on it
        // – the arrow turned round and the app re-routed again and again ("walking back")
        const dm = mAt(q) - mAt(pos);
        let against = 0;
        if(mv && path[j + 1][2] !== 1){ const kx = Math.cos(path[j][0] * RAD) * R * RAD, ky = R * RAD, sx = (path[j + 1][1] - path[j][1]) * kx, sy = (path[j + 1][0] - path[j][0]) * ky, sl = Math.hypot(sx, sy); if(sl > 1 && (sx * mv[0] + sy * mv[1]) / sl < -0.5) against = 20; }
        const score = other + (init ? s.d - (done ? 30 : 0) - q * 0.001
          : s.d + (done && Math.abs(dm) > 30 ? 35 : 0) + (dm < -15 ? 25 : 0) + Math.min(40, Math.max(0, dm - 150) * 0.05) + Math.abs(dm) * 0.002 + against);   // far ahead along the route (e.g. the end of the day runs back along the street walked first)   // the piece right here was just marked as walked: no penalty
        if(!best || score < best.score) best = { score, d:s.d, pos:q };
      }
      if(best) pos = best.pos;
      return { off:Math.round(best ? best.d : near), pos };
    },
    // the stretch right in front of the walker (from the current position, about `meters` along the line, not past the
    // end of the day): drawn bright on the map so the next steps stand out from the rest of the route
    ahead(dayIdx, meters){
      if(path.length < 2) return [];
      const day = days[Math.max(0, Math.min(days.length - 1, dayIdx || 0))], j = Math.floor(pos), f = pos - j;
      const out = [j < path.length - 1 ? [path[j][0] + (path[j + 1][0] - path[j][0]) * f, path[j][1] + (path[j + 1][1] - path[j][1]) * f] : path[j]];
      const here = cum[j] + (j < path.length - 1 ? f * (cum[j + 1] - cum[j]) : 0);
      for(let i = j + 1; i <= day.i1 && i < path.length; i++){
        if(cum[i] - here > meters){ const a = path[i - 1], b = path[i], need = meters - (cum[i - 1] - here), L = cum[i] - cum[i - 1] || 1, t = Math.max(0, Math.min(1, need / L)); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); break; }
        out.push(path[i]);
      }
      return out;
    },
    // next instruction inside the given day: { step, dist (m), then }
    next(dayIdx){
      const day = days[Math.max(0, Math.min(days.length - 1, dayIdx || 0))], endIdx = day.i1;
      const here = cum[Math.floor(pos)] + (Math.floor(pos) < path.length - 1 ? (pos - Math.floor(pos)) * (cum[Math.floor(pos) + 1] - cum[Math.floor(pos)]) : 0);
      const upcoming = steps.filter(s => s[0] > pos + 0.02 && s[0] < endIdx && s[1] !== 'end' && s[1] !== 'start');
      const mk = s => ({ step:s, dist:Math.max(0, Math.round(cum[s[0]] - here)), at:path[s[0]] });
      if(!upcoming.length || endIdx - pos < 0.02){ const last = [endIdx, 'end', '']; return { step:last, dist:Math.max(0, Math.round(cum[endIdx] - here)), at:path[endIdx], then:null, lastOfDay:true, day:days.indexOf(day) }; }
      return { ...mk(upcoming[0]), then:upcoming[1] ? mk(upcoming[1]) : null };
    },
  };
  return api;
}

// share of every day's route that has been walked (tracker needs isDone); returns [pct per day]
// nearest open (not yet walked) spot of an unfinished day (< 95 %): { d metres, day } or null
export function nearestOpen(plan, tracker, lat, lng){
  const nav = makeNav(plan), pc = dayProgress(plan, tracker), k = Math.cos(lat * Math.PI / 180);
  let best = null;
  for(let i = 0; i < tracker.samples.length; i++){
    if(tracker.isDone(i)) continue; const day = nav.dayAt(nav.posOf[i]); if(pc[day] >= 95) continue;
    const s = tracker.samples[i], d = 111320 * Math.hypot(s[0] - lat, (s[1] - lng) * k);
    if(!best || d < best.d) best = { d, day };
  }
  return best;
}
export function dayProgress(plan, tracker){
  const nav = makeNav(plan), cnt = nav.days.map(() => [0, 0]);
  const m = anyRemoved(plan) ? removedMask(plan) : null;   // removed sections are not part of the day any more (a day that is removed completely counts as done)
  for(let i = 0; i < tracker.samples.length; i++){ const k = nav.dayAt(nav.posOf[i]); if(m && m[i]){ cnt[k][2] = 1; continue; } cnt[k][1]++; if(tracker.isDone(i)) cnt[k][0]++; }
  return cnt.map(([d, n, r]) => n ? Math.round(100 * d / n) : r ? 100 : 0);
}

// 29.12.2026: what is still to do – the ONE calculation for "Noch offen" (order page of the admin and of the distributor).
// Removed sections are neither open nor done (before: Eisfeld showed 25 km open, almost all of it removed by the admin).
// days[k] = { pct, m, min } – progress of the day, metres and minutes left; from 95 % on a day is done. m / min = the sums.
// length_m of a plan and of its days is the length as planned. minutes: removing lowers plan.minutes, but not the minutes of the days.
export function restOf(plan, tracker){
  const nav = makeNav(plan), multi = !!(plan.days && plan.days.length > 1), mask = anyRemoved(plan) ? removedMask(plan) : null;
  const src = multi ? plan.days : [plan], cnt = src.map(() => ({ all:0, kept:0, done:0 }));
  for(let i = 0; i < tracker.samples.length; i++){
    const c = cnt[multi ? nav.dayAt(nav.posOf[i]) : 0]; if(!c) continue;
    c.all++; if(mask && mask[i]) continue;
    c.kept++; if(tracker.isDone(i)) c.done++;
  }
  const days = cnt.map((c, k) => {
    const pct = c.kept ? Math.round(100 * c.done / c.kept) : c.all ? 100 : 0, open = pct >= 95 ? 0 : c.kept - c.done;
    return { pct, m:c.all ? (src[k].length_m || 0) * open / c.all : 0, min:c.all ? (src[k].minutes || 0) * open / (multi ? c.all : c.kept || 1) : 0 };
  });
  return { days, m:days.reduce((a, d) => a + d.m, 0), min:days.reduce((a, d) => a + d.min, 0) };
}

// Re-route the rest of a working day from where the walker is: the walker took their own way, so the open streets of the
// day are put into a new order. The streets of the whole plan form the network (walking along streets of another day is
// allowed); greedy: always the nearest open street next, open streets passed on the way count as done, at the end back to
// the day's end point (the start point). isDone(sample) comes from the progress tracker (8 m samples, same as posOf).
export function rerouteDay(plan, dayIdx, isDone, here, head){
  const path = plan.path || [], base = makeNav(plan), day = base.days[Math.max(0, Math.min(base.days.length - 1, dayIdx || 0))];
  if(path.length < 2) return null;
  const ids = new Map(), pts = [], key = p => p[0].toFixed(6) + ',' + p[1].toFixed(6);
  const vid = path.map(p => { const k = key(p); let i = ids.get(k); if(i === undefined){ i = pts.length; ids.set(k, i); pts.push(p); } return i; });
  // open[j]: segment j (path[j] → path[j+1]) still needs walking. A few unmarked metres at a corner (GPS) do not count:
  // at least 3 samples (~24 m) and half of the segment must be open – otherwise the walker would be sent back for nothing.
  // A piece of 40 m in a row (5 samples) is open in any case: the end of a long street that was not walked to its end.
  const nS = new Uint16Array(path.length), nO = new Uint16Array(path.length), open = new Uint8Array(path.length), rowMax = new Uint16Array(path.length);
  let row = 0, rowJ = -1;
  for(let i = 0; i < base.posOf.length; i++){
    const j = Math.min(path.length - 2, Math.max(0, Math.ceil(base.posOf[i] - 1e-9) - 1)); nS[j]++;
    if(!isDone(i)){ nO[j]++; row = rowJ === j ? row + 1 : 1; rowJ = j; if(row > rowMax[j]) rowMax[j] = row; } else { row = 0; rowJ = -1; }
  }
  for(let j = 0; j < path.length - 1; j++) open[j] = nO[j] >= Math.max(3, nS[j] * 0.5) || rowMax[j] >= 5 ? 1 : 0;
  const E = [], byKey = new Map(), adj = pts.map(() => []);
  for(let j = 0; j < path.length - 1; j++){
    const a = vid[j], b = vid[j + 1]; if(a === b || path[j + 1][2] === 1) continue;   // a jump to a far place is no street
    const k = a < b ? a + '_' + b : b + '_' + a; let e = byKey.get(k);
    if(!e){ e = { a, b, len:hv(pts[a], pts[b]), req:false }; byKey.set(k, e); adj[a].push(E.length); adj[b].push(E.length); E.push(e); }
    if(j >= day.i0 && j < day.i1 && open[j]) e.req = true;
  }
  const dijkstra = src => {
    const d = new Float64Array(pts.length).fill(Infinity), pe = new Int32Array(pts.length).fill(-1), done = new Uint8Array(pts.length); d[src] = 0;
    const heap = [[0, src]];
    while(heap.length){
      let bi = 0; for(let i = 1; i < heap.length; i++) if(heap[i][0] < heap[bi][0]) bi = i;   // small graphs: a plain list is fast enough
      const [dv, v] = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
      if(done[v]) continue; done[v] = 1;
      for(const ei of adj[v]){ const e = E[ei], w = e.a === v ? e.b : e.a, nd = dv + e.len; if(nd < d[w]){ d[w] = nd; pe[w] = ei; heap.push([nd, w]); } }
    }
    return { d, pe };
  };
  // start: the walker is on a street piece – they walk it to its end in the direction they go (that piece counts as done),
  // and the new order begins there; without a direction (standing) the nearest junction
  let start = 0, bd = Infinity; pts.forEach((p, i) => { if(adj[i].length){ const d = hv(p, here); if(d < bd){ bd = d; start = i; } } });
  if(head != null){
    const kx = Math.cos(here[0] * RAD) * R * RAD, ky = R * RAD; let on = null;
    E.forEach((e, ei) => {
      const A = pts[e.a], B = pts[e.b], ax = (A[1] - here[1]) * kx, ay = (A[0] - here[0]) * ky, bx = (B[1] - here[1]) * kx, by = (B[0] - here[0]) * ky;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy; let t = L2 ? -(ax * dx + ay * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(ax + t * dx, ay + t * dy); if(d <= 30 && (!on || d < on.d)) on = { ei, d };
    });
    if(on){
      const e = E[on.ei], toB = Math.abs(((bearing(pts[e.a], pts[e.b]) - head) % 360 + 540) % 360 - 180) < 90;
      start = toB ? e.b : e.a; e.req = false;
    }
  }
  if(!E.some(e => e.req)) return null;
  const endV = vid[day.i1];
  // one candidate route: optionally first the planned order from open segment j (the plan's good order is kept), then the
  // nearest open street again and again, then back to the day's end point
  const build = jFrom => {
    const req = E.map(e => e.req); let left = req.filter(Boolean).length, cur = start, len = 0;
    const out = [pts[start]], eIdx = (a, b) => adj[a].find(ei => (E[ei].a === a && E[ei].b === b) || (E[ei].b === a && E[ei].a === b));
    const step = (to, ei) => { if(req[ei]){ req[ei] = false; left--; } len += E[ei].len; out.push(pts[to]); cur = to; };
    const goTo = (t, sp) => { const chain = []; for(let v = t; v !== cur && sp.pe[v] >= 0; ){ const ei = sp.pe[v], e = E[ei]; chain.push([v, ei]); v = e.a === v ? e.b : e.a; } for(let k = chain.length - 1; k >= 0; k--) step(chain[k][0], chain[k][1]); };
    if(jFrom != null){
      goTo(vid[jFrom], dijkstra(cur));
      for(let j = jFrom; j < day.i1 && left > 0; j++){ const a = vid[j], b = vid[j + 1]; if(a === b) continue; const ei = eIdx(a, b); if(ei != null) step(b, ei); }
    }
    for(let guard = 0; left > 0 && guard < 5000; guard++){
      const sp = dijkstra(cur); let best = null;
      E.forEach((e, ei) => { if(!req[ei]) return; const da = sp.d[e.a], db = sp.d[e.b], dmin = Math.min(da, db); if(isFinite(dmin) && (!best || dmin < best.d)) best = { ei, d:dmin, near:da <= db ? e.a : e.b }; });
      if(!best) break;
      goTo(best.near, sp); const e = E[best.ei]; step(e.a === best.near ? e.b : e.a, best.ei);
    }
    if(endV !== cur){ const sp = dijkstra(cur); if(isFinite(sp.d[endV])) goTo(endV, sp); }
    return { out, len };
  };
  // where the planned order can be picked up: the open segment of the day nearest to the walker
  const sp0 = dijkstra(start); let jNear = null;
  for(let j = day.i0; j < day.i1; j++) if(open[j] && isFinite(sp0.d[vid[j]]) && (jNear == null || sp0.d[vid[j]] < sp0.d[vid[jNear]])) jNear = j;
  const cands = [build(null)]; if(jNear != null) cands.push(build(jNear));
  // the best order (08.12.2026): the open streets of the day as one walk over the plan's network – the same planner that makes
  // the routes (each open street once, repeats only where the streets force it), starting here and ending at the last open
  // street, without the walk back to the day's end. Replaying real GPS days showed that "always the nearest open street"
  // sent people over walked streets again and again (a third of each new way) and back to the start at the end.
  try{
    const g = { pts, edges:E.map(e => ({ a:e.a, b:e.b, len:e.len, coords:[pts[e.a], pts[e.b]] })), adj:pts.map(() => []) };
    g.edges.forEach((e, i) => { g.adj[e.a].push({ e:i, to:e.b }); g.adj[e.b].push({ e:i, to:e.a }); });
    const req = []; E.forEach((e, i) => { if(e.req) req.push(i); });
    const r = Planner.planPart(g, req, pts[start], start, undefined, true);
    if(r && r.covered && r.path && r.path.length > 1) cands.push({ out:r.path, len:r.length_m, cpp:true });
  }catch{}
  const best = cands.reduce((x, y) => y.len < x.len ? y : x);
  return best.out.length > 1 ? best.out : null;
}

// Checkpoints: every working day is cut into sections of about `every` metres; a section is done when 80 % of it is walked.
// Shown to the admin and the walker as numbered points along the route (✓ when done).
export function checkpoints(plan, isDone, every, all){
  every = every || 800;
  const nav = makeNav(plan), path = nav.path; if(path.length < 2) return [];
  const mAt = q => { const j = Math.max(0, Math.min(path.length - 1, Math.floor(q))); return j < path.length - 1 ? nav.cum[j] + (q - j) * (nav.cum[j + 1] - nav.cum[j]) : nav.cum[j]; };
  const out = [], rm = anyRemoved(plan) ? removedMask(plan) : null;
  // position on the path of a distance in metres (the zone of a checkpoint is [qAt(start), qAt(end)])
  const qAt = mm => { let lo = 0, hi = path.length - 1; while(lo < hi){ const md = (lo + hi + 1) >> 1; if(nav.cum[md] <= mm) lo = md; else hi = md - 1; } return lo < path.length - 1 && nav.cum[lo + 1] > nav.cum[lo] ? lo + Math.min(1, (mm - nav.cum[lo]) / (nav.cum[lo + 1] - nav.cum[lo])) : lo; };
  // 11.12.2026 (Asad, Linnich): every checkpoint is ONE connected stretch of walking – never across a car / bus jump (before, a
  // checkpoint could hold the end of one village and the start of the next, its marker on the ride far away). A boundary is put
  // where no street is walked on both sides of it (not in the middle of "into a dead end and back"), so two checkpoints never
  // lie on top of each other. The marker sits on the middle of what is still to deliver (not on a removed part).
  const wc = new Float64Array(path.length);   // metres on foot along the path (jumps count 0)
  for(let i = 1; i < path.length; i++) wc[i] = wc[i - 1] + (path[i][2] === 1 ? 0 : hv(path[i - 1], path[i]));
  const ek = i => { const a = path[i - 1], b = path[i], x = (+a[0]).toFixed(5) + ',' + (+a[1]).toFixed(5), y = (+b[0]).toFixed(5) + ',' + (+b[1]).toFixed(5); return x < y ? x + '|' + y : y + '|' + x; };
  // a boundary at vertex j is clean when no street is walked on both sides of it (a pass and a later pass within 2 km of walking:
  // into a dead end and back, a short loop back) – then the two passes stay in one checkpoint
  const bad = new Uint8Array(path.length + 1);
  { const first = new Map(), diff = new Int32Array(path.length + 2);
    for(let i = 1; i < path.length; i++){ if(path[i][2] === 1) continue; const key = ek(i), f = first.get(key);
      if(f == null){ first.set(key, i); continue; } if(wc[i] - wc[f] < 2000){ diff[f]++; diff[i]--; } }
    let run = 0; for(let j = 0; j < path.length; j++){ run += diff[j]; bad[j] = run > 0 ? 1 : 0; } }
  const clean = j => !bad[j];
  nav.days.forEach((d, k) => {
    // the legs of the day: walking between two jumps
    const legs = []; let a = d.i0;
    for(let i = d.i0 + 1; i <= d.i1; i++) if(path[i][2] === 1){ if(i - 1 > a) legs.push([a, i - 1]); a = i; }
    if(d.i1 > a) legs.push([a, d.i1]);
    const secs = [];
    for(const [a0, b0] of legs){
      const L = wc[b0] - wc[a0]; if(!(L > 0)) continue;
      const n = Math.max(1, Math.round(L / every)), size = L / n; let prev = a0;
      for(let s = 1; s < n; s++){
        // the clean vertex nearest to the target, within half a section; none (a long dead end) → no boundary here, the
        // stretch goes on into the next section
        const target = wc[a0] + s * size, W = size / 2; let best = null, bestD = Infinity;
        for(let j = prev + 1; j < b0; j++){ const dd = Math.abs(wc[j] - target); if(wc[j] - target > W) break; if(dd > W || dd >= bestD) continue;
          if(clean(j)){ best = j; bestD = dd; } }
        const j = best; if(j == null || j <= prev || wc[j] - wc[prev] < 50 || wc[b0] - wc[j] < 50) continue;
        secs.push([prev, j]); prev = j;
      }
      secs.push([prev, b0]);
    }
    const cnt = secs.map(() => [0, 0, 0]), qs = secs.map(() => []);
    for(let i = 0; i < nav.posOf.length; i++){ const q = nav.posOf[i]; if(q < d.i0 || q > d.i1) continue;
      let lo = 0, hi = secs.length - 1; while(lo < hi){ const md = (lo + hi + 1) >> 1; if(secs[md][0] <= q) lo = md; else hi = md - 1; }
      const sc = secs[lo]; if(!sc || q < sc[0] - 1e-9 || q > sc[1] + 1e-9) continue;
      cnt[lo][1]++; if(isDone(i)) cnt[lo][0]++; if(rm && rm[i]) cnt[lo][2]++; else qs[lo].push(q); }
    secs.forEach(([q0, q1], s) => {
      const pct = cnt[s][1] ? Math.round(100 * cnt[s][0] / cnt[s][1]) : 0;
      // marker: the middle of the part still to deliver (if all is removed: the middle of the stretch)
      const rest = qs[s], qm = rest.length ? rest[Math.floor(rest.length / 2)] : null;
      let at; if(qm != null) at = posPt(path, qm); else { const mid = (wc[q0] + wc[q1]) / 2; let j = q0; while(j < q1 && wc[j + 1] < mid) j++; at = [path[j][0], path[j][1]]; }
      const runs = [path.slice(q0, q1 + 1).map(x => [x[0], x[1]])], rq = [[q0, q1]];
      const rmShare = cnt[s][1] ? cnt[s][2] / cnt[s][1] : 0;
      out.push({ day:k, n:s + 1, at, pct, done:pct >= 80, runs, rq, q0, q1, removed:rmShare >= .8, rmShare });
    });
  });
  // a checkpoint the admin removed is gone (no marker, for the walker neither); the numbers of the others stay.
  // Found by where the removed pieces are (≥ 80 % of its streets), not by the tag.
  return all ? out : out.filter(c => !c.removed);
}

// 23.11.2026: sections the admin REMOVED from the order (farms, nothing to deliver): skipped entries with removed:true.
// For the walker they are like done (guidance passes them); in the admin's figures they do not exist: no progress, no flyers.
export const removedOf = plan => ((plan && plan.skipped) || []).filter(s => s && s.removed && Array.isArray(s.pts) && s.pts.length > 1);
const RM_CELL = 0.0004;
// 01.12.2026: every checkpoint has its own zone – a stretch of the route, not "all points nearby". Entries written from now on
// carry seg:[q0, q1] (positions on plan.path, fractional vertex index) and pl (length of the path when written). The route can
// pass the same street twice (into a dead end and back, or two checkpoints on one street): by position only the chosen pass is
// closed or removed. Older entries (no seg, or the path was planned anew) still work by where their points are.
export const segOk = (plan, x) => !!(x && Array.isArray(x.seg) && x.seg.length === 2 && plan && plan.path && x.pl === plan.path.length && x.seg[1] > x.seg[0]);
const legacyOf = plan => removedOf(plan).filter(x => !segOk(plan, x));
const segsOf = plan => removedOf(plan).filter(x => segOk(plan, x)).map(x => x.seg).sort((a, b) => a[0] - b[0]);
const inSeg = (segs, q) => { for(const g of segs) if(q >= g[0] - 1e-9 && q <= g[1] + 1e-9) return true; return false; };
// position on the path → coordinates
const posPt = (path, q) => { const j = Math.max(0, Math.min(path.length - 1, Math.floor(q))), f = q - j, a = path[j], b = path[Math.min(path.length - 1, j + 1)];
  return f > 0 && b[2] !== 1 ? [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] : [a[0], a[1]]; };
// per tracker sample (8 m steps): 1 = in a removed stretch. Cached per plan and its list of entries.
const MASK = new WeakMap();
export function removedMask(plan){
  const hit = MASK.get(plan); if(hit && hit.sk === plan.skipped && hit.pl === (plan.path || []).length) return hit.m;
  const nav = makeNav(plan), P = nav.posOf, m = new Uint8Array(P.length), segs = segsOf(plan), leg = legacyOf(plan);
  if(segs.length) for(let i = 0; i < P.length; i++) if(inSeg(segs, P[i])) m[i] = 1;
  if(leg.length){ const g = gridOf(leg.flatMap(x => x.pts)); for(let i = 0; i < P.length; i++) if(!m[i] && nearAny(g, posPt(nav.path, P[i]), 2)) m[i] = 1; }
  MASK.set(plan, { sk:plan.skipped, pl:(plan.path || []).length, m }); return m;
}
const anyRemoved = plan => removedOf(plan).length > 0;
// 01.12.2026: the other passes of the route over the same stretch (a dead end: in and back). A street taken out of the order is
// taken out in every pass – otherwise the way back stays on the map. Returns [q0, q1] ranges (positions on the path), not seg itself.
// Only runs of ≥ 3 samples (~16 m) along the stretch count: a street that only crosses it is not a second pass.
export function twinSegs(plan, seg){
  const nav = makeNav(plan), P = nav.posOf, path = nav.path, own = [];
  for(let i = 0; i < P.length; i++) if(P[i] >= seg[0] - 1e-9 && P[i] <= seg[1] + 1e-9) own.push(posPt(path, P[i]));
  own.push(posPt(path, seg[0]), posPt(path, seg[1])); if(own.length < 2) return [];
  const g = gridOf(own), ends = [posPt(path, seg[0]), posPt(path, seg[1])], out = [];
  const near = i => !(P[i] >= seg[0] - 1e-9 && P[i] <= seg[1] + 1e-9) && nearAny(g, posPt(path, P[i]), 4);
  // where on the edge around position q the point e lies (fraction 0…1 of that edge)
  const snap = (q, e, dirEnd) => { const j = Math.min(path.length - 2, Math.max(0, Math.floor(q === Math.floor(q) && dirEnd && q > 0 ? q - 1 : q))), a = path[j], b = path[j + 1];
    const kx = Math.cos(a[0] * Math.PI / 180), dx = (b[1] - a[1]) * kx, dy = b[0] - a[0], L = dx * dx + dy * dy; if(!L) return q;
    const t = Math.max(0, Math.min(1, (((e[1] - a[1]) * kx) * dx + (e[0] - a[0]) * dy) / L)); return j + t; };
  const d2 = (a, b) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * Math.cos(a[0] * Math.PI / 180));
  for(let i = 0; i < P.length; i++){
    if(!near(i)) continue;
    let e = i; while(e + 1 < P.length && near(e + 1) && path[Math.ceil(P[e + 1])][2] !== 1) e++;
    if(e - i + 1 >= 3){
      let q0 = P[i], q1 = P[e];
      // the ends: as far as the stretch goes (the next sample may be up to 8 m further)
      const a = posPt(path, q0), b = posPt(path, q1);
      const ea = ends.reduce((x, y) => d2(a, x) <= d2(a, y) ? x : y), eb = ends.reduce((x, y) => d2(b, x) <= d2(b, y) ? x : y);
      if(i > 0 && d2(a, ea) < 12){ const v = snap(P[i - 1], ea, false); if(v < q0) q0 = Math.max(P[i - 1], v); }
      if(e + 1 < P.length && d2(b, eb) < 12){ const v = snap(P[e + 1], eb, true); if(v > q1) q1 = Math.min(P[e + 1], v); }
      if(q1 - q0 > 1e-6) out.push([q0, q1]);
    }
    i = e;
  }
  return out;
}
// points of a stretch of the path (for the entry's pts: 8 m steps)
export function segPts(plan, seg){
  const nav = makeNav(plan), P = nav.posOf, out = [posPt(nav.path, seg[0])];
  for(let i = 0; i < P.length; i++) if(P[i] > seg[0] && P[i] < seg[1]) out.push(posPt(nav.path, P[i]));
  out.push(posPt(nav.path, seg[1])); return out;
}
// where a point of a drawn line lies on the path: vertices and tracker samples (other points – e.g. the middle of two samples – are unknown)
const POS = new WeakMap(), pk = q => q[0].toFixed(6) + ',' + q[1].toFixed(6);
function posIndex(plan){
  const hit = POS.get(plan); if(hit && hit.pl === plan.path.length) return hit.ix;
  const nav = makeNav(plan), ix = new Map(), add = (q, v) => { const k = pk(q); if(!ix.has(k)) ix.set(k, []); ix.get(k).push(v); };
  nav.path.forEach((q, i) => add(q, i)); nav.posOf.forEach(v => { if(v % 1) add(posPt(nav.path, v), v); });
  POS.set(plan, { pl:plan.path.length, ix }); return ix;
}
function gridOf(pts){ const g = new Map(); for(const q of pts){ const k = Math.floor(q[0] / RM_CELL) + ':' + Math.floor(q[1] / RM_CELL); if(!g.has(k)) g.set(k, []); g.get(k).push(q); } return g; }
const nearAny = (g, b, tol) => { const cy = Math.floor(b[0] / RM_CELL), cx = Math.floor(b[1] / RM_CELL), kx = Math.cos(b[0] * Math.PI / 180) * 111320;
  for(let dy = -2; dy <= 2; dy++) for(let dx = -3; dx <= 3; dx++){ const l = g.get((cy + dy) + ':' + (cx + dx)); if(l) for(const q of l) if(Math.hypot((q[0] - b[0]) * 111320, (q[1] - b[1]) * kx) <= tol) return true; }
  return false; };
// mailbox points of a plan without those along removed sections (same reach as the box counter: 30 m + building size)
export function keptBoxes(plan, extra){
  const boxes = (plan && plan.boxes) || [], pl = extra ? { path:plan.path, skipped:[...((plan && plan.skipped) || []), ...extra] } : plan;
  if(!anyRemoved(pl)) return boxes;
  const leg = legacyOf(pl), sg = removedOf(pl).filter(x => segOk(pl, x)), reach = b => 30 + Math.min(25, 4 * Math.sqrt(Math.max(1, b[2] || 1)));
  const gl = leg.length ? gridOf(leg.flatMap(x => x.pts)) : null, gs = sg.length ? gridOf(sg.flatMap(x => x.pts)) : null;
  let gk = null;
  if(gs){ const nav = makeNav(pl), m = removedMask(pl), kept = []; nav.posOf.forEach((v, i) => { if(!m[i]) kept.push(posPt(nav.path, v)); }); gk = gridOf(kept); }
  return boxes.filter(b => { const r = reach(b); if(gl && nearAny(gl, b, r)) return false; if(gs && nearAny(gs, b, r) && !nearAny(gk, b, r)) return false; return true; });
}
const lenOf = pts => { let m = 0; for(let i = 1; i < pts.length; i++){ const a = pts[i - 1], b = pts[i]; m += Math.hypot((b[0] - a[0]) * 111320, (b[1] - a[1]) * 111320 * Math.cos(a[0] * Math.PI / 180)); } return m; };
// 27.11.2026: which skipped entries belong to a checkpoint – by where they are, not by the tag "day.n"
// (the tags change when the days of a route are changed or joined). An entry belongs when its points cover
// at least half of the checkpoint's streets. pred: filter of the entries (e.g. only the admin's).
export function cpEntries(plan, c, pred){
  const verts = (c.runs || []).flat(), out = []; if(!verts.length) return out;
  ((plan && plan.skipped) || []).forEach((x, i) => {
    if(!x || !Array.isArray(x.pts) || x.pts.length < 2 || (pred && !pred(x))) return;
    if(segOk(plan, x) && c.q1 != null){ const ov = Math.min(x.seg[1], c.q1) - Math.max(x.seg[0], c.q0); if(ov > 0 && ov / (x.seg[1] - x.seg[0]) >= .5) out.push(i); return; }
    const g = gridOf(x.pts); let hit = 0; for(const v of verts) if(nearAny(g, v, 3)) hit++;
    if(hit / verts.length >= .5) out.push(i);
  });
  return out;
}
// 27.11.2026: removed sections are not drawn at all – cut them out of lines that are drawn (edges with both ends on a removed piece)
export function cutRemoved(runs, plan){
  if(!runs || !anyRemoved(plan)) return runs || [];
  const leg = legacyOf(plan), g = leg.length ? gridOf(leg.flatMap(x => x.pts)) : null, segs = segsOf(plan), ix = segs.length ? posIndex(plan) : null;
  // the part of the edge a→b (t from 0 to 1) that is NOT removed, by position on the path
  const keep = (a, b) => {
    if(!ix) return [[0, 1]];
    const A = ix.get(pk(a)), B = ix.get(pk(b)); if(!A || !B) return [[0, 1]];
    let pa = null, pb = null, best = Infinity;
    for(const x of A) for(const y of B){ const d = y - x; if(d > 0 && d <= 1.0001 && d < best){ best = d; pa = x; pb = y; } }
    if(pa == null) return [[0, 1]];
    let free = [[pa, pb]];
    for(const sg of segs){ const nx = []; for(const [u, v] of free){ if(sg[1] <= u || sg[0] >= v){ nx.push([u, v]); continue; } if(sg[0] > u) nx.push([u, sg[0]]); if(sg[1] < v) nx.push([sg[1], v]); } free = nx; }
    return free.filter(([u, v]) => v - u > 1e-6).map(([u, v]) => [(u - pa) / (pb - pa), (v - pa) / (pb - pa)]);
  };
  const lerp = (a, b, t) => t <= 0 ? a : t >= 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const out = [];
  for(const run of runs){ let cur = [];
    const flush = () => { if(cur.length > 1) out.push(cur); cur = []; };
    for(let i = 0; i < run.length; i++){
      if(!i){ cur.push(run[0]); continue; }
      const a = run[i - 1], b = run[i];
      if(g && nearAny(g, a, 2) && nearAny(g, b, 2)){ flush(); cur = [b]; continue; }   // older entries: by their points
      const k = keep(a, b);
      if(k.length === 1 && k[0][0] === 0 && k[0][1] === 1){ cur.push(b); continue; }
      k.forEach(([u, v], j) => { if(u > 0 || j){ flush(); cur = [lerp(a, b, u)]; } cur.push(lerp(a, b, v)); });
      if(!k.length || k[k.length - 1][1] < 1){ flush(); cur = [b]; }
    }
    flush();
  }
  return out;
}
export const removedLen = plan => removedOf(plan).reduce((s, x) => s + lenOf(x.pts), 0);
// progress of a route in % without its removed sections (the tracker counts them as walked)
export function effPct(tr, plan){
  // 01.12.2026: count only the route that is still in the order – removed sections are neither "to do" nor "done"
  // (before: done minus removed length, which left a few % for streets touching a removed piece, e.g. Hemmingen 2 % with 0 m walked)
  if(!tr || !tr.samples || !anyRemoved(plan)) return tr ? tr.pct() : 0;
  const m = removedMask(plan); let n = 0, d = 0;
  tr.samples.forEach((s, i) => { if(m[i]) return; n++; if(tr.isDone(i)) d++; });
  return n ? Math.round(100 * d / n) : 100;
}

// pieces of the route a distributor marked as not needed: they count as done everywhere (progress, guidance, checkpoints)
// withRemoved = false (admin maps): removed sections stay out – they are not walked and must not turn green (01.12.2026)
export function addSkips(tr, plan, withRemoved = true){
  if(!tr || !plan) return tr;
  let nav = null;
  for(const s of plan.skipped || []){
    if(!s || !Array.isArray(s.pts) || s.pts.length < 2 || (!withRemoved && s.removed)) continue;
    if(segOk(plan, s) && tr.markIdx){ nav = nav || makeNav(plan); const P = nav.posOf; let a = nav.sampleAt(s.seg[0]); if(P[a] < s.seg[0] - 1e-9) a++; tr.markIdx(a, nav.sampleAt(s.seg[1])); }
    else tr.addTrack(s.pts);
  }
  return tr;
}

// The street the walker is on goes on, but is not walked there yet: the open piece (≥ 3 samples, about 24 m, in a row) that lies straight
// along the route from where the walker is (up to 200 m away, no turn in between). Used to notice that somebody turns
// around before the end of a street: { d: metres to its beginning, near, far, dir:[x, y] unit vector near→far, seed, key }.
// samples = tracker.samples (8 m steps), isDone(i), ok(i): sample belongs to what is walked now (the working day)
export function openStraight(samples, isDone, ok, lat, lng){
  const kx = Math.cos(lat * RAD) * R * RAD, ky = R * RAD, n = samples.length;
  const vec = (a, b) => { const x = (b[1] - a[1]) * kx, y = (b[0] - a[0]) * ky, l = Math.hypot(x, y); return l > 0.3 ? [x / l, y / l, l] : null; };
  const step = (i, j) => j >= 0 && j < n && samples[Math.max(i, j)][2] !== 1 ? vec(samples[i], samples[j]) : null;
  let best = null;
  for(let i = 0; i < n; i++){
    const q = samples[i]; if(!isDone(i) || Math.abs(q[0] - lat) > 0.0003) continue;
    const dHere = Math.hypot((q[1] - lng) * kx, (q[0] - lat) * ky); if(dHere > 20) continue;
    for(const sg of [-1, 1]){
      const d0 = step(i, i + sg); if(!d0 || d0[2] > 12) continue;
      let j = i + sg, prev = i, guard = 0, fine = true;
      const straight = (a, b) => { const v = step(a, b); return v && v[2] <= 12 && v[0] * d0[0] + v[1] * d0[1] >= 0.77; };   // ≤ 40° off the direction it began with
      while(fine && guard++ < 25 && isDone(j)){ prev = j; j += sg; fine = straight(prev, j); }
      if(!fine || isDone(j) || !ok(j)) continue;
      let end = j, len = 1; while(len < 60 && straight(end, end + sg) && !isDone(end + sg) && ok(end + sg)){ end += sg; len++; }
      if(len < 3) continue;   // less than ~24 m: GPS, or the last house is reached
      const near = samples[j], far = samples[end], d = Math.hypot((near[1] - lng) * kx, (near[0] - lat) * ky);
      if(d > 200) continue;
      if(!best || d < best.d) best = { d, near, far, dir:[d0[0], d0[1]], seed:j, key:far[0].toFixed(5) + ',' + far[1].toFixed(5), len:len * 8 };
    }
  }
  return best;
}

// What is left of a route, in tidy pieces for the map. Every piece of street is drawn once (a street walked up and down is
// one line, not two on top of each other) and belongs to one group:
//   done   – walked (or handed in as not needed)
//   today  – open, belongs to the working day `cur`
//   missed – open and left behind: of an earlier day, or a short piece (≤ 480 m) between streets that are already done
//   later  – open, belongs to a later day
// Returns { done, today, missed, later } as lists of lines, and the open metres per group.
export function routePieces(plan, tracker, cur){
  const S = tracker.samples, n = S.length, nav = makeNav(plan), cls = new Uint8Array(n);   // 0 done · 1 later · 2 missed · 3 today
  cur = cur == null ? 0 : cur;
  const cont = i => i > 0 && S[i][2] !== 1 && hv(S[i - 1], S[i]) <= 12;
  for(let i = 0; i < n; i++){ if(tracker.isDone(i)) continue; const k = nav.dayAt(nav.posOf[i]); cls[i] = k < cur ? 2 : k > cur ? 1 : 3; }
  // holes of the day: open runs with walked street before and after
  for(let i = 0; i < n; i++){
    if(cls[i] !== 3) continue;
    let e = i; while(e + 1 < n && cls[e + 1] === 3 && cont(e + 1)) e++;
    // "walked" means 70 m of street on that side (9 samples) – a crossing the walker passed is marked too, but it does not
    // make the side street next to it a hole
    const wal = (x, sg) => { for(let g = 0; g < 9; g++){ const y = x + sg * g; if(y < 0 || y >= n || cls[y] !== 0 || (g && !cont(sg > 0 ? y : y + 1))) return false; } return true; };
    const before = i > 0 && cont(i) && wal(i - 1, -1), after = e + 1 < n && cont(e + 1) && wal(e + 1, 1), len = e - i + 1;
    if(before && after && len <= 60) for(let x = i; x <= e; x++) cls[x] = len <= 2 ? 0 : 2;   // one or two samples: GPS, not a missed piece
    i = e;
  }
  // every piece of street once: the group that matters most wins (today > missed > later > done)
  const key = (a, b) => { const x = ((a[0] + b[0]) / 2).toFixed(5) + ',' + ((a[1] + b[1]) / 2).toFixed(5); return x; };
  const top = new Map(), segC = i => Math.max(cls[i - 1], cls[i]) === 0 ? 0 : (cls[i] || cls[i - 1]);
  for(let i = 1; i < n; i++){ if(!cont(i)) continue; const k = key(S[i - 1], S[i]), c = segC(i); if(!top.has(k) || top.get(k) < c) top.set(k, c); }
  const out = [[], [], [], []], m = [0, 0, 0, 0], used = new Set(); let line = null, lc = -1;
  for(let i = 1; i < n; i++){
    const k = cont(i) ? key(S[i - 1], S[i]) : null, c = k == null ? -1 : top.get(k);
    if(k == null || used.has(k)){ line = null; lc = -1; continue; }
    used.add(k); m[c] += hv(S[i - 1], S[i]);
    if(line && lc === c) line.push([S[i][0], S[i][1]]); else { line = [[S[i - 1][0], S[i - 1][1]], [S[i][0], S[i][1]]]; lc = c; out[c].push(line); }
  }
  return { done:out[0], later:out[1], missed:out[2], today:out[3], m:{ done:m[0], later:m[1], missed:m[2], today:m[3] } };
}

/* ---------- replacement streets (a piece the distributor cannot walk) ---------- */
// The open piece of the route at the walker: the nearest open sample of the working day (≤ 60 m), grown both ways along
// neighbouring open samples while the direction stays about the same (one street, no turn > 50°), at most ~400 m.
// samples = tracker samples (8 m steps); isDone(i); ok(i) = sample belongs to the working day. → { pts, i0, i1 } or null
export function pieceAt(samples, isDone, ok, lat, lng){
  const open = i => i >= 0 && i < samples.length && !isDone(i) && ok(i);
  let best = -1, bd = 60;
  for(let i = 0; i < samples.length; i++){ const q = samples[i]; if(Math.abs(q[0] - lat) > 0.001 || !open(i)) continue; const d = hv([lat, lng], q); if(d < bd){ bd = d; best = i; } }
  if(best < 0) return null;
  const dirAt = (i, j) => bearing(samples[i], samples[j]);
  const grow = step => {
    let i = best, ref = null, n = 0;
    while(n < 25){
      const j = i + step; if(!open(j) || samples[step > 0 ? j : i][2] === 1 || hv(samples[i], samples[j]) > 20) break;
      const b = dirAt(Math.min(i, j), Math.max(i, j));
      if(ref == null && hv(samples[best], samples[j]) >= 15) ref = b;
      if(ref != null){ let d = b - ref; while(d > 180) d -= 360; while(d < -180) d += 360; if(Math.abs(d) > 50) break; }
      i = j; n++;
    }
    return i;
  };
  const i0 = grow(-1), i1 = grow(1);
  if(i1 - i0 < 1) return null;
  return { i0, i1, pts:samples.slice(i0, i1 + 1).map(q => [+q[0].toFixed(6), +q[1].toFixed(6)]) };
}
// mailboxes of the plan along a piece (boxes = [[lat, lng, n] …], within 30 m of the piece)
export function piecesBoxes(boxes, pts){
  if(!boxes || !pts.length) return 0;
  const la0 = Math.min(...pts.map(p => p[0])) - 0.0004, la1 = Math.max(...pts.map(p => p[0])) + 0.0004, lo0 = Math.min(...pts.map(p => p[1])) - 0.0006, lo1 = Math.max(...pts.map(p => p[1])) + 0.0006;
  let n = 0;
  for(const b of boxes){ if(b[0] < la0 || b[0] > la1 || b[1] < lo0 || b[1] > lo1) continue; if(pts.some(p => hv(p, b) <= 30)) n += b[2] || 1; }
  return n;
}
// which reserve streets replace the piece: nearest to the walker first (≤ 600 m), not the piece itself, until they hold
// about as many mailboxes as the piece. → indexes into reserve
export function pickReserve(reserve, piece, need, here){
  if(!reserve || !reserve.length || !(need > 0)) return [];
  const mid = r => r.p[Math.floor(r.p.length / 2)];
  const cand = reserve.map((r, i) => ({ i, r, d:Math.min(...r.p.map(q => hv(here, q))) }))
    .filter(c => c.r && c.r.p && c.r.p.length > 1 && c.d <= 600 && !piece.some(q => hv(q, mid(c.r)) < 20))
    .sort((a, b) => a.d - b.d);
  const out = []; let got = 0;
  for(const c of cand){ if(got >= need || out.length >= 30) break; out.push(c.i); got += c.r.mb || 0; }
  return out;
}
// the route with the reserve streets put in at the end of the working day (the guidance takes the nearest open street anyway).
// Each street is reached by a short "walk over" ([lat, lng, 1, 'r']: no street to deliver, not drawn as a bus/car trip);
// the day's last point is reached the same way afterwards. Days and turn steps after it are shifted.
export function insertDetour(plan, dayIdx, pieces){
  const path = plan.path, days = plan.days && plan.days.length ? plan.days : [{ i0:0, i1:Math.max(0, path.length - 1) }];
  const k = Math.max(0, Math.min(days.length - 1, dayIdx || 0)), at = days[k].i1;   // put in after the day's last point
  const ins = [];
  for(const pc of pieces) pc.forEach((q, j) => ins.push(j ? [q[0], q[1]] : [q[0], q[1], 1, 'r']));
  const last = path[at], back = [last[0], last[1], 1, 'r'];   // and back to it: the next day goes on from there as before
  const np = [...path.slice(0, at + 1), ...ins, back, ...path.slice(at + 1)], add = ins.length + 1;
  const nd = days.map((d, j) => j < k ? { ...d } : j === k ? { ...d, i1:d.i1 + add } : { ...d, i0:d.i0 + add, i1:d.i1 + add });
  const steps = (plan.steps || []).map(s => s[0] >= at ? [s[0] + add, ...s.slice(1)] : s.slice());
  return { path:np, days:nd, steps, added:add };
}
