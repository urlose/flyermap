// Smaller print run in a time-first order (18.11.2026). The full plan inside the circle comes first; when the admin enters
// fewer flyers, mailboxes are taken out place by place and the routes are planned again for what stays.
// Rules: circle (centre, radius) unchanged; the main town has priority; nearby places are kept whole, nearest first, the last
// one too (a little over the print run); farther places are left out. Inside a place cut only when it is far too big: the
// streets farthest from the start go first. Pure functions, tested in test/flyercap.mjs.
import { cellOf } from './zensus.js';

export const boxKey = b => (+b[0]).toFixed(6) + ',' + (+b[1]).toFixed(6);
const d2 = (a, b) => { const x = (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180), y = a[0] - b[0]; return x * x + y * y; };

// delivered mailboxes of a plan: one entry per building with its weight (route mailboxes spread over the route's boxes)
export function plannedBoxes(routes){
  const out = new Map();
  for(const r of routes || []){
    const bx = r.boxes || [], sum = bx.reduce((s, b) => s + (b[2] || 1), 0); if(!sum) continue;
    const f = (r.mailboxes || 0) / sum;
    for(const b of bx){ const k = boxKey(b), w = (b[2] || 1) * f, o = out.get(k); if(o) o.w += w; else out.set(k, { k, p:[+b[0], +b[1]], w }); }
  }
  return [...out.values()];
}

// census places [{id,name,cells,lat,lng}] -> which one each box belongs to; the place around the start is the main town
export function attribute(boxes, places, start){
  const cellMap = new Map(), [sa, sb] = cellOf(start[0], start[1]);
  let main = null, mainD = Infinity;
  for(const pl of places || []){
    for(let k = 0; k + 1 < (pl.cells || []).length; k += 2){
      const a = pl.cells[k], b = pl.cells[k + 1], dd = Math.max(Math.abs(a - sa), Math.abs(b - sb));
      if(dd < mainD){ mainD = dd; main = pl.id; }
      for(let x = -1; x <= 1; x++) for(let y = -1; y <= 1; y++){ const key = (a + x) + ',' + (b + y); if(!cellMap.has(key) || (x === 0 && y === 0)) cellMap.set(key, pl.id); }
    }
  }
  if(mainD > 5) main = null;   // no census place at the start: the start's surroundings are the main town
  const centres = (places || []).map(pl => ({ id:pl.id, p:[pl.lat, pl.lng] }));
  return boxes.map(bx => {
    const [a, b] = cellOf(bx.p[0], bx.p[1]); let id = cellMap.get(a + ',' + b);
    if(id == null){ let best = Infinity; for(const c of centres){ const v = d2(bx.p, c.p); if(v < best){ best = v; id = c.id; } } }
    // closer to the start than to any place centre beyond 1.5 km: main town
    if(id == null || (main == null && d2(bx.p, start) < 1.5e-4)) id = main ?? '_main';
    return { ...bx, place:id, main:id === (main ?? '_main') };
  });
}

// mailboxes per place -> how many each place keeps (01.12.2026, Asad): places are taken WHOLE, the main town first, then the
// nearby places nearest first; the place where the print run is reached is taken whole as well (a little more than ordered),
// places farther away are left out. Before: every place was cut down to a common level with a "presence" of 15 % – a village
// got one street (Linnich: Boslar, Gevenich). dist: id -> distance from the start (any unit, only the order counts).
// Only when the last place would overshoot by more than OVER of the print run, it is cut (its streets nearest to the start) –
// and only when that part is worth it (≥ 30 % of the place, ≥ 150 mailboxes); else it is left out and the next place is tried.
export const OVER = 0.15;
export function allocate(counts, target, dist){
  const ids = Object.keys(counts), total = ids.reduce((s, id) => s + counts[id].n, 0), quota = {};
  ids.forEach(id => quota[id] = counts[id].n);
  if(total <= Math.max(0, target)) return quota;
  ids.forEach(id => quota[id] = 0);
  let rest = Math.max(0, target);
  const mains = ids.filter(id => counts[id].main), others = ids.filter(id => !counts[id].main);
  for(const id of mains){ quota[id] = Math.min(counts[id].n, rest); rest -= quota[id]; }   // the main town as far as the print run goes
  const dd = id => dist && dist[id] != null ? dist[id] : 0;
  others.sort((a, b) => dd(a) - dd(b) || counts[b].n - counts[a].n);
  for(const id of others){
    if(rest <= 0.5) break;
    const n = counts[id].n;
    if(n <= rest + 0.5 || n - rest <= OVER * target){ quota[id] = n; rest -= n; }   // whole (the last one may go a little over)
    else if(rest >= Math.max(150, 0.3 * n)){ quota[id] = rest; rest = 0; }           // far too big: a real part of it (its streets nearest to the start)
    // else: only a street or two would be left for it – not worth the trip, the next (smaller) place may fit
  }
  return quota;
}

// which mailboxes stay: per place nearest to the start first; a house too big for the rest is skipped and the search goes on
export function chooseKeep(attributed, quota, start){
  const keep = new Set(), by = new Map();
  for(const b of attributed){ if(!by.has(b.place)) by.set(b.place, []); by.get(b.place).push(b); }
  for(const [id, list] of by){
    list.sort((a, b) => d2(a.p, start) - d2(b.p, start));
    const all = list.reduce((s, b) => s + b.w, 0); let left = quota[id] ?? 0;
    if(left >= all - 0.5){ list.forEach(b => keep.add(b.k)); continue; }   // the place keeps everything (weights are not whole numbers)
    for(const b of list){ if(b.w <= left + 0.25){ keep.add(b.k); left -= b.w; } }   // a house that does not fit is skipped; a smaller one farther on may still fit
  }
  return keep;
}

// the whole step: full plan routes + places + target -> keep set and the report per place
export function capPlan(routes, places, start, target){
  const boxes = attribute(plannedBoxes(routes), places, start), counts = {}, dist = {};
  for(const b of boxes){ (counts[b.place] = counts[b.place] || { n:0, main:b.main }).n += b.w; const v = d2(b.p, start); if(dist[b.place] == null || v < dist[b.place]) dist[b.place] = v; }   // a place is as near as its nearest house
  const quota = allocate(counts, target, dist), keep = chooseKeep(boxes, quota, start);
  // (01.12.2026) no trimming down to the exact print run any more: the last place is kept whole on purpose
  const report = Object.keys(counts).map(id => ({ id, main:counts[id].main, d:dist[id] ?? 0, full:Math.round(counts[id].n), keep:Math.round(boxes.filter(b => b.place === id && keep.has(b.k)).reduce((s, b) => s + b.w, 0)) }));
  return { keep, report, total:Math.round(boxes.reduce((s, b) => s + b.w, 0)), place:new Map(boxes.map(b => [b.k, b.place])) };
}

// graph limited to the kept mailboxes (edges keep their walking geometry; mailboxes scaled as in clipDeliveryGraph)
export function clipToKeep(g, keep){
  return { ...g, edges:g.edges.map(e => {
    if(!(e.mb > 0)) return e;
    const boxes = e.boxes || [], total = boxes.reduce((s, b) => s + (b[2] || 1), 0);
    if(!total) return { ...e, mb:0, boxes:[] };
    const kept = boxes.filter(b => keep.has(boxKey(b)));
    if(kept.length === boxes.length) return e;
    return { ...e, boxes:kept, mb:e.mb * kept.reduce((s, b) => s + (b[2] || 1), 0) / total };
  }) };
}
// streets that lost all their mailboxes: drawn grey on the map (what was taken out)
export function droppedStreets(g, keep, delivered){
  const out = [];
  for(const e of g.edges){
    const bx = e.boxes || []; if(!(e.mb > 0) || !bx.length) continue;
    if(bx.some(b => delivered.has(boxKey(b))) && !bx.some(b => keep.has(boxKey(b)))){
      const pts = e.coords?.length ? e.coords : [g.pts[e.a], g.pts[e.b]];
      out.push(pts.map(p => [+(+p[0]).toFixed(5), +(+p[1]).toFixed(5)]));
    }
  }
  return out;
}
