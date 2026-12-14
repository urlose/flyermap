// Linnich (14.12.2026): the walk from one piece / village to the next along real roads (car network: roads that also go
// between villages without a footpath). Input: the jumps of plans 2 and 3; output: diag-out/linnich-walk.json.
import { mkdirSync, writeFileSync } from 'node:fs';
const S0 = [50.979014, 6.268058];
const J = {
  2: [[0,...S0,50.97778,6.271019],[3,50.97778,6.271019,50.977544,6.274478],[6,50.978372,6.274884,50.977235,6.27314],[14,50.979653,6.272789,50.98362,6.28106],[16,50.984225,6.281642,50.978011,6.268602],[19,50.978011,6.268602,50.972485,6.269546],[47,50.972708,6.270819,50.975065,6.268439],[54,50.975065,6.268439,50.977614,6.262916],[65,50.977614,6.262916,50.980975,6.268373],[68,50.980975,6.268373,50.982227,6.270994],[73,50.982227,6.270994,51.004929,6.24059],[224,51.004948,6.244124,51.002734,6.24859],[245,51.002734,6.24859,50.998368,6.25033],[307,50.999818,6.247276,50.997071,6.253349],[309,50.996494,6.253462,51.004929,6.24059],[315,51.006404,6.239706,51.006656,6.239552],[345,51.009803,6.235283,51.010293,6.231668],[380,51.013532,6.226,51.013664,6.225289],[387,51.013664,6.225289,51.010293,6.231668],[423,51.010596,6.228897,51.011186,6.227385],[436,51.011186,6.227385,51.004929,6.24059],[446,51.006404,6.239706,51.006656,6.239552],[698,51.001885,6.233232,50.959804,6.223257],[884,50.960701,6.220627,50.959133,6.221629],[912,50.960701,6.220627,50.960727,6.221089]],
  3: [[0,...S0,50.960321,6.263326],[7,50.958531,6.266461,50.960503,6.258095],[146,50.957187,6.256979,50.964141,6.275369],[151,50.963023,6.274755,50.963292,6.275928],[178,50.966334,6.277021,50.967164,6.273292],[208,50.966334,6.277021,50.967187,6.276263],[228,50.962546,6.273313,50.957376,6.287788],[304,50.955864,6.285298,50.955445,6.28498],[310,50.954416,6.284399,50.988556,6.308628],[312,50.988369,6.309503,50.987397,6.305827],[361,50.989833,6.312172,50.987901,6.316168],[375,50.98815,6.312541,50.986287,6.308093],[378,50.986287,6.308093,51.001455,6.280508]],
};
const all = Object.values(J).flat(), lat = all.flatMap(x => [x[1], x[3]]), lng = all.flatMap(x => [x[2], x[4]]);
const bb = [Math.min(...lat) - .01, Math.min(...lng) - .015, Math.max(...lat) + .01, Math.max(...lng) + .015].map(v => v.toFixed(4)).join(',');
// every road and path a person may walk on (no motorways)
const q = `[out:json][timeout:180];way["highway"](${bb});out geom;`;
let json = null, dbg = { bb };
for(let round = 0; round < 4 && !json; round++) for(const url of ['https://overpass-api.de/api/interpreter', 'https://overpass.openstreetmap.fr/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']){
  try{ const r = await fetch(url + '?data=' + encodeURIComponent(q), { headers:{ 'user-agent':'FlyerMap-diag/1.0 (github actions)' } }); const txt = await r.text(); dbg[url + ' ' + round] = r.status + ' ' + txt.length + ' ' + txt.slice(0, 160).replace(/\s+/g, ' ');
    if(r.ok){ try{ const j = JSON.parse(txt); if((j.elements || []).length){ json = j; break; } }catch{} } }catch(e){ dbg[url + ' ' + round] = String(e); }
  if(!json) await new Promise(r => setTimeout(r, 15000));
}
const hv = (a, b) => { const r = Math.PI / 180, x = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
const id = new Map(), pts = [], adj = [];
const node = (la, lo) => { const k = la.toFixed(7) + ',' + lo.toFixed(7); let i = id.get(k); if(i == null){ i = pts.length; id.set(k, i); pts.push([la, lo]); adj.push([]); } return i; };
const NOWALK = /^(motorway|motorway_link|trunk|trunk_link|construction|proposed|bus_guideway|raceway)$/;
for(const w of ((json && json.elements) || []).filter(w => !NOWALK.test(w.tags?.highway || '') && !/^(no|private)$/.test(w.tags?.access || '') && w.tags?.foot !== 'no')) for(let k = 1; k < (w.geometry || []).length; k++){
  const a = node(w.geometry[k - 1].lat, w.geometry[k - 1].lon), b = node(w.geometry[k].lat, w.geometry[k].lon); if(a === b) continue;
  const d = hv(pts[a], pts[b]); adj[a].push(b, d); adj[b].push(a, d); }
dbg.nodes = pts.length; console.log(dbg);
const near = p => { let bi = -1, bd = Infinity; for(let i = 0; i < pts.length; i++){ const d = hv(p, pts[i]); if(d < bd){ bd = d; bi = i; } } return [bi, bd]; };
const route = (a, b) => {
  if(hv(a, b) < 60 || !pts.length) return { m:hv(a, b), geom:[a, b], known:hv(a, b) < 60 };
  const [s, ds] = near(a), [t, dt] = near(b); if(ds > 300 || dt > 300) return { m:hv(a, b), geom:[a, b], known:false };
  const dist = new Float64Array(pts.length).fill(Infinity), par = new Int32Array(pts.length).fill(-1), done = new Uint8Array(pts.length); dist[s] = 0;
  const heap = [[0, s]]; const push = x => { heap.push(x); let i = heap.length - 1; while(i){ const p = (i - 1) >> 1; if(heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if(heap.length){ heap[0] = last; let i = 0; for(;;){ const l = 2 * i + 1, r = l + 1; let m = i; if(l < heap.length && heap[l][0] < heap[m][0]) m = l; if(r < heap.length && heap[r][0] < heap[m][0]) m = r; if(m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while(heap.length){ const [d, u] = pop(); if(done[u]) continue; done[u] = 1; if(u === t) break; const A = adj[u]; for(let k = 0; k < A.length; k += 2){ const v = A[k], nd = d + A[k + 1]; if(nd < dist[v]){ dist[v] = nd; par[v] = u; push([nd, v]); } } }
  if(!Number.isFinite(dist[t])) return { m:hv(a, b), geom:[a, b], known:false };
  const g = []; for(let k = t; k >= 0; k = par[k]) g.push(pts[k]); g.reverse();
  return { m:ds + dist[t] + dt, geom:[a, ...g, b], known:true };
};
const out = {};
for(const [plan, js] of Object.entries(J)){
  out[plan] = js.map(([i, a0, a1, b0, b1]) => { const r = route([a0, a1], [b0, b1]);
    console.log(plan, i, Math.round(r.m), 'm', r.known ? '' : '(straight)', r.geom.length, 'pts'); return { i, m:Math.round(r.m), known:r.known, geom:r.geom.map(p => [+(+p[0]).toFixed(6), +(+p[1]).toFixed(6)]) }; });
}
mkdirSync('diag-out', { recursive:true }); writeFileSync('diag-out/linnich-walk.json', JSON.stringify({ dbg, ...out }));
