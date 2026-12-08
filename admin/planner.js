/* FlyerMap route planner
 * 1) streets inside a zone polygon from OpenStreetMap (Overpass)
 * 2) street graph (junction-to-junction edges)
 * 3) zone split into N parts (sectors around the start point, equal street length)
 * 4) per part: shortest walk covering every street once (Chinese-postman heuristic),
 *    starting and ending near the start point.
 * Works in the browser (window.Planner) and in Node (module.exports) for tests.
 */
(function(root){
  'use strict';
  const R = 6371000, RAD = Math.PI / 180;
  const NO_WAY = 'motorway|motorway_link|trunk|trunk_link|footway|cycleway|path|steps|bridleway|construction|proposed|raceway|corridor|elevator|platform|bus_stop|track|bus_guideway|escape|rest_area|services';
  // ordered by measured speed (30.10.2026: .fr and overpass-api.de answer, mail.ru often 504, private.coffee / kumi time out)
  // (private.coffee / kumi were dropped: they only ever timed out, which kept a failing round open for minutes)
  const OVERPASS = ['https://overpass.openstreetmap.fr/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
  const WORK_HOURS = 7;            // 8 h shift minus 1 h unpaid break
  const WALK_KMH = 3.2;            // effective walking speed while distributing (with a bag of flyers) – calibrated to ≈ 2 000 flyers per 7 h shift in practice
  // way to a village counts 3x its length: out and back, plus the extra loops when the work is split between workers and days
  const TRANSIT_W = 3;
  // compact work area: every mailbox costs this many extra metres per km of walking distance from the start, so nearby
  // villages come before richer ones far away (otherwise the plan sends people kilometres out for a slightly denser street)
  const DIST_MB = 8;
  const BOX_SEC = 2;               // handling time per mailbox (seconds; 5 → 2 on 05.12.2026, Asad)
  // pace of the order: metres per 30 minutes (the order's quota) gives the walking time; the time per mailbox comes on top.
  // Without a quota (setPace not called) the default walking speed is used.
  let PACE_M30 = 0;
  function setPace(m30){ PACE_M30 = m30 > 0 ? +m30 : 0; }
  const walkMin = (len, mb) => (PACE_M30 ? len / PACE_M30 * 30 : len / 1000 / WALK_KMH * 60) + (mb || 0) * BOX_SEC / 60;   // walking (quota) + putting flyers into the mailboxes

  function dist(a, b){
    const x = Math.sin((b[0]-a[0])*RAD/2)**2 + Math.cos(a[0]*RAD)*Math.cos(b[0]*RAD)*Math.sin((b[1]-a[1])*RAD/2)**2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function inPoly(p, poly){
    let inside = false;
    for(let i = 0, j = poly.length - 1; i < poly.length; j = i++){
      const [yi, xi] = poly[i], [yj, xj] = poly[j];
      if(((yi > p[0]) !== (yj > p[0])) && (p[1] < (xj - xi) * (p[0] - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function lineLen(c){ let s = 0; for(let i = 1; i < c.length; i++) s += dist(c[i-1], c[i]); return s; }

  /* ---------- 1. Overpass ---------- */
  // Public Overpass servers are often busy: start the first mirror at once, the next one after 10 s
  // (or immediately if one fails) and take whichever answers first. When every mirror refuses (overloaded: 429 / 502 / 504),
  // wait and try again with growing pauses (4 s, 8 s, 16 s …) for up to about four minutes.
  async function overpass(q, fetchImpl, timeoutMs, stale){
    const t0 = Date.now(); let wait = 4000;
    for(;;){
      try{ return await overpassRound(q, fetchImpl, timeoutMs); }
      catch(e){
        if(Date.now() - t0 > 240000 || (stale && stale())) throw e;
        await new Promise(r => setTimeout(r, wait)); wait = Math.min(30000, wait * 2);
        if(stale && stale()) throw new Error('stale');
      }
    }
  }
  function overpassRound(q, fetchImpl, timeoutMs){
    const f = fetchImpl || fetch, total = timeoutMs || 60000;
    return new Promise((resolve, reject) => {
      let done = false, failed = 0, next = 0, lastErr; const ctrls = [], timers = [];
      const finish = (fn, v) => { if(done) return; done = true; timers.forEach(clearTimeout); ctrls.forEach(c => { try{ c.abort(); }catch{} }); fn(v); };
      const launch = () => {
        if(done || next >= OVERPASS.length) return;
        const url = OVERPASS[next++];
        if(next < OVERPASS.length) timers.push(setTimeout(launch, 10000));
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null; if(ctrl) ctrls.push(ctrl);
        const tm = ctrl ? setTimeout(() => ctrl.abort(), total) : null; if(tm) timers.push(tm);
        (async () => {
          try{
            const r = await f(url, { method:'POST', headers:{ 'Content-Type':'application/x-www-form-urlencoded' }, body:'data=' + encodeURIComponent(q), signal: ctrl && ctrl.signal });
            if(!r.ok) throw new Error('overpass ' + r.status);
            const j = await r.json();
            if(j && j.remark && /runtime error|out of memory|timed out/i.test(j.remark)) throw new Error('overpass ' + j.remark);   // busy server answers 200 with a partial result
            finish(resolve, j);
          }catch(e){ lastErr = e; failed++; if(failed >= OVERPASS.length) finish(reject, lastErr || new Error('overpass')); else launch(); }
        })();
      };
      launch();
    });
  }
  // every road a person can walk along between houses (village lanes are often mapped as "service" or "unclassified");
  // not motorways, paths/tracks, or parking aisles and private driveways
  const HW_FILTER = `["highway"]["highway"!~"^(${NO_WAY})$"]["service"!~"^(parking_aisle|driveway|drive-through|emergency_access)$"]["access"!~"^(private|no)$"]["foot"!~"^(no|private)$"]["motorroad"!="yes"]`;
  async function fetchStreets(poly, fetchImpl){
    const ps = poly.map(p => p[0].toFixed(6) + ' ' + p[1].toFixed(6)).join(' ');
    return overpass(`[out:json][timeout:110];way${HW_FILTER}(poly:"${ps}");out body;>;out skel qt;`, fetchImpl, 110000);
  }
  // the centre is rounded to ~100 m so that repeated plans for the same place hit the server-side cache
  const rc = c => [Math.round(c[0] * 1000) / 1000, Math.round(c[1] * 1000) / 1000];
  // bounding-box filters use the index and are far faster on busy Overpass servers than "around" (which checks every node)
  const bbox = (c, r) => { const k = rc(c), dLat = r / 111320, dLng = r / (111320 * Math.cos(k[0] * RAD)); return [k[0] - dLat, k[1] - dLng, k[0] + dLat, k[1] + dLng].map(v => v.toFixed(5)).join(','); };
  const qStreets = (c, r) => `[out:json][timeout:110];way${HW_FILTER}(${bbox(c, r)});out body;>;out skel qt;`;
  // houses only need a centre point, everything else a footprint; garages, sheds etc. are not loaded at all
  const qBuildings = (c, r) => { const bb = bbox(c, r); return `[out:json][timeout:110];way["building"~"^(${HOUSE_B})$"](${bb})->.h;way["building"]["building"!~"^(${HOUSE_B}|${NO_B})$"](${bb})->.o;.h out center tags;.o out geom tags;`; };
  async function fetchStreetsAround(c, r, fetchImpl){ return overpass(qStreets(c, r), fetchImpl, 110000); }
  async function fetchBuildings(c, r, fetchImpl){ return overpass(qBuildings(c, r), fetchImpl, 110000); }

  /* ---------- map tiles: the area is loaded as fixed squares (about 3.3 × 3 km) ----------
     Every square is one small Overpass request (about 2 s), is stored in the shared cache in a compact form and is reused for
     every start point nearby. Growing the area only loads the new squares around it. */
  const TILE_LAT = 0.03, TILE_LNG = 0.045, TILE_V = 'fm3';
  const tileKey = (i, j) => i + ':' + j;
  function tilesFor(c, r){
    const dLat = r / 111320, dLng = r / (111320 * Math.cos(c[0] * RAD)), out = [];
    const i0 = Math.floor((c[0] - dLat) / TILE_LAT), i1 = Math.floor((c[0] + dLat) / TILE_LAT);
    const j0 = Math.floor((c[1] - dLng) / TILE_LNG), j1 = Math.floor((c[1] + dLng) / TILE_LNG);
    for(let i = i0; i <= i1; i++) for(let j = j0; j <= j1; j++) out.push(tileKey(i, j));
    // nearest squares first, so the progress counts outwards from the start
    const mid = k => { const [i, j] = k.split(':').map(Number); return Math.hypot((i + 0.5) * TILE_LAT - c[0], ((j + 0.5) * TILE_LNG - c[1]) * Math.cos(c[0] * RAD)); };
    return out.sort((a, b) => mid(a) - mid(b));
  }
  function qTile(k){
    const [i, j] = k.split(':').map(Number), bb = [i * TILE_LAT, j * TILE_LNG, (i + 1) * TILE_LAT, (j + 1) * TILE_LNG].map(v => v.toFixed(4)).join(',');
    return `[out:json][timeout:90];way${HW_FILTER}(${bb});out body qt;>;out skel qt;way["building"~"^(${HOUSE_B})$"](${bb});out center tags qt;way["building"]["building"!~"^(${HOUSE_B}|${NO_B})$"](${bb});out geom tags qt;/*${TILE_V}*/`;
  }
  const r6 = v => Math.round(v * 1e6) / 1e6;
  // only what the planner needs: street nodes, street ways (id, name, node ids), houses with their estimated mailboxes
  // = build.py fast_no_sidewalk: country road at 70 km/h or more without a sidewalk is not walked (safety)
  function fastNoWalk(g){
    if(!/^(primary|secondary|tertiary)(_link)?$/.test(g.highway || '')) return false;
    const v = String(g.maxspeed || '').trim().toLowerCase(), sp = /^(de:rural|de:motorway|none)$/.test(v) ? 100 : /^(de:urban|walk|de:living_street)$/.test(v) ? 50 : parseInt(v, 10);
    if(!(sp >= 70)) return false;
    return !['sidewalk', 'sidewalk:both', 'sidewalk:left', 'sidewalk:right'].some(k => /^(yes|both|left|right|separate)$/.test(g[k] || ''));
  }
  function compactTile(osm){
    const n = [], w = [], b = [];
    for(const e of (osm && osm.elements) || []){
      if(e.type === 'node') n.push(e.id, r6(e.lat), r6(e.lon));
      else if(e.type === 'way' && e.nodes && e.tags && e.tags.highway){ if(!fastNoWalk(e.tags)) w.push([e.id, e.tags.name || e.tags.ref || '', e.nodes]); }
      else if(e.type === 'way'){ const x = parseBuildings({ elements:[e] })[0]; if(x) b.push([e.id, r6(x.lat), r6(x.lng), x.n]); }
    }
    return { v:TILE_V, elements:[], n, w, b };
  }
  // own squares (tools/tiles/build.py, format fm4) are delta-encoded: back to the fm3 shape used here
  function decodeTile(t){
    if(!t || t.v !== 'fm4') return t;
    const n = [], w = [], b = []; let id = 0, la = 0, lo = 0;
    for(let i = 0; i < t.n.length; i += 3){ id += t.n[i]; la += t.n[i + 1]; lo += t.n[i + 2]; n.push(id, la / 1e6, lo / 1e6); }
    let wid = 0;
    for(const x of t.w){ wid += x[0]; let nid = 0; w.push([wid, x[1], x[2].map(d => (nid += d))]); }
    la = 0; lo = 0;
    for(let i = 0; i < t.b.length; i += 3){ la += t.b[i]; lo += t.b[i + 1]; b.push([0, la / 1e6, lo / 1e6, t.b[i + 2]]); }
    return { v:'fm4', elements:[], n, w, b };
  }
  // several tiles → one Overpass-like street answer + one building list (ways and houses on a border appear only once;
  // houses are matched by position, so own squares and Overpass squares can be mixed)
  function mergeTiles(list){
    const nodes = new Map(), ways = new Map(), bs = new Map();
    for(const t of list){
      if(!t) continue;
      for(let i = 0; i < t.n.length; i += 3) nodes.set(t.n[i], [t.n[i + 1], t.n[i + 2]]);
      for(const x of t.w) ways.set(x[0], x);
      for(const x of t.b) bs.set(x[1] + ',' + x[2], x);
    }
    const elements = [];
    for(const [id, p] of nodes) elements.push({ type:'node', id, lat:p[0], lon:p[1] });
    for(const [id, x] of ways) elements.push({ type:'way', id, nodes:x[2], tags:x[1] ? { name:x[1] } : {} });
    return { osm:{ elements }, buildings:[...bs.values()].map(x => ({ lat:x[1], lng:x[2], n:x[3] })) };
  }
  const TILES_URL = 'https://xobrvfkwqessbkdwiavu.supabase.co/storage/v1/object/public/tiles/v4/';
  let tileStamp = '';   // build time of the map squares: a new build gets new URLs, so no stale copy from the cache
  function setTileStamp(s){ tileStamp = s ? '?b=' + encodeURIComponent(s) : ''; }
  async function fetchOwnTile(base, k, f){
    const r = await f(base + k.replace(':', '_') + '.json.gz' + tileStamp);
    if(!r.ok) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    let text;
    if(buf[0] === 0x1f && buf[1] === 0x8b){   // gzip file (some servers already unpack it on the way)
      if(typeof DecompressionStream === 'undefined') return null;
      text = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    }else text = new TextDecoder().decode(buf);
    const t = decodeTile(JSON.parse(text));
    return t && t.v === 'fm4' && Array.isArray(t.n) ? t : null;
  }
  // fills `store` (tile key → compact tile) for all keys: shared cache first, then Overpass, two squares at a time
  async function fetchTiles(keys, store, opt){
    const miss = keys.filter(k => !store.has(k)), total = keys.length;
    const report = () => opt.progress && opt.progress(keys.filter(k => store.has(k)).length, total);
    if(!miss.length) return;
    // 1. own squares for Germany (static files, rebuilt monthly); missing file = square not covered → cache / Overpass
    const base = opt.tilesUrl === undefined ? (opt.fetchImpl ? null : TILES_URL) : opt.tilesUrl, tf = opt.tileFetch || (typeof fetch !== 'undefined' ? fetch : null);
    if(base && tf){
      let next = 0;
      const lane = async () => {
        while(next < miss.length){
          const k = miss[next++];
          try{ const t = await fetchOwnTile(base, k, tf); if(t){ store.set(k, t); report(); } }catch(e){ /* not covered or offline */ }
        }
      };
      await Promise.all([lane(), lane(), lane(), lane()]);
      if(miss.every(k => store.has(k))) return;
    }
    if(opt.cache){
      const left = miss.filter(k => !store.has(k)), chunks = []; for(let i = 0; i < left.length; i += 3) chunks.push(left.slice(i, i + 3));   // the cache function takes up to 3 per call
      await Promise.all(chunks.map(async ch => {
        try{ const hit = await opt.cache.get(ch.map(qTile)); (hit || []).forEach((x, i) => { if(x && x.v === TILE_V && Array.isArray(x.n)) store.set(ch[i], x); }); }catch(e){ /* cache is optional */ }
      }));
    }
    const todo = miss.filter(k => !store.has(k)); report();
    let next = 0;
    const lane = async () => {
      while(next < todo.length){
        if(opt.stale && opt.stale()) throw new Error('stale');
        const k = todo[next++], q = qTile(k);
        const t = compactTile(await overpass(q, opt.fetchImpl, 90000, opt.stale));
        store.set(k, t); report();
        if(opt.cache) Promise.resolve(opt.cache.put([{ q, payload:t }])).catch(() => {});
      }
    };
    await Promise.all([lane(), lane()]);
  }

  function buildGraph(osm, poly){
    const nodes = new Map();
    for(const e of osm.elements) if(e.type === 'node') nodes.set(e.id, [e.lat, e.lon]);
    // node-level segments inside the zone
    const segs = [], deg = new Map(), adjSeg = new Map();
    const addAdj = (n, i) => { if(!adjSeg.has(n)) adjSeg.set(n, []); adjSeg.get(n).push(i); deg.set(n, (deg.get(n) || 0) + 1); };
    for(const w of osm.elements){
      if(w.type !== 'way' || !w.nodes) continue;
      const name = (w.tags && (w.tags.name || w.tags.ref)) || '';
      for(let i = 1; i < w.nodes.length; i++){
        const u = w.nodes[i-1], v = w.nodes[i], a = nodes.get(u), b = nodes.get(v);
        if(!a || !b || u === v) continue;
        if(poly && !inPoly([(a[0]+b[0])/2, (a[1]+b[1])/2], poly)) continue;
        const id = segs.length; segs.push({ u, v, name, used:false });
        addAdj(u, id); addAdj(v, id);
      }
    }
    // compress chains of degree-2 nodes into junction-to-junction edges
    const jIndex = new Map(), pts = [];
    const jid = n => { if(!jIndex.has(n)){ jIndex.set(n, pts.length); pts.push(nodes.get(n)); } return jIndex.get(n); };
    const edges = [];
    const walk = (start, firstSeg) => {
      const coords = [nodes.get(start)]; let cur = start, sid = firstSeg, name = segs[firstSeg].name;
      while(true){
        const s = segs[sid]; s.used = true;
        const nxt = s.u === cur ? s.v : s.u;
        coords.push(nodes.get(nxt)); if(!name && s.name) name = s.name;
        cur = nxt;
        if(deg.get(cur) !== 2 || cur === start) break;
        const ns = adjSeg.get(cur).find(i => !segs[i].used);
        if(ns === undefined) break;
        sid = ns;
      }
      if(cur === start && coords.length < 3) return;  // degenerate loop
      edges.push({ a:jid(start), b:jid(cur), coords, len:lineLen(coords), name });
    };
    for(const [n, d] of deg) if(d !== 2) for(const sid of adjSeg.get(n)) if(!segs[sid].used) walk(n, sid);
    for(let i = 0; i < segs.length; i++) if(!segs[i].used) walk(segs[i].u, i);   // isolated loops
    return finishGraph(pts, edges);
  }
  function finishGraph(pts, edges){
    const adj = pts.map(() => []);
    edges.forEach((e, i) => { adj[e.a].push({ e:i, to:e.b }); if(e.a !== e.b) adj[e.b].push({ e:i, to:e.a }); });
    return { pts, edges, adj };
  }
  // keep only the largest connected part (by street length) so every part is reachable on foot
  // near (optional, the start point): keep the network the start lies in, not simply the largest one – a town cut off
  // from a bigger neighbour by roads without a footway (e.g. Leipheim next to Günzburg) must not be thrown away with its start.
  // The start's network counts when it is within 500 m of the start and has at least 2 km of streets.
  function largestComponent(g, near){
    const comp = new Array(g.pts.length).fill(-1); let c = 0; const len = [];
    for(let s = 0; s < g.pts.length; s++){
      if(comp[s] !== -1 || !g.adj[s].length) continue;
      const st = [s]; comp[s] = c; len[c] = 0;
      while(st.length){ const v = st.pop(); for(const { e, to } of g.adj[v]){ if(comp[to] === -1){ comp[to] = c; st.push(to); } } }
      c++;
    }
    g.edges.forEach(e => { len[comp[e.a]] += e.len; });
    let best = 0; for(let i = 1; i < c; i++) if(len[i] > len[best]) best = i;
    if(near){
      let nv = -1, nd = 500; for(let v = 0; v < g.pts.length; v++){ if(comp[v] < 0) continue; const d = dist(near, g.pts[v]); if(d < nd){ nd = d; nv = v; } }
      if(nv >= 0 && len[comp[nv]] >= 2000) best = comp[nv];
    }
    const map = new Map(), pts = [], edges = [];
    const nid = v => { if(!map.has(v)){ map.set(v, pts.length); pts.push(g.pts[v]); } return map.get(v); };
    let dropped = 0;
    for(const e of g.edges){ if(comp[e.a] === best) edges.push({ ...e, a:nid(e.a), b:nid(e.b) }); else dropped += e.len; }
    const out = finishGraph(pts, edges); out.dropped_m = dropped; return out;
  }

  /* ---------- shortest paths ---------- */
  class Heap {
    constructor(){ this.a = []; }
    push(k, v){ const a = this.a; a.push([k, v]); let i = a.length - 1; while(i){ const p = (i-1) >> 1; if(a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
    pop(){ const a = this.a, top = a[0], last = a.pop(); if(a.length){ a[0] = last; let i = 0; for(;;){ const l = 2*i+1, r = l+1; let m = i; if(l < a.length && a[l][0] < a[m][0]) m = l; if(r < a.length && a[r][0] < a[m][0]) m = r; if(m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
    get size(){ return this.a.length; }
  }
  // from any source until isTarget(v) → list of edge ids along the path (source → target)
  function shortestTo(g, sources, isTarget, maxMeters = Infinity){
    const d = new Float64Array(g.pts.length).fill(Infinity), pe = new Int32Array(g.pts.length).fill(-1), pv = new Int32Array(g.pts.length).fill(-1);
    const h = new Heap();
    for(const s of sources){ d[s] = 0; h.push(0, s); }
    while(h.size){
      const [k, v] = h.pop(); if(k > d[v]) continue;
      if(k > maxMeters) break;
      if(isTarget(v)){
        const path = []; let x = v; while(pe[x] !== -1){ path.push(pe[x]); x = pv[x]; } return { target:v, edges:path.reverse() };
      }
      for(const { e, to } of g.adj[v]){ const nd = k + g.edges[e].len; if(nd < d[to]){ d[to] = nd; pe[to] = e; pv[to] = v; h.push(nd, to); } }
    }
    return null;
  }

  function walkingTransfers(g, maxMeters){
    const attached = g.pts.map((_, i) => i).filter(i => g.adj[i].length);
    const snaps = new Map();
    const snap = p => {
      const key = p.join(',');
      if(!snaps.has(key)) snaps.set(key, nearestNode(g, p, attached));
      return snaps.get(key);
    };
    return (a, b) => {
      if(dist(a, b) > maxMeters) return null;
      const from = snap(a), to = snap(b);
      if(from < 0 || to < 0) return null;
      const first = dist(a, g.pts[from]), last = dist(b, g.pts[to]);
      if(first > 65 || last > 65 || first + last > maxMeters) return null;
      const match = shortestTo(g, [from], v => v === to, maxMeters - first - last);
      if(!match) return null;
      let v = from, length = first + last;
      const geom = [a, g.pts[from]];
      for(const i of match.edges){
        const edge = g.edges[i], forward = edge.a === v;
        geom.push(...(forward ? edge.coords.slice(1) : edge.coords.slice(0, -1).reverse()));
        v = forward ? edge.b : edge.a;
        length += edge.len;
      }
      geom.push(b);
      return { min:Math.round(walkMin(length, 0) * 10) / 10, km:length / 1000, geom, known:true, walk:true };
    };
  }

  function sssp(g, src){
    const d = new Float64Array(g.pts.length).fill(Infinity), pe = new Int32Array(g.pts.length).fill(-1), pv = new Int32Array(g.pts.length).fill(-1);
    const h = new Heap(); d[src] = 0; h.push(0, src);
    while(h.size){ const [k, v] = h.pop(); if(k > d[v]) continue; for(const { e, to } of g.adj[v]){ const nd = k + g.edges[e].len; if(nd < d[to]){ d[to] = nd; pe[to] = e; pv[to] = v; h.push(nd, to); } } }
    return { d, pe, pv };
  }
  // A drive plan tests many street selections on the same walking graph. Their
  // mailbox weights change, but the shortest paths depend only on the topology
  // and edge lengths. Keep the most recently used trees for this plan only.
  function walkingTreeCache(maxBytes = 64 * 1024 * 1024){
    const byGraph = new WeakMap(), recent = new Set();
    let bytes = 0;
    return (g, src) => {
      let bySource = byGraph.get(g.adj);
      if(!bySource){ bySource = new Map(); byGraph.set(g.adj, bySource); }
      let entry = bySource.get(src);
      if(entry){ recent.delete(entry); recent.add(entry); return entry.tree; }
      const tree = sssp(g, src);
      const size = tree.d.byteLength + tree.pe.byteLength + tree.pv.byteLength;
      if(size > maxBytes) return tree;
      while(bytes + size > maxBytes){
        const oldest = recent.values().next().value;
        recent.delete(oldest);
        oldest.bySource.delete(oldest.src);
        bytes -= oldest.size;
      }
      entry = { src, tree, size, bySource };
      bySource.set(src, entry);
      recent.add(entry);
      bytes += size;
      return tree;
    };
  }
  // metres walked WITHOUT mailboxes on the cheapest way from the start into an area: streets with flyers on the way cost
  // nothing (they are worth walking), empty roads count. Big value → better take the bus to that place.
  function emptyGap(g, start, poly){
    const nodes = g.pts.map((_, i) => i).filter(i => g.adj[i].length); if(!nodes.length) return Infinity;
    const target = new Uint8Array(g.pts.length); let any = false;
    for(const i of nodes) if(inPoly(g.pts[i], poly)){ target[i] = 1; any = true; }
    if(!any) return Infinity;
    const src = nearestNode(g, start, nodes), d = new Float64Array(g.pts.length).fill(Infinity), h = new Heap(); d[src] = 0; h.push(0, src);
    while(h.size){
      const [k, v] = h.pop(); if(k > d[v]) continue; if(target[v]) return Math.round(k);
      for(const { e, to } of g.adj[v]){ const E = g.edges[e], c = (E.mb || 0) * 60 >= E.len ? 0 : E.len, nd = k + c; if(nd < d[to]){ d[to] = nd; h.push(nd, to); } }
    }
    return Infinity;
  }
  // where to begin in a far place: the street point closest to `from` (the main town) that has enough mailboxes around it
  // (about 300 m); if no spot is dense enough, the densest one. zone: borders of the place (optional)
  function denseEntry(g, from, zone, need){
    if(!g || !g.pts || !g.edges || !g.adj) return null;
    const cy = 0.0027, cx = cy / Math.max(0.2, Math.cos((from[0] || 51) * RAD)), key = (i, j) => i + ':' + j, cells = new Map();
    for(const e of g.edges){ if(!(e.mb > 0)) continue; const p = g.pts[e.a]; if(zone && zone.length > 2 && !inPoly(p, zone)) continue; const k = key(Math.floor(p[0] / cy), Math.floor(p[1] / cx)); cells.set(k, (cells.get(k) || 0) + e.mb); }
    const around = p => { const i = Math.floor(p[0] / cy), j = Math.floor(p[1] / cx); let s = 0; for(let a = -1; a <= 1; a++) for(let b = -1; b <= 1; b++) s += cells.get(key(i + a, j + b)) || 0; return s; };
    let best = null, dense = null;
    for(let v = 0; v < g.pts.length; v++){
      if(!g.adj[v] || !g.adj[v].length) continue; const p = g.pts[v]; if(zone && zone.length > 2 && !inPoly(p, zone)) continue;
      const mb = around(p), dd = dist(p, from);
      if(mb >= need && (!best || dd < best.dd)) best = { p, dd };
      if(!dense || mb > dense.mb) dense = { p, mb };
    }
    return (best || dense || {}).p || null;
  }
  function pathFrom(tree, target){ const out = []; let x = target; while(tree.pe[x] !== -1){ out.push(tree.pe[x]); x = tree.pv[x]; } return out.reverse(); }

  /* ---------- 3. split ---------- */
  function partition(g, start, n, ids, weight){
    const cosLat = Math.cos(start[0] * RAD);
    const list = ids || g.edges.map((e, i) => i), wf = weight || (e => e.len);
    const items = list.map(i => {
      const e = g.edges[i], m = e.coords[Math.floor(e.coords.length / 2)];
      return { i, len:wf(e), ang:Math.atan2(m[0] - start[0], (m[1] - start[1]) * cosLat) };
    }).sort((x, y) => x.ang - y.ang);
    if(n <= 1 || !items.length) return [items.map(x => x.i)];
    // rotate so the first cut falls into the widest empty angle
    let gapAt = 0, gap = -1;
    for(let k = 0; k < items.length; k++){
      const a = items[k].ang, b = k + 1 < items.length ? items[k+1].ang : items[0].ang + 2 * Math.PI;
      if(b - a > gap){ gap = b - a; gapAt = k + 1; }
    }
    const rot = items.slice(gapAt).concat(items.slice(0, gapAt));
    const total = rot.reduce((s, x) => s + x.len, 0), parts = Array.from({ length:n }, () => []);
    let cum = 0;
    for(const x of rot){ const p = Math.min(n - 1, Math.floor((cum + x.len / 2) / total * n)); parts[p].push(x.i); cum += x.len; }
    return parts;
  }

  /* ---------- 3b. keep every worker's area in one piece ---------- */
  // street pieces of one part that hang together (share a junction)
  function pieces(g, ids){
    const set = new Set(ids), seen = new Set(), out = [];
    for(const i of ids){
      if(seen.has(i)) continue;
      const st = [i], c = []; seen.add(i);
      while(st.length){ const e = st.pop(); c.push(e); for(const v of [g.edges[e].a, g.edges[e].b]) for(const { e:f } of g.adj[v]) if(set.has(f) && !seen.has(f)){ seen.add(f); st.push(f); } }
      out.push(c);
    }
    return out;
  }
  // which parts use a junction (junction → Map(part → number of street ends))
  function owners(g, parts){
    const own = new Map();
    parts.forEach((p, k) => { for(const e of p) for(const v of [g.edges[e].a, g.edges[e].b]){ let m = own.get(v); if(!m) own.set(v, m = new Map()); m.set(k, (m.get(k) || 0) + 1); } });
    return own;
  }
  // A sector cut around the start often leaves a few streets of a far village to one worker while a neighbour walks the rest of
  // that village: the worker has to walk all the way there for a handful of mailboxes. Such detached bits go to the neighbour
  // whose area they touch most. Big second areas (more than 30 % of the part) stay: those are planned on purpose.
  function tidyParts(g, parts){
    parts = parts.map(p => p.slice());
    const lenOf = c => c.reduce((s, e) => s + g.edges[e].len, 0);
    for(let round = 0; round < 20; round++){
      let moved = false;
      for(let k = 0; k < parts.length; k++){
        const ps = pieces(g, parts[k]); if(ps.length < 2) continue;
        ps.sort((a, b) => lenOf(b) - lenOf(a));
        const own = owners(g, parts), keep = ps[0].slice(), all = lenOf(parts[k]);
        for(const c of ps.slice(1)){
          if(lenOf(c) > 0.3 * all){ for(const e of c) keep.push(e); continue; }   // a real second area of this worker, not a stray bit
          const touch = new Map();
          for(const e of c) for(const v of [g.edges[e].a, g.edges[e].b]){ const m = own.get(v); if(m) for(const [q, cnt] of m) if(q !== k) touch.set(q, (touch.get(q) || 0) + cnt); }
          if(!touch.size){ for(const e of c) keep.push(e); continue; }   // reachable only over roads nobody walks: leave it
          let bq = -1, bc = -1; for(const [q, cnt] of touch) if(cnt > bc){ bc = cnt; bq = q; }
          for(const e of c) parts[bq].push(e); moved = true;
        }
        parts[k] = keep;
      }
      if(!moved) break;
    }
    return parts;
  }
  const edgeMin = x => walkMin(1.35 * x.len, x.mb);   // rough minutes for one street piece
  // neighbouring parts of P (they share a junction)
  function neighbours(g, parts, P, own){
    const nb = new Set();
    for(const e of parts[P]) for(const v of [g.edges[e].a, g.edges[e].b]){ const m = own.get(v); if(m) for(const q of m.keys()) if(q !== P) nb.add(q); }
    return nb;
  }
  // P hands a connected strip along its border with Q to Q (breadth first from the border), worth about `want` minutes
  function shiftStrip(g, parts, P, Q, want, own, tidy = tidyParts){
    const inP = new Set(parts[P]), take = new Set(), seen = new Set(), queue = [];
    for(const e of parts[P]) for(const v of [g.edges[e].a, g.edges[e].b]){ const m = own.get(v); if(m && m.has(Q) && !seen.has(e)){ seen.add(e); queue.push(e); } }
    let got = 0;
    for(let h = 0; h < queue.length && got < want && take.size < inP.size - 1; h++){
      const e = queue[h]; take.add(e); got += edgeMin(g.edges[e]);
      for(const v of [g.edges[e].a, g.edges[e].b]) for(const { e:f } of g.adj[v]) if(inP.has(f) && !seen.has(f)){ seen.add(f); queue.push(f); }
    }
    if(!take.size) return null;
    const out = parts.map(p => p.slice());
    out[P] = out[P].filter(e => !take.has(e)); for(const e of take) out[Q].push(e);
    return tidy(g, out);
  }
  // evens out the parts (rough minutes) without tearing them: the slowest part hands a strip to its fastest neighbour
  function balanceParts(g, parts, rounds, tidy = tidyParts){
    const cost = p => p.reduce((s, e) => s + edgeMin(g.edges[e]), 0);
    parts = tidy(g, parts);
    for(let it = 0; it < (rounds || 40); it++){
      const c = parts.map(cost), mean = c.reduce((a, b) => a + b, 0) / parts.length, own = owners(g, parts);
      let next = null;
      for(const P of c.map((x, k) => k).sort((a, b) => c[b] - c[a])){
        if(c[P] <= mean * 1.03) break;
        const nb = [...neighbours(g, parts, P, own)].filter(q => c[q] < c[P]).sort((a, b) => c[a] - c[b]);
        if(!nb.length) continue;
        next = shiftStrip(g, parts, P, nb[0], (c[P] - c[nb[0]]) / 2, own, tidy);
        if(next) break;
      }
      if(!next) break;
      parts = next;
    }
    return parts;
  }

  /* ---------- 3c. two workers: two whole areas (27.11.2026) ----------
     The sectors around the start gave one worker the west, a piece in the far south-east and a strip between the other's streets
     (Löhne). For two workers the area is now cut by a straight line through its middle, in several directions; the border is
     then evened out by handing over neighbouring streets, and after every step both areas must still hang together. A short
     road without houses (a bridge, a path, a field road) links two streets of the same worker: walking it is plain transit,
     and both may use it. */
  const LINK_M = 1200;
  // pieces of one worker's delivery streets: joined at a junction, or by a way of at most LINK_M over roads that nobody else
  // delivers (a bridge, a path, a road without houses between two villages). A piece that can only be reached through the
  // other worker's streets is a detached piece.
  function linkedPieces(g, ids, foreign){
    const ps = pieces(g, ids); if(ps.length < 2) return ps;
    const up = ps.map((_, k) => k), find = x => { while(up[x] !== x){ up[x] = up[up[x]]; x = up[x]; } return x; };
    const at = new Map(); ps.forEach((c, k) => { for(const e of c) for(const v of [g.edges[e].a, g.edges[e].b]) at.set(v, k); });
    ps.forEach((c, k) => {
      const d = new Map(), heap = []; const push = (v, x) => { if(x > LINK_M || (d.has(v) && d.get(v) <= x)) return; d.set(v, x); heap.push([x, v]); };
      for(const e of c){ push(g.edges[e].a, 0); push(g.edges[e].b, 0); }
      while(heap.length){
        let bi = 0; for(let q = 1; q < heap.length; q++) if(heap[q][0] < heap[bi][0]) bi = q;
        const [x, v] = heap.splice(bi, 1)[0]; if(x > d.get(v)) continue;
        const o = at.get(v); if(o != null && o !== k) up[find(o)] = find(k);
        for(const { e:f, to } of g.adj[v]) if(!foreign.has(f)) push(to, x + g.edges[f].len);
      }
    });
    const groups = new Map(); ps.forEach((c, k) => { const r = find(k); if(!groups.has(r)) groups.set(r, []); groups.get(r).push(...c); });
    return [...groups.values()];
  }
  const others = (parts, k) => { const s = new Set(); parts.forEach((p, q) => { if(q !== k) for(const e of p) s.add(e); }); return s; };
  const countPieces = (g, parts) => parts.reduce((a, p, k) => a + linkedPieces(g, p, others(parts, k)).length, 0);
  // every detached piece goes to the neighbour it touches most (directly or over one short empty road); nothing is kept apart
  function strictTidy(g, parts){
    parts = parts.map(p => p.slice());
    const costOf = c => c.reduce((a, e) => a + edgeMin(g.edges[e]), 0);
    for(let round = 0; round < 12; round++){
      let moved = false;
      for(let k = 0; k < parts.length; k++){
        const ps = linkedPieces(g, parts[k], others(parts, k)); if(ps.length < 2) continue;
        ps.sort((a, b) => costOf(b) - costOf(a));
        const own = owners(g, parts), keep = ps[0].slice();
        for(const c of ps.slice(1)){
          const touch = new Map(), add = v => { const m = own.get(v); if(m) for(const [q, cnt] of m) if(q !== k) touch.set(q, (touch.get(q) || 0) + cnt); };
          for(const e of c) for(const v of [g.edges[e].a, g.edges[e].b]){ add(v); for(const { e:f, to } of g.adj[v]) if(g.edges[f].len <= 300) add(to); }
          if(!touch.size){ for(const e of c) keep.push(e); continue; }
          let bq = -1, bc = -1; for(const [q, cnt] of touch) if(cnt > bc){ bc = cnt; bq = q; }
          for(const e of c) parts[bq].push(e); moved = true;
        }
        parts[k] = keep;
      }
      if(!moved) break;
    }
    return parts;
  }
  // straight cuts through the weighted middle of the area, every 15°, at the weighted half
  function lineSplits(g, ids, weight){
    const wf = weight || (e => e.len), mid = i => { const c = g.edges[i].coords; return c[Math.floor(c.length / 2)]; };
    let la = 0, lo = 0, W = 0; for(const i of ids){ const m = mid(i), x = wf(g.edges[i]) || 1e-6; la += m[0] * x; lo += m[1] * x; W += x; }
    const c = [la / W, lo / W], k = Math.cos(c[0] * RAD), out = [];
    const pts = ids.map(i => { const m = mid(i); return { i, w:wf(g.edges[i]) || 1e-6, y:(m[0] - c[0]) * 111320, x:(m[1] - c[1]) * 111320 * k }; });
    for(let deg = 0; deg < 180; deg += 15){
      const a = deg * RAD, ca = Math.cos(a), sa = Math.sin(a);
      const it = pts.map(p => ({ i:p.i, w:p.w, d:p.x * ca + p.y * sa })).sort((x, y) => x.d - y.d);
      const parts = [[], []]; let cum = 0; for(const x of it){ parts[cum + x.w / 2 < W / 2 ? 0 : 1].push(x.i); cum += x.w; }
      if(parts[0].length && parts[1].length) out.push(parts);
    }
    return out;
  }

  /* ---------- 4. route per part ---------- */
  function startNode(g, p){
    const k = p[0] + ',' + p[1];
    if(!g._sn || g._sn.k !== k) g._sn = { k, v:nearestNode(g, p, g.pts.map((_, i) => i).filter(i => g.adj[i].length)) };
    return g._sn.v;
  }
  function nearestNode(g, p, among){
    let best = -1, bd = Infinity;
    for(const v of among){ const d = dist(g.pts[v], p); if(d < bd){ bd = d; best = v; } }
    return best;
  }
  const bearing = (a, b) => Math.atan2((b[1] - a[1]) * Math.cos(a[0] * RAD), b[0] - a[0]) / RAD;
  const turnCode = d => { const a = Math.abs(d); return a < 25 ? 'S' : a < 60 ? (d < 0 ? 'SL' : 'SR') : a < 150 ? (d < 0 ? 'L' : 'R') : 'U'; };
  // rootNode (optional): common start/end junction, so that several day-loops of one worker all begin and end at the same place
  // open (08.12.2026): the route starts at the root but may END anywhere – no walk back to the start over streets that are
  // done already. The GPS tracks of the finished orders showed that the distributors do not go back (they come by bus/train,
  // only 28 of 91 working days ended at the start), so the way back was planned, paid as planned time and walked twice for nothing.
  function planPart(g, req, start, rootNode, walkTree = sssp, open = false){
    if(!req.length) return { path:[], length_m:0, street_m:0, edges:0, steps:[] };
    const inst = req.map(e => ({ e, dead:false }));
    const touched = new Set(); for(const e of req){ touched.add(g.edges[e].a); touched.add(g.edges[e].b); }
    // every loop begins and ends at the start point (that is where the flyers are picked up): a part away from the start
    // gets the walk there and back as part of its route (otherwise the walker stands at the start without guidance)
    const root = rootNode != null ? rootNode : startNode(g, start);
    touched.add(root);
    // union-find to connect separated pieces of the part
    const par = new Map(); const find = x => { while(par.get(x) !== x){ par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
    const uni = (a, b) => { if(!par.has(a)) par.set(a, a); if(!par.has(b)) par.set(b, b); par.set(find(a), find(b)); };
    for(const v of touched) par.set(v, v);
    for(const e of req) uni(g.edges[e].a, g.edges[e].b);
    for(let guard = 0; guard < 5000; guard++){
      const rr = find(root), comp = [...touched].filter(v => find(v) === rr);
      if(comp.length === touched.size) break;
      const r = shortestTo(g, comp, v => touched.has(v) && find(v) !== rr);
      if(!r) break;
      for(const e of r.edges){ inst.push({ e, dead:true }); const { a, b } = g.edges[e]; touched.add(a); touched.add(b); uni(a, b); }
    }
    // pair odd junctions with short connecting walks: global greedy + 2-opt improvement
    const degree = new Map(); const bump = v => degree.set(v, (degree.get(v) || 0) + 1);
    for(const { e } of inst){ bump(g.edges[e].a); bump(g.edges[e].b); }
    let odd = [...degree].filter(([, d]) => d % 2).map(([v]) => v);
    // open route: an Euler path from the root needs odd degree exactly at the root and at the end. So the root flips its parity
    // and one more node (-1, "the end") is free to every junction: whichever junction is left unpaired is where the day ends.
    if(open){ odd = odd.includes(root) ? odd.filter(v => v !== root) : odd.concat([root]); if(odd.length) odd.push(-1); }
    if(odd.length){
      const k = odd.length, idx = new Map(odd.map((v, i) => [v, i]));
      const D = Array.from({ length:k }, () => new Float64Array(k).fill(Infinity));
      const trees = odd.map(v => v < 0 ? null : walkTree(g, v));
      for(let i = 0; i < k; i++) for(let j = 0; j < k; j++) D[i][j] = odd[i] < 0 || odd[j] < 0 ? (i === j ? Infinity : 0) : trees[i].d[odd[j]];
      const pairs = [];
      for(let i = 0; i < k; i++) for(let j = i + 1; j < k; j++) if(isFinite(D[i][j])) pairs.push([D[i][j], i, j]);
      pairs.sort((x, y) => x[0] - y[0]);
      const mate = new Int32Array(k).fill(-1);
      for(const [, i, j] of pairs) if(mate[i] < 0 && mate[j] < 0){ mate[i] = j; mate[j] = i; }
      for(let pass = 0, improved = true; improved && pass < 30; pass++){
        improved = false;
        for(let a = 0; a < k; a++){
          const b = mate[a]; if(b < a) continue;
          for(let c = a + 1; c < k; c++){
            const d = mate[c]; if(c === b || d < c || d === a) continue;
            const cur = D[a][b] + D[c][d], s1 = D[a][c] + D[b][d], s2 = D[a][d] + D[b][c];
            if(s1 < cur - 1e-6 && s1 <= s2){ mate[a] = c; mate[c] = a; mate[b] = d; mate[d] = b; improved = true; break; }
            if(s2 < cur - 1e-6){ mate[a] = d; mate[d] = a; mate[b] = c; mate[c] = b; improved = true; break; }
          }
        }
      }
      for(let i = 0; i < k; i++){
        const j = mate[i]; if(j < i || odd[i] < 0 || odd[j] < 0) continue;   // paired with "the end": nothing to walk
        for(const e of pathFrom(trees[i], odd[j])) inst.push({ e, dead:true });
      }
    }
    // Hierholzer: Euler circuit over all instances
    const inc = new Map(); const addInc = (v, i) => { if(!inc.has(v)) inc.set(v, []); inc.get(v).push(i); };
    inst.forEach((x, i) => { addInc(g.edges[x.e].a, i); if(g.edges[x.e].a !== g.edges[x.e].b) addInc(g.edges[x.e].b, i); else addInc(g.edges[x.e].a, i); });
    const used = new Uint8Array(inst.length), ptr = new Map();
    const stack = [{ v:root, i:-1, from:-1 }], circuit = [];
    while(stack.length){
      const top = stack[stack.length - 1], list = inc.get(top.v) || [];
      let p = ptr.get(top.v) || 0;
      while(p < list.length && used[list[p]]) p++;
      ptr.set(top.v, p);
      if(p < list.length){
        const i = list[p]; used[i] = 1; const ed = g.edges[inst[i].e];
        stack.push({ v: ed.a === top.v ? ed.b : ed.a, i, from:top.v });
      }else circuit.push(stack.pop());
    }
    circuit.reverse();
    const path = [], transit = []; let length = 0, street = 0;
    // turn-by-turn steps: [path index, turn code (S SL SR L R U), street name]
    const steps = []; let prevB = null, prevName = null;
    for(const step of circuit){
      if(step.i < 0) continue;
      const ed = g.edges[inst[step.i].e];
      const c = step.from === ed.a ? ed.coords : ed.coords.slice().reverse();
      const at = path.length ? path.length - 1 : 0;
      let j = 1; while(j < c.length - 1 && dist(c[0], c[j]) < 4) j++;
      const b0 = bearing(c[0], c[j]); let turn = 0;
      if(prevB != null){ turn = b0 - prevB; while(turn > 180) turn -= 360; while(turn < -180) turn += 360; }
      const nm = ed.name || '';
      if(prevB == null) steps.push([at, 'start', nm]);
      else if(Math.abs(turn) >= 25 || (nm && nm !== prevName)) steps.push([at, turnCode(turn), nm]);
      let k = c.length - 2; while(k > 0 && dist(c[c.length - 1], c[k]) < 4) k--;
      prevB = bearing(c[k], c[c.length - 1]); prevName = nm || prevName;
      const from = path.length ? path.length - 1 : 0;
      for(const p of (path.length ? c.slice(1) : c)) path.push([+p[0].toFixed(6), +p[1].toFixed(6)]);
      length += ed.len; if(!inst[step.i].dead) street += ed.len;
      // walking without handing out (way there and back, connections, a street the second time): path ranges, merged
      if(inst[step.i].dead){ const last = transit[transit.length - 1]; if(last && last[1] === from) last[1] = path.length - 1; else transit.push([from, path.length - 1]); }
    }
    if(path.length) steps.push([path.length - 1, 'end', '']);
    const walked = circuit.filter(st => st.i >= 0).map(st => inst[st.i].e);   // edges in walking order (repeats = walked twice)
    const lastStep = circuit[circuit.length - 1], endNode = lastStep ? lastStep.v : root;
    const res = { path, steps, root, length_m:Math.round(length), street_m:Math.round(street), edges:req.length, covered:used.reduce((s, x) => s + x, 0) === inst.length };
    Object.defineProperty(res, 'endNode', { value:endNode, enumerable:false });
    Object.defineProperty(res, 'walked', { value:walked, enumerable:false });   // not saved with a route
    Object.defineProperty(res, 'transit', { value:{ n:path.length, ranges:transit }, enumerable:false });
    return res;
  }

  /* ---------- progress: which parts of a planned path are already walked ---------- */
  const COLORS = ['#2563EB','#C2185B','#D97706','#7C3AED','#059669','#0891B2','#DC2626','#4D7C0F','#DB2777','#EA580C'];
  // a path in pieces between jumps (a far place of the order reached by bus / train) – for drawing
  function pathRuns(path){ const out = []; let cur = []; for(const q of path || []){ if(q[2] === 1 && cur.length){ out.push(cur); cur = []; } cur.push([q[0], q[1]]); } if(cur.length) out.push(cur); return out; }   // [lat, lng] only: a point [lat, lng, 1, 'r'] (replacement street) is no LatLng for the map
  function densifyPath(path, step){
    const out = [];
    for(let i = 0; i < path.length; i++){
      if(i === 0){ out.push(path[0]); continue; }
      const a = path[i-1], b = path[i];
      if(b[2] === 1){ out.push(b); continue; }   // [lat,lng,1]: jump to another place of the order (bus / train) – no street before it
      const d = dist(a, b), n = Math.max(1, Math.ceil(d / step));
      for(let k = 1; k <= n; k++) out.push([a[0] + (b[0]-a[0]) * k/n, a[1] + (b[1]-a[1]) * k/n]);
    }
    return out;
  }
  // GPS points from this moment on are counted by direction (see markDir); days walked before stay as they were counted
  const DIR_FROM = Date.parse('2026-11-12T23:00:00Z');
  // tracker keeps a sampled plan and marks samples near walked points; tol in meters
  function makeTracker(path, tol){
    tol = tol || 25;
    const samples = densifyPath(path, 8), done = new Uint8Array(samples.length);
    // direction of the route at every sample (unit vector in metres, null next to a jump) – for the direction rule
    const KY = R * RAD, KX = Math.cos((samples.length ? samples[0][0] : 51) * RAD) * R * RAD;
    const sdir = samples.map((q, i) => {
      const a = i > 0 && q[2] !== 1 ? samples[i - 1] : q, b = i < samples.length - 1 && samples[i + 1][2] !== 1 ? samples[i + 1] : q;
      const dx = (b[1] - a[1]) * KX, dy = (b[0] - a[0]) * KY, l = Math.hypot(dx, dy); return l > 0.5 ? [dx / l, dy / l] : null;
    });
    const cell = 0.0004, grid = new Map(), key = (la, lo) => Math.floor(la / cell) + ':' + Math.floor(lo / cell);
    samples.forEach((p, i) => { const k = key(p[0], p[1]); if(!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
    let count = 0;
    function mark(p){
      const cy = Math.floor(p[0] / cell), cx = Math.floor(p[1] / cell); let changed = false;
      for(let dy = -1; dy <= 1; dy++) for(let dx = -1; dx <= 1; dx++){
        const list = grid.get((cy+dy) + ':' + (cx+dx)); if(!list) continue;
        for(const i of list) if(!done[i] && dist(samples[i], p) <= tol){ done[i] = 1; count++; changed = true; }
      }
      return changed;
    }
    // Direction rule (new days): a street counts only where the walker goes ALONG it. A sample is done when it lies beside
    // the walked piece a→b (≤ tol to the side, at most 8 m ahead of b and not behind a) and the route runs there in the walking direction
    // (either way, ≤ 50°), or when the walker passed right over it (≤ CLOSE m). So at a crossing the side streets stay open,
    // and the end of a street is done only when the walker really gets there.
    const CLOSE = 6, ALONG = 8, COS = Math.cos(50 * RAD), AGREE = Math.cos(35 * RAD);
    // the walking direction is taken over the last ≥ 20 m (single GPS steps are noisy). It counts when the last ≥ 8 m go
    // the same way (≤ 35°) – then the whole straight piece of ≥ 20 m is marked. While turning (or standing) only what the
    // walker passes right over counts; the piece after a corner is caught up as soon as 20 m of the new street are walked.
    let hist = [];
    function markDir(a, b){
      if(!hist.length || hist[hist.length - 1][0] !== a[0] || hist[hist.length - 1][1] !== a[1]) hist = [a];
      hist.push(b); if(hist.length > 40) hist.shift();
      const vec = (p, q) => { const x = (q[1] - p[1]) * KX, y = (q[0] - p[0]) * KY; return [x, y, Math.hypot(x, y)]; };
      let long = null, short = null, from = a;
      for(let k = hist.length - 2; k >= 0; k--){
        const v = vec(hist[k], b); if(v[2] > 80) break;
        if(!short && v[2] >= 8) short = v;
        if(v[2] >= 20){ long = v; from = hist[k]; break; }
      }
      let dir = null;
      if(long && short && (long[0] * short[0] + long[1] * short[1]) / (long[2] * short[2]) >= AGREE) dir = [long[0] / long[2], long[1] / long[2]]; else from = a;
      const v = vec(from, b), vx = v[0], vy = v[1], len = v[2];
      const seen = new Set(), n = Math.min(50, Math.max(1, Math.ceil(len / 10))); let ch = false; const hit = [];
      for(let s = 0; s <= n; s++){
        const p = [from[0] + (b[0] - from[0]) * s / n, from[1] + (b[1] - from[1]) * s / n], cy = Math.floor(p[0] / cell), cx = Math.floor(p[1] / cell);
        for(let dy = -1; dy <= 1; dy++) for(let dx = -1; dx <= 1; dx++){
          const k = (cy + dy) + ':' + (cx + dx); if(seen.has(k)) continue; seen.add(k);
          const list = grid.get(k); if(!list) continue;
          for(const i of list){
            if(done[i]) continue;
            const px = (samples[i][1] - from[1]) * KX, py = (samples[i][0] - from[0]) * KY;
            const al = len > 0 ? (px * vx + py * vy) / len : 0, t = Math.max(0, Math.min(len, al));
            const dC = Math.hypot(px - (len > 0 ? vx / len * t : 0), py - (len > 0 ? vy / len * t : 0));
            let ok = dC <= CLOSE;
            if(!ok && dir && dC <= tol && al >= -2 && al <= len + ALONG && sdir[i]) ok = Math.abs(dir[0] * sdir[i][0] + dir[1] * sdir[i][1]) >= COS;
            if(ok){ done[i] = 1; count++; ch = true; hit.push(i); }
          }
        }
      }
      // one or two samples left open between walked ones (the corner of a turn, where the direction is in between): closed
      const cont = (i, j) => samples[j][2] !== 1 && dist(samples[i], samples[j]) <= 12;
      for(const i of hit) for(const sgn of [-1, 1]) for(let g = 1; g <= 2; g++){
        const j = i + sgn * (g + 1); if(j < 0 || j >= samples.length || !done[j]) continue;
        let fine = true; for(let x = Math.min(i, j); x < Math.max(i, j); x++) if(!cont(x, x + 1)){ fine = false; break; }
        if(fine) for(let x = Math.min(i, j) + 1; x < Math.max(i, j); x++) if(!done[x]){ done[x] = 1; count++; }
        break;
      }
      return ch;
    }
    const isNew = p => (p[2] || 0) >= DIR_FROM;
    function markLine(a, b){ // also fill between sparse track points; points with a time from DIR_FROM on: direction rule
      if(isNew(b)) return markDir(a, b);
      const d = dist(a, b), n = Math.min(50, Math.max(1, Math.ceil(d / 10))); let ch = false;
      for(let k = 0; k <= n; k++) ch = mark([a[0] + (b[0]-a[0]) * k/n, a[1] + (b[1]-a[1]) * k/n]) || ch;
      return ch;
    }
    // samples of the route within r metres of p
    function near(p, r){
      const cy = Math.floor(p[0] / cell), cx = Math.floor(p[1] / cell), out = [];
      for(let dy = -1; dy <= 1; dy++) for(let dx = -1; dx <= 1; dx++){ const list = grid.get((cy+dy) + ':' + (cx+dx)); if(list) for(const i of list) if(dist(samples[i], p) <= r) out.push(i); }
      return out;
    }
    // a gap between two GPS points (phone in the pocket / screen off: one point every 100–500 m): when both points lie on the
    // route and the route between them is about as long as the straight line, the walker went along the route – mark it
    function fillGap(a, b){
      const d = dist(a, b); if(d > 600) return false;
      const A = near(a, 30), B = near(b, 30); if(!A.length || !B.length) return false;
      let best = null;
      for(const i of A) for(const j of B){ const k = Math.abs(i - j); if(!best || k < best.k) best = { i, j, k }; }
      if(best.k * 8 > 1.5 * d + 40) return false;   // around one corner at most (√2 ≈ 1.41 for an L, but the shorter way round counts)
      let ch = false; for(let x = Math.min(best.i, best.j); x <= Math.max(best.i, best.j); x++) if(!done[x]){ done[x] = 1; count++; ch = true; }
      return ch;
    }
    function addTrack(pts){
      let ch = false;
      for(let i = 0; i < pts.length; i++){
        const d = i ? dist(pts[i-1], pts[i]) : 0;
        ch = (i && d < 120 ? markLine(pts[i-1], pts[i]) : (i ? fillGap(pts[i-1], pts[i]) : false) | (isNew(pts[i]) ? markDir(pts[i], pts[i]) : mark(pts[i]))) || ch;
      }
      return ch;
    }
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const straight = (i, j) => { const a = sdir[i], b = sdir[j]; return !a || !b || a[0] * b[0] + a[1] * b[1] >= 0.7; };
    function runs(){ // covered stretches as polylines
      const out = []; let cur = null;
      for(let i = 0; i < samples.length; i++){
        const jump = samples[i][2] === 1;   // never draw a line across a jump to another place
        if(jump && cur){ out.push(cur); cur = null; }
        // the line reaches half-way to the open neighbour, but not around a corner (no stub into a side street)
        if(done[i]){ if(!cur){ cur = []; if(i && !jump && straight(i - 1, i)) cur.push(mid(samples[i-1], samples[i])); } cur.push(samples[i]); }
        else if(cur){ if(!jump && straight(i - 1, i)) cur.push(mid(samples[i], samples[i-1])); out.push(cur); cur = null; }
      }
      if(cur) out.push(cur);
      return out;
    }
    function nextIndex(){ for(let i = 0; i < samples.length; i++) if(!done[i]) return i; return -1; }
    // 01.12.2026: close samples by their number – a checkpoint closed by the admin covers its own stretch only, not a second pass of the same street
    function markIdx(a, b){ for(let i = Math.max(0, a); i <= Math.min(samples.length - 1, b); i++) if(!done[i]){ done[i] = 1; count++; } }
    return { samples, mark, markLine, fillGap, addTrack, markIdx, runs, nextIndex, isDone:i => !!done[i], doneCount:() => count, pct: () => samples.length ? Math.round(100 * count / samples.length) : 0 };
  }

  /* ---------- mailboxes (estimated from OSM buildings) ---------- */
  const NO_B = 'garage|garages|shed|roof|carport|greenhouse|hut|cabin|barn|farm_auxiliary|stable|cowshed|sty|ruins|construction|service|parking|hangar|kiosk|toilets|bunker|digester|silo|tank|transformer_tower|water_tower|storage_tank|bridge|boathouse|container|allotment_house|gatehouse|church|chapel|mosque|synagogue|temple|cathedral|train_station|transportation|grandstand|stadium|pavilion|tower|industrial|warehouse|manufacture|power|substation|commercial|retail|supermarket|shop|mall|office|hotel|hospital|clinic|school|university|college|kindergarten|public|civic|government|fire_station|sports_hall|sports_centre|gym|restaurant|cafe|fuel|petrol_station|bank|data_center|factory|works|laboratory|museum|theatre|cinema|library|prison|barracks|military', HOUSE_B = 'house|detached|semidetached_house|terrace|bungalow|villa|farm|cottage|houseboat|static_caravan';
  const NO_MAILBOX = new RegExp('^(' + NO_B + ')$'), HOUSE = new RegExp('^(' + HOUSE_B + ')$');
  const FLATS = /^(apartments|residential|dormitory)$/;
  function polyArea(geom){
    if(!geom || geom.length < 3) return 0;
    const lat0 = geom[0].lat, kx = Math.cos(lat0 * RAD) * R * RAD, ky = R * RAD;
    let a = 0;
    for(let i = 0; i < geom.length; i++){ const p = geom[i], q = geom[(i + 1) % geom.length]; a += (p.lon * kx) * (q.lat * ky) - (q.lon * kx) * (p.lat * ky); }
    return Math.abs(a) / 2;
  }
  function estimateMailboxes(tags, area){
    tags = tags || {};
    if(tags.abandoned || tags.disused || tags['disused:building']) return 0;
    const b = String(tags.building || 'yes');
    // shops, offices, restaurants, workshops … are no letterboxes for flyers (unless the building is explicitly residential)
    const business = tags.shop || tags.office || tags.amenity || tags.craft || tags.tourism || tags.industrial || tags.healthcare || tags.leisure;
    const flats = parseInt(tags['building:flats'] || tags['addr:flats'], 10);
    if(flats > 0) return Math.min(flats, 250);
    if(NO_MAILBOX.test(b)) return 0;
    const hasNr = !!tags['addr:housenumber'];
    if(HOUSE.test(b)) return area < 25 ? 0 : 1;
    const lv = parseFloat(tags['building:levels']);
    const levels = lv > 0 ? lv : (area < 120 ? 2 : 4);
    if(FLATS.test(b)) return Math.max(2, Math.min(250, Math.round(area * levels * 0.75 / 80)));
    if(business) return 0;
    if(b === 'yes'){
      if(area < 30 || (!hasNr && area < 60)) return 0;
      if(!(lv > 0) && area > 900) return 0;   // large box without levels: almost always a shop, hall or factory
      // no levels known (villages: almost always): a house is one household, a big one two; only large blocks are flats
      // big building without number and levels: barn, shed, hall (villages) – no letterbox
      if(!(lv > 0) && !hasNr) return area < 160 ? 1 : 0;
      if(!(lv > 0)) return area < 160 ? 1 : area < 260 ? 2 : area < 500 ? 3 : Math.max(3, Math.min(250, Math.round(area * 3 * 0.75 / 80)));
      return Math.max(1, Math.min(250, Math.round(area * levels * 0.75 / 80)));
    }
    return 0;   // any other building type is not counted
  }
  function parseBuildings(osm){
    const out = [];
    for(const w of osm.elements || []){
      if(w.type !== 'way') continue;
      if(w.geometry){
        const area = polyArea(w.geometry), n = estimateMailboxes(w.tags, area);
        if(!n) continue;
        let la = 0, lo = 0; for(const p of w.geometry){ la += p.lat; lo += p.lon; }
        out.push({ lat:la / w.geometry.length, lng:lo / w.geometry.length, n });
      }else if(w.center){   // house types are loaded as centre point only; footprint size does not matter for them
        const n = estimateMailboxes(w.tags, 100);
        if(n) out.push({ lat:w.center.lat, lng:w.center.lon, n });
      }
    }
    return out;
  }
  // snap every building to its nearest street edge (≤ maxSnap m); edge.mb = mailboxes, edge.boxes = [[lat,lng,n]]
  function attachBuildings(g, buildings, maxSnap){
    maxSnap = maxSnap || 70;
    const cell = 80, lat0 = g.pts.length ? g.pts[0][0] : 51, kx = Math.cos(lat0 * RAD) * R * RAD, ky = R * RAD;
    const key = (x, y) => Math.floor(x / cell) + ':' + Math.floor(y / cell), grid = new Map();
    const add = (k, v) => { let l = grid.get(k); if(!l) grid.set(k, l = []); l.push(v); };
    g.edges.forEach((e, ei) => {
      e.mb = 0; e.boxes = [];
      for(let i = 1; i < e.coords.length; i++){
        const ax = e.coords[i-1][1] * kx, ay = e.coords[i-1][0] * ky, bx = e.coords[i][1] * kx, by = e.coords[i][0] * ky;
        const L = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.ceil(L / 30)), seen = new Set();
        for(let s = 0; s <= steps; s++){ const x = ax + (bx - ax) * s / steps, y = ay + (by - ay) * s / steps; for(let dx = -1; dx <= 1; dx++) for(let dy = -1; dy <= 1; dy++){ const k = key(x + dx * cell, y + dy * cell); if(!seen.has(k)){ seen.add(k); add(k, [ei, ax, ay, bx, by]); } } }
      }
    });
    let used = 0, dropped = 0;
    for(const b of buildings){
      const x = b.lng * kx, y = b.lat * ky;
      // The index covers one 80 m cell around each sampled road point.
      // Census points may snap up to 110 m: query adjacent cells too, then
      // retain the exact per-building distance check below.
      const extra = Math.max(0, Math.ceil(((b.snap || maxSnap) + 15) / cell) - 1), cand = [];
      for(let dx = -extra; dx <= extra; dx++) for(let dy = -extra; dy <= extra; dy++){
        const entries = grid.get(key(x + dx * cell, y + dy * cell));
        if(entries) cand.push(...entries);
      }
      let best = -1, bd = Infinity;
      if(cand) for(const [ei, ax, ay, bx, by] of cand){
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
        if(d < bd){ bd = d; best = ei; }
      }
      if(best < 0 || bd > (b.snap || maxSnap)){ dropped += b.n; continue; }
      const e = g.edges[best]; e.mb += b.n; e.boxes.push([+b.lat.toFixed(6), +b.lng.toFixed(6), b.n]); used += b.n;
    }
    g.mailboxes = used; g.dropped_mb = dropped;
    return g;
  }
  // grow the work area from the start (walking distance) until it holds `flyers` mailboxes
  function selectForFlyers(g, start, flyers){
    const root = nearestNode(g, start, g.pts.map((p, i) => i).filter(i => g.adj[i].length));
    if(root < 0) return { ids:[], mailboxes:0, skipped_mb:0, reach_m:0 };
    const tree = sssp(g, root), n = g.pts.length, items = [];
    // 1. skip long, nearly empty roads (fields, forest tracks, a lone farm at the end of a road)
    let sm = 0, sl = 0; g.edges.forEach(e => { if(e.mb > 0){ sm += e.mb; sl += e.len; } });
    const D = sl ? sm / sl * 1000 : 0;                                   // average mailboxes per km of street
    const minDens = Math.max(4, Math.min(15, 0.25 * D));
    const sparse = e => e.len > 100 && e.mb * 1000 / e.len < minDens;
    let skipped = 0;
    // an area the admin drew himself is walked completely: no street inside it is skipped as too empty
    // Disconnected streets cannot be delivered on this walking route, even when the flyer target exceeds reachable capacity.
    g.edges.forEach((e, i) => { if(e.mb > 0){ if(!Number.isFinite(tree.d[e.a]) || !Number.isFinite(tree.d[e.b])){ skipped += e.mb; return; } if(!g.zoned && sparse(e)){ skipped += e.mb; return; } items.push({ i, k:(tree.d[e.a] + tree.d[e.b]) / 2, v:tree.d[e.a] <= tree.d[e.b] ? e.b : e.a }); } });
    // 2. drop poor branches: along the shortest-path tree from the start, a branch (road out to somewhere) is only worth walking
    //    if it brings enough mailboxes per km (walking out and back). Rich far villages survive, long empty spurs do not.
    const B = new Float64Array(n), Lc = new Float64Array(n), kids = Array.from({ length:n }, () => []);
    for(let v = 0; v < n; v++) if(tree.pe[v] !== -1) kids[tree.pv[v]].push(v);
    const pre = [], st = [root]; while(st.length){ const v = st.pop(); pre.push(v); for(const c of kids[v]) st.push(c); }
    items.forEach(it => { const e = g.edges[it.i]; B[it.v] += e.mb; Lc[it.v] += e.len; });
    for(let q = pre.length - 1; q >= 0; q--){ const v = pre[q]; if(tree.pe[v] === -1) continue; Lc[v] += g.edges[tree.pe[v]].len; B[tree.pv[v]] += B[v]; Lc[tree.pv[v]] += Lc[v]; }
    const thr = Math.max(6, Math.min(25, 0.3 * D)), drop = new Uint8Array(n);
    for(const v of pre){ if(tree.pe[v] === -1) continue; if(drop[tree.pv[v]]) drop[v] = 1; else if(!g.zoned && tree.d[v] > 300 && Lc[v] > 0 && B[v] / Lc[v] * 1000 < thr) drop[v] = 1; }
    const kept = items.filter(it => { if(drop[it.v]){ skipped += g.edges[it.i].mb; return false; } return true; });
    // 3. villages = dense clusters of street pieces. Long, thin connecting roads do NOT glue villages together (otherwise a poor
    //    connector drags a rich village down and the pieces taken from such a blob are random).
    //    Clusters are taken greedily by mailboxes per metre of NEW walking: the way out is paid only once, so a village that lies
    //    on the way to an already chosen one is almost free and comes next. Mailboxes along the way are delivered on the way.
    const denseThr = Math.max(12, Math.min(45, 0.25 * D));
    const uf = Int32Array.from({ length:n }, (_, i) => i), find = x => { while(uf[x] !== x){ uf[x] = uf[uf[x]]; x = uf[x]; } return x; };
    const isDense = it => { const e = g.edges[it.i]; return e.len <= 100 || e.mb * 1000 / e.len >= denseThr; };
    kept.forEach(it => { if(isDense(it)){ const e = g.edges[it.i]; uf[find(e.a)] = find(e.b); } });
    const groups = new Map();
    for(const it of kept){
      const e = g.edges[it.i], key = isDense(it) ? find(e.a) : 'x' + it.i; let c = groups.get(key);
      if(!c) groups.set(key, c = { items:[], entry:e.a });
      c.items.push(it);
      for(const v of [e.a, e.b]) if(tree.d[v] < tree.d[c.entry]) c.entry = v;
    }
    const cl = [...groups.values()], E = g.edges.length, taken = new Uint8Array(E), reached = new Uint8Array(n);
    cl.forEach((c, i) => { c.ix = i; });
    let alive = new Set(), sum = 0;
    const take = i => { if(!taken[i]){ taken[i] = 1; sum += g.edges[i].mb; } };
    const markPath = c => { let x = c.entry; while(tree.pe[x] !== -1){ take(tree.pe[x]); reached[g.edges[tree.pe[x]].a] = 1; reached[g.edges[tree.pe[x]].b] = 1; x = tree.pv[x]; } };
    const transit = c => { const path = []; let x = c.entry, len = 0; while(!reached[x] && tree.pe[x] !== -1){ path.push(tree.pe[x]); len += g.edges[tree.pe[x]].len; x = tree.pv[x]; } return { path, len }; };
    // start again from a given set of chosen clusters {c, items}
    const reset = (list, forbid) => {
      taken.fill(0); reached.fill(0); reached[root] = 1; sum = 0;
      const inList = new Set(list.map(p => p.c)); alive = new Set();
      cl.forEach((c, i) => { if(!inList.has(c) && !(forbid && forbid.has(c))) alive.add(i); });
      for(const p of list){ markPath(p.c); for(const it of p.items){ take(it.i); reached[g.edges[it.i].a] = 1; reached[g.edges[it.i].b] = 1; } }
    };
    // best remaining cluster by mailboxes per metre of NEW walking (the way out is paid once; a village on the way is nearly free)
    const bestCluster = () => {
      let best = null;
      for(const ci of alive){
        const c = cl[ci]; let mb = 0, len = 0;
        let far = 0;
        for(const it of c.items) if(!taken[it.i]){ mb += g.edges[it.i].mb; len += g.edges[it.i].len; far += g.edges[it.i].mb * it.k; }
        if(!mb){ alive.delete(ci); continue; }
        const tr = transit(c), c0 = 1.35 * len + TRANSIT_W * tr.len + 200 + DIST_MB * far / 1000, score = mb / c0;
        if(!best || score > best.score) best = { ci, c, tr, mb, score };
      }
      return best;
    };
    const pick = (best, limit) => {
      const { ci, c, tr } = best; alive.delete(ci);
      for(const ei of tr.path) take(ei);                                   // houses on the way out are served on the way
      const items = c.items.filter(it => !taken[it.i]).sort((x, y) => x.k - y.k), used = [];
      for(const it of items){ if(sum >= limit) break; take(it.i); used.push(it); }
      for(const it of c.items){ if(taken[it.i]){ reached[g.edges[it.i].a] = 1; reached[g.edges[it.i].b] = 1; } }
      for(const ei of tr.path){ reached[g.edges[ei].a] = 1; reached[g.edges[ei].b] = 1; }
      return { c, items:used.length ? used : c.items };
    };
    // the chosen street pieces of every cluster + the road from the start to it (walked once out and back)
    const build = list => {
      const inSet = new Uint8Array(E), isItem = new Uint8Array(E); let sm = 0, c = 0;
      const add = (i, it) => { if(it) isItem[i] = 1; if(!inSet[i]){ inSet[i] = 1; sm += g.edges[i].mb; } };
      for(const p of list){ for(const it of p.items) add(it.i, true); let x = p.c.entry; while(tree.pe[x] !== -1){ add(tree.pe[x], false); x = tree.pv[x]; } }
      let walk = 0;
      for(let i = 0; i < E; i++) if(inSet[i]){ const e = g.edges[i], w = e.len * (isItem[i] ? 1.35 : TRANSIT_W); walk += w; c += w + DIST_MB * e.mb * (tree.d[e.a] + tree.d[e.b]) / 2000; }
      return { inSet, sum:sm, cost:c + 200 * list.length, walk:walk + 200 * list.length };
    };
    // greedy until the flyers are covered (a small overshoot is better than a village left half walked)
    const grow = (list, forbid) => {
      reset(list, forbid); const out = list.slice();
      while(sum < flyers){ const best = bestCluster(); if(!best) break; out.push(pick(best, sum + best.mb - flyers <= 0.05 * flyers ? Infinity : flyers)); }
      return out;
    };
    let S = grow([], null), cur = build(S);
    // A. exchange: drop the dearest cluster and cover the gap with a cheaper combination (a greedy pick of a big far village
    //    often costs more than a nearer village plus a few small ones)
    for(let round = 0; round < 15 && flyers < 1e8; round++){
      const cand = S.map((p, k) => { const b = build(S.filter((_, j) => j !== k)); return { k, r:(cur.cost - b.cost) / Math.max(1, cur.sum - b.sum) }; }).sort((x, y) => y.r - x.r).slice(0, 6);
      let done = false;
      for(const { k } of cand){
        const S2 = grow(S.filter((_, j) => j !== k), new Set([S[k].c])), b2 = build(S2);
        if(b2.sum >= flyers && b2.cost < cur.cost * 0.995){ S = S2; cur = b2; done = true; break; }
      }
      if(!done) break;
    }
    // B. along the way: villages the route passes anyway cost almost nothing (more than needed is fine, it is trimmed below)
    if(flyers < 1e8){
      reset(S, null);
      for(let guard = 0; guard < 400; guard++){
        const best = bestCluster(); if(!best || best.score < 0.9 * cur.sum / cur.cost || sum + best.mb > 1.35 * flyers) break;
        S.push(pick(best, Infinity)); cur = build(S);
      }
    }
    // C. trim: while the flyers stay covered, drop the cluster that saves the most walking per mailbox lost
    for(let guard = 0; guard < 400 && cur.sum > flyers && S.length > 1; guard++){
      let bi = -1, bb = null, br = -1;
      for(let k = 0; k < S.length; k++){
        const b = build(S.filter((_, j) => j !== k)); if(b.sum < flyers) continue;
        const r = (cur.cost - b.cost) / Math.max(1, cur.sum - b.sum);
        if(r > br){ br = r; bi = k; bb = b; }
      }
      if(bi < 0) break;
      S.splice(bi, 1); cur = bb;
    }
    // D. a village the route walks through or touches anyway is done completely. Walking its main road (on the way to somewhere else, or
    //    because the flyer count ran out right there) and leaving its side streets looks like a mistake and costs little.
    //    Small villages only: a town cut off at the flyer count stays cut. The surplus comes off elsewhere (E).
    if(flyers < 1e8){
      // junctions within a short walk (120 m) of the walked streets: a village joined to the road by a short piece of
      // street without mailboxes still counts as "right there"
      const nearWalked = (inSet, lim) => {
        lim = lim || 120;
        const on = new Uint8Array(n), dW = new Float64Array(n).fill(Infinity), hW = new Heap();
        for(let i = 0; i < E; i++) if(inSet[i]) for(const v of [g.edges[i].a, g.edges[i].b]) if(dW[v]){ dW[v] = 0; hW.push(0, v); }
        while(hW.size){ const [k, v] = hW.pop(); if(k > dW[v]) continue; on[v] = 1; for(const { e, to } of g.adj[v]){ const nd = k + g.edges[e].len; if(nd <= lim && nd < dW[to]){ dW[to] = nd; hW.push(nd, to); } } }
        return on;
      };
      const protect = new Set();
      // budget: 15 % over the flyer count, plus half of what can later come off the far end of a town cut at the count (F)
      const bigMb = S.reduce((a, p) => { const all = p.c.items.reduce((x, it) => x + g.edges[it.i].mb, 0); return all > 0.1 * flyers ? a + p.items.reduce((x, it) => x + g.edges[it.i].mb, 0) : a; }, 0);
      const budget = flyers * 1.15 + 0.5 * bigMb;
      let selLen = 0; for(let i = 0; i < E; i++) if(cur.inSet[i] && g.edges[i].mb) selLen += g.edges[i].len;
      const avgDens = cur.sum / Math.max(1, selLen);   // mailboxes per metre of the streets chosen so far
      for(let guard = 0; guard < 200; guard++){
        let best = null;
        const onWay = nearWalked(cur.inSet);
        for(const c of cl){
          if(protect.has(c)) continue;
          let any = false, restMb = 0, restLen = 0, allMb = 0;
          for(const it of c.items){ const e = g.edges[it.i]; allMb += e.mb; if(cur.inSet[it.i] || onWay[e.a] || onWay[e.b]) any = true; if(!cur.inSet[it.i]){ restMb += e.mb; restLen += e.len; } }
          if(!any || !restMb || allMb > 0.1 * flyers || restMb / (restLen + 1) < 0.5 * avgDens) continue;   // touched, small, not much thinner than the rest
          // only what is really right there: no new way out to it (its own streets, nothing more)
          const p0 = S.find(x => x.c === c), S2 = p0 ? S.map(x => x === p0 ? { c, items:c.items.slice() } : x) : S.concat([{ c, items:c.items.slice() }]);
          const b = build(S2), extra = b.walk - cur.walk;   // walking only: the village is right there, its distance does not matter
          if(extra > 1.35 * restLen * 1.3 + 200 + TRANSIT_W * 150){ protect.add(c); continue; }   // up to 150 m of way to it
          const r = restMb / Math.max(1, extra);
          if(!best || r > best.r) best = { c, r, restMb, S2, b };
        }
        if(!best) break;
        if(cur.sum + best.restMb > budget){ protect.add(best.c); continue; }   // too big for the budget: skip it, try the next
        S = best.S2; cur = best.b; protect.add(best.c);
      }
      // E. trim again, farthest first (the area stays compact around the start): whole clusters only, never a completed one,
      //    never one left half walked, never one the route passes within 250 m
      for(let guard = 0; guard < 400 && cur.sum > flyers && S.length > 1; guard++){
        let done = false;
        for(const k of S.map((p, k) => k).sort((x, y) => tree.d[S[y].c.entry] - tree.d[S[x].c.entry])){
          if(protect.has(S[k].c)) continue;
          const b = build(S.filter((_, j) => j !== k)); if(b.sum < flyers) continue;
          if(S[k].c.items.some(it => b.inSet[it.i])) continue;
          const nw = nearWalked(b.inSet, 250); if(S[k].c.items.some(it => nw[g.edges[it.i].a] || nw[g.edges[it.i].b])) continue;
          S.splice(k, 1); cur = b; done = true; break;
        }
        if(!done) break;
      }
      // F. still too many mailboxes: take the surplus off the far end of a town that is cut off at the flyer count anyway
      if(cur.sum > flyers * 1.01){
        const bigC = p => !protect.has(p.c) && p.c.items.reduce((a, it) => a + g.edges[it.i].mb, 0) > 0.1 * flyers;
        const far = []; S.forEach(p => { if(bigC(p)) for(const it of p.items) far.push(it); });
        far.sort((x, y) => y.k - x.k);
        const drop = new Set(); let extra = cur.sum - flyers;
        for(const it of far){ const mb = g.edges[it.i].mb; if(mb && mb <= extra){ drop.add(it); extra -= mb; } if(extra < 0.005 * flyers) break; }
        if(drop.size){
          const S2 = S.map(p => ({ c:p.c, items:p.items.filter(it => !drop.has(it)) })).filter(p => p.items.length), b = build(S2);
          if(b.sum >= flyers){ S = S2; cur = b; }
        }
      }
    }
    const ids = []; let reach = 0; sum = 0;
    for(let i = 0; i < E; i++) if(cur.inSet[i]){ ids.push(i); sum += g.edges[i].mb; const k = (tree.d[g.edges[i].a] + tree.d[g.edges[i].b]) / 2; if(k > reach) reach = k; }
    return { ids, mailboxes:sum, skipped_mb:skipped, reach_m:Math.round(reach) };
  }
  const MAX_R = 6000, MUST_MAX_R = 10000;   // a mandatory area may make the loaded square larger than usual
  // radius for the next map-data round. The loaded square must be clearly larger than the area we actually use,
  // otherwise villages near the edge are cut off and look poorer than they are.
  function nextRadius(g, flyers){
    const need = flyers * 1.15, have = Math.max(1, g.usable != null ? g.usable : (g.mailboxes || 1));
    let r = g.radius * 1.3;
    if(have < need) r = Math.max(r, g.radius * Math.sqrt(need / have) * 1.1);
    if(g.reach) r = Math.max(r, g.reach / 0.6);
    return Math.min(MAX_R, Math.round(r));
  }
  function hull(points){
    const p = points.map(q => [q[1], q[0]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if(p.length < 3) return points.slice();
    const cr = (o, a, b) => (a[0]-o[0]) * (b[1]-o[1]) - (a[1]-o[1]) * (b[0]-o[0]);
    const lo = [], up = [];
    for(const q of p){ while(lo.length >= 2 && cr(lo[lo.length-2], lo[lo.length-1], q) <= 0) lo.pop(); lo.push(q); }
    for(let i = p.length - 1; i >= 0; i--){ const q = p[i]; while(up.length >= 2 && cr(up[up.length-2], up[up.length-1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1)).map(q => [q[1], q[0]]);
  }
  /* counts estimated delivered flyers: a mailbox counts when the walker passed within `tol` metres */
  function makeBoxCounter(boxes, tol){
    tol = tol || 30;
    const done = new Uint8Array(boxes.length); let count = 0;
    const total = boxes.reduce((s, b) => s + b[2], 0);
    // a box point is the centre of its building: the bigger the building (more boxes), the farther its walls/doors are from that centre
    const reach = boxes.map(b => tol + Math.min(25, 4 * Math.sqrt(Math.max(1, b[2] || 1))));
    const cell = 0.0004, grid = new Map(), key = (la, lo) => Math.floor(la / cell) + ':' + Math.floor(lo / cell);
    boxes.forEach((b, i) => { const k = key(b[0], b[1]); if(!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
    function visit(lat, lng){
      const cy = Math.floor(lat / cell), cx = Math.floor(lng / cell);
      for(let dy = -2; dy <= 2; dy++) for(let dx = -3; dx <= 3; dx++){   // cells are ~44 m × ~26 m, reach is up to tol + 25 m
        const list = grid.get((cy + dy) + ':' + (cx + dx)); if(!list) continue;
        for(const i of list) if(!done[i] && dist([lat, lng], boxes[i]) <= reach[i]){ done[i] = 1; count += boxes[i][2]; }
      }
      return count;
    }
    function visitLine(a, b){ const d = dist(a, b), n = Math.min(50, Math.max(1, Math.ceil(d / 15))); for(let k = 0; k <= n; k++) visit(a[0] + (b[0]-a[0]) * k/n, a[1] + (b[1]-a[1]) * k/n); return count; }
    return { visit, visitLine, visitAll(pts){ for(let i = 0; i < pts.length; i++){ if(i && dist(pts[i-1], pts[i]) < 120) visitLine(pts[i-1], pts[i]); else visit(pts[i][0], pts[i][1]); } return count; }, count:() => count, total };
  }

  // GPS points → walking runs and driving runs. A step faster than 14 km/h (car, bus, bike) is driving: it is working time,
  // but streets passed then are not distributed. pts: [{lat,lng,t}] or [lat,lng,ms]
  // One fast step alone is usually a GPS jump (the position hops 40–100 m between houses): fast steps are a ride only when
  // they follow each other for at least DRIVE_MIN_M of way and end at least DRIVE_NET_M away from where they began.
  const DRIVE_MS = 14 / 3.6, DRIVE_MIN_M = 200, DRIVE_NET_M = 150;
  function walkRuns(pts){
    const P = (pts || []).map(p => Array.isArray(p) ? p : [p.lat, p.lng, +new Date(p.t)]), walk = [], drive = [], fast = new Uint8Array(P.length);
    for(let i = 1; i < P.length; i++){ const a = P[i-1], b = P[i], d = dist(a, b), dt = ((b[2] || 0) - (a[2] || 0)) / 1000; if(d > 30 && dt > 0 && d / dt > DRIVE_MS) fast[i] = 1; }
    for(let i = 1; i < P.length;){
      if(!fast[i]){ i++; continue; }
      let j = i, len = 0; while(j < P.length && fast[j]){ len += dist(P[j-1], P[j]); j++; }
      if(len < DRIVE_MIN_M || dist(P[i-1], P[j-1]) < DRIVE_NET_M) for(let k = i; k < j; k++) fast[k] = 0;   // a jump, not a ride
      i = j;
    }
    let w = [], dr = [];
    for(let i = 0; i < P.length; i++){
      const b = P[i]; if(!i){ w.push([b[0], b[1], b[2]]); continue; }
      const a = P[i-1];
      if(fast[i]){ if(w.length) walk.push(w); w = []; if(!dr.length) dr.push([a[0], a[1]]); dr.push([b[0], b[1]]); }
      else { if(dr.length){ drive.push(dr); dr = []; } if(!w.length) w.push([a[0], a[1], a[2]]); w.push([b[0], b[1], b[2]]); }
    }
    if(w.length) walk.push(w); if(dr.length > 1) drive.push(dr);
    return { walk, drive, driveM:drive.reduce((s, r) => s + r.reduce((x, q, k) => x + (k ? dist(r[k-1], q) : 0), 0), 0) };
  }

  function suggestWorkers(totalMinutes, hoursPerDay, days){ return Math.max(1, Math.ceil(totalMinutes / 60 / ((hoursPerDay || WORK_HOURS) * (days || 1)))); }
  function hours(meters){ return walkMin(meters, 0) / 60; }
  function routeMinutes(len, mb){ return Math.round(walkMin(len, mb)); }
  /* does the plan fit the available time? */
  function capacity(routes, flyers, opt){
    const hpd = (opt && opt.hoursPerDay) || WORK_HOURS, days = (opt && opt.days) || 2, limit = hpd * days;
    const hr = r => r.minutes != null ? r.minutes / 60 : hours(r.length_m);
    const totalH = routes.reduce((s, r) => s + hr(r), 0), over = routes.filter(r => hr(r) > limit).map(r => r.idx);
    const cap = routes.length * limit, ok = totalH <= cap && !over.length;
    const slowest = routes.reduce((m, r) => Math.max(m, hr(r)), 0);
    return { ok, limit, totalH, slowest, over, suggestedFlyers: ok ? flyers : Math.max(0, Math.floor(flyers * Math.min(1, limit / (slowest || limit)) / 50) * 50) };
  }

  /* ---------- orchestration ---------- */
  async function loadZone(poly, fetchImpl){
    const osm = await fetchStreets(poly, fetchImpl);
    const g = largestComponent(buildGraph(osm, poly));
    g.street_m = Math.round(g.edges.reduce((s, e) => s + e.len, 0));
    return g;
  }
  // Census 2022 (Zensus, households per 100 m cell) lifts our own estimate where it is clearly too low: old town centres often
  // have houses without house number or levels, which our rules count as sheds (0) or as one mailbox. Per cell: if the census
  // has more households than we count, the missing ones go to our houses in that cell (in proportion), or to the cell centre
  // when we have no house there. Where we count more than the census, nothing is lowered (small cells are hidden for privacy).
  // census = { cellOf(lat, lng) -> [cx, cy], centre(cx, cy) -> [lat, lng], households(list of [cx, cy]) -> Promise<Map "cx,cy" -> n> }
  const CENSUS_SLACK = 1.1;   // mailboxes per census household at most (a cell with more is cut down)
  async function censusFill(buildings, box, census){
    const las = box.map(p => p[0]), los = box.map(p => p[1]);
    const c0 = census.cellOf(Math.min(...las), Math.min(...los)), c1 = census.cellOf(Math.max(...las), Math.max(...los)), c2 = census.cellOf(Math.min(...las), Math.max(...los)), c3 = census.cellOf(Math.max(...las), Math.min(...los));
    const x0 = Math.min(c0[0], c1[0], c2[0], c3[0]), x1 = Math.max(c0[0], c1[0], c2[0], c3[0]), y0 = Math.min(c0[1], c1[1], c2[1], c3[1]), y1 = Math.max(c0[1], c1[1], c2[1], c3[1]);
    const H = await census.households(x0, y0, x1, y1);
    if(!H || !H.size) return buildings;
    const own = new Map(); buildings.forEach((b, i) => { const c = census.cellOf(b.lat, b.lng), k = c[0] + ',' + c[1]; let l = own.get(k); if(!l) own.set(k, l = []); l.push(i); });
    const out = buildings.map(b => ({ ...b })); let added = 0, removed = 0;
    // too many: a cell where we count clearly more mailboxes than the census has households is cut down to the census
    // + CENSUS_SLACK (firms, empty flats and shops have mailboxes too). Our rules guess big buildings by floor area, which can
    // give 129 mailboxes where the whole 100 m cell has 94 households (Chemnitz-Sonnenberg). Cells without census households
    // (not lived in, or hidden for privacy) stay as they are.
    for(const [k, idx] of own){
      const h = H.get(k); if(!h) continue;
      const ours = idx.reduce((a, i) => a + out[i].n, 0), cap = Math.round(h * CENSUS_SLACK) + 2;
      if(ours <= cap) continue;
      const share = idx.map(i => ({ i, x:Math.max(1, cap * out[i].n / ours) })); let left = cap;   // every house keeps at least one
      share.forEach(s => { const f = Math.max(1, Math.floor(s.x)); left -= f; s.f = f; s.r = s.x - Math.floor(s.x); });
      share.sort((a, b) => b.r - a.r); for(let j = 0; j < left; j++) share[j % share.length].f += 1;
      share.forEach(s => { removed += out[s.i].n - s.f; out[s.i].n = s.f; });
    }
    for(const [k, h] of H){
      const [cx, cy] = k.split(',').map(Number); if(cx < x0 || cx > x1 || cy < y0 || cy > y1) continue;
      const idx = own.get(k) || [], ours = idx.reduce((a, i) => a + out[i].n, 0), miss = h - ours;
      if(miss <= 0) continue;
      const [la, lo] = census.centre(cx, cy);
      if(la < Math.min(...las) || la > Math.max(...las) || lo < Math.min(...los) || lo > Math.max(...los)) continue;
      if(!idx.length){ out.push({ lat:la, lng:lo, n:miss, census:true, snap:110 }); added += miss; continue; }   // cell centre: the houses may be up to ~70 m from it
      // in proportion to what we already count (a big house gets more), largest remainder so that the sum is exact
      const share = idx.map(i => ({ i, x:miss * out[i].n / ours })); let left = miss;
      share.forEach(s => { const f = Math.floor(s.x); out[s.i].n += f; left -= f; s.r = s.x - f; });
      share.sort((a, b) => b.r - a.r); for(let j = 0; j < left; j++) out[share[j % share.length].i].n += 1;
      added += miss;
    }
    out.added = added; out.removed = removed; return out;
  }
  // main entry: streets + buildings around the start; grows the radius until enough mailboxes exist.
  // opt: { cache, radius, must, tiles (Map kept between calls), progress(done, total), stale(), fetchImpl }
  async function loadForFlyers(start, flyers, opt){
    opt = opt || {};
    const zr = opt.zone && opt.zone.length > 2 ? mustRadius(start, [opt.zone]) : 0;
    const mr = Math.min(MUST_MAX_R, Math.max(mustRadius(start, opt.must), zr)); let r = Math.max(Math.min(MAX_R, opt.radius || 1500), mr), last = null;
    const store = opt.tiles || new Map();
    for(let round = 0; round < 6; round++){
      const keys = tilesFor(start, r);
      await fetchTiles(keys, store, opt);
      const m = mergeTiles(keys.map(k => store.get(k)));
      // squares reach beyond the radius: only the square around the start is used (keeps planning fast and the radius logic exact)
      const dLat = r / 111320, dLng = r / (111320 * Math.cos(start[0] * RAD)), box = [[start[0] - dLat, start[1] - dLng], [start[0] - dLat, start[1] + dLng], [start[0] + dLat, start[1] + dLng], [start[0] + dLat, start[1] - dLng]];
      const g = largestComponent(buildGraph(m.osm, box), start);
      let bl = m.buildings.filter(b => Math.abs(b.lat - start[0]) <= dLat && Math.abs(b.lng - start[1]) <= dLng);
      if(opt.census){ try{ bl = await censusFill(bl, box, opt.census); }catch(e){ /* census is optional: keep our own estimate */ } }
      attachBuildings(g, bl);
      g.radius = r; g.street_m = Math.round(g.edges.reduce((s, e) => s + e.len, 0)); last = g;
      g.usable = selectForFlyers(g, start, 1e9).mailboxes;   // what is really worth walking (poor spurs excluded)
      g.reach = selectWithMust(g, start, flyers, opt.must, opt.zone).reach_m;
      if(zr || (g.usable >= flyers * 1.15 && g.reach <= 0.65 * r) || r >= MAX_R) break;   // own zone: exactly the zone is needed
      r = nextRadius(g, flyers);
    }
    return last;
  }
  // Cuts the angular ring of selected street pieces into n arcs of about equal estimated time (walk + way out and back + mailboxes).
  // Binary search on the time limit with a greedy sweep, repeated from several starting angles.
  // share of junctions where streets of different days meet: ~0.05 for two compact halves, 0.2+ for interleaved wedges
  function mixShare(g, parts){
    const own = owners(g, parts); let shared = 0;
    for(const m of own.values()) if(m.size > 1) shared++;
    return own.size ? shared / own.size : 0;
  }
  // near/far bands: streets sorted by walking distance from the start, cut into n slices of equal weight (and shifted cuts)
  function bandSplits(g, start, n, ids, weight){
    if(n < 2 || ids.length < n) return [];
    const root = nearestNode(g, start, g.pts.map((_, i) => i)), dd = sssp(g, root).d, wf = weight || (e => e.len);
    const items = ids.map(i => ({ i, d:Math.min(dd[g.edges[i].a], dd[g.edges[i].b]), w:wf(g.edges[i]) })).sort((a, b) => a.d - b.d);
    const total = items.reduce((a, x) => a + x.w, 0), out = [];
    for(const shift of [0, -0.08, 0.08]){
      const parts = Array.from({ length:n }, () => []); let cum = 0;
      for(const x of items){ const f = (cum + x.w / 2) / total; let p = 0; for(let k = 1; k < n; k++) if(f > k / n + shift) p = k; parts[p].push(x.i); cum += x.w; }
      if(parts.every(q => q.length)) out.push(parts);
    }
    return out;
  }
  // sectors around the centre of the area itself (not around the start), several rotations: compact pieces of one area
  function centreSplits(g, n, ids, weight, tries){
    if(n < 2 || ids.length < n) return [];
    const wf = weight || (e => e.len), mid = i => { const c = g.edges[i].coords; return c[Math.floor(c.length / 2)]; };
    let la = 0, lo = 0, W = 0; for(const i of ids){ const m = mid(i), x = wf(g.edges[i]) || 1e-6; la += m[0] * x; lo += m[1] * x; W += x; }
    const c = [la / W, lo / W], cosLat = Math.cos(c[0] * RAD);
    const items = ids.map(i => { const m = mid(i); return { i, w:wf(g.edges[i]), ang:Math.atan2(m[0] - c[0], (m[1] - c[1]) * cosLat) }; }).sort((a, b) => a.ang - b.ang);
    const total = items.reduce((a, x) => a + x.w, 0), M = items.length, out = [];
    for(let t = 0; t < tries; t++){
      const off = Math.floor(t * M / tries), ring = items.slice(off).concat(items.slice(0, off)), parts = Array.from({ length:n }, () => []);
      let cum = 0; for(const x of ring){ parts[Math.min(n - 1, Math.floor((cum + x.w / 2) / total * n))].push(x.i); cum += x.w; }
      if(parts.every(q => q.length)) out.push(parts);
    }
    return out;
  }
  function balancedSplits(g, start, n, ids, tries){
    const cosLat = Math.cos(start[0] * RAD), root = nearestNode(g, start, g.pts.map((_, i) => i)), dd = sssp(g, root).d;
    const items = ids.map(i => {
      const e = g.edges[i], m = e.coords[Math.floor(e.coords.length / 2)];
      return { i, len:e.len, mb:e.mb, d:Math.min(dd[e.a], dd[e.b]), ang:Math.atan2(m[0] - start[0], (m[1] - start[1]) * cosLat) };
    }).sort((x, y) => x.ang - y.ang);
    const M = items.length, out = [];
    if(M < n) return out;
    const cost = (len, mb, far) => walkMin(1.35 * len + 2 * far, mb);
    for(let t = 0; t < tries; t++){
      const off = Math.floor(t * M / tries), ring = items.slice(off).concat(items.slice(0, off));
      const cut = T => {   // greedy: how many arcs are needed with limit T; returns cut indices or null
        const cuts = []; let len = 0, mb = 0, far = 0, from = 0;
        for(let k = 0; k < M; k++){
          const x = ring[k], nl = len + x.len, nm = mb + x.mb, nf = Math.max(far, x.d);
          if(k > from && cost(nl, nm, nf) > T){ cuts.push(k); if(cuts.length >= n) return null; from = k; len = x.len; mb = x.mb; far = x.d; }
          else { len = nl; mb = nm; far = nf; }
        }
        return cuts;
      };
      let lo = 0, hi = cost(items.reduce((a, x) => a + x.len, 0), items.reduce((a, x) => a + x.mb, 0), Math.max(...items.map(x => x.d)));
      let best = cut(hi);
      for(let it = 0; it < 28; it++){ const mid = (lo + hi) / 2, c = cut(mid); if(c){ best = c; hi = mid; } else lo = mid; }
      if(!best) continue;
      const bounds = [0, ...best, M], parts = [];
      for(let k = 0; k + 1 < bounds.length; k++) parts.push(ring.slice(bounds[k], bounds[k + 1]).map(x => x.i));
      while(parts.length < n){   // fewer arcs than workers: split the biggest one in two
        let bi = 0; parts.forEach((p, i) => { if(p.length > parts[bi].length) bi = i; });
        const p = parts[bi]; if(p.length < 2) break; parts.splice(bi, 1, p.slice(0, p.length >> 1), p.slice(p.length >> 1));
      }
      if(parts.length === n) out.push(parts);
    }
    return out;
  }
  /* ---------- areas drawn by the admin ----------
     must areas ("Pflichtbereiche"): [[lat,lng]…] (old: every street with mailboxes inside) or { p:[[lat,lng]…], n } =
     about n flyers there, on the streets of the area nearest to the start (n = 0: all of it). They count towards the flyers.
     zone ("eigenes Gebiet"): only streets inside it (and inside the must areas) get flyers. */
  const mp = a => Array.isArray(a) ? { p:a, n:0 } : { p:(a && a.p) || [], n:Math.max(0, +(a && a.n) || 0) };
  const inArea = (e, P) => P.length > 2 && inPoly(e.coords[Math.floor(e.coords.length / 2)], P);
  // every street piece with mailboxes inside the areas (all of them, whatever n says)
  function mustEdges(g, polys){
    const out = [];
    if(!polys || !polys.length) return out;
    const ps = polys.map(a => mp(a).p);
    g.edges.forEach((e, i) => { if(e.mb && ps.some(P => inArea(e, P))) out.push(i); });
    return out;
  }
  // the street pieces chosen in each area: all, or the ones nearest to the start until about n mailboxes are reached
  function mustPick(g, start, polys){
    const out = [], info = [];
    if(!polys || !polys.length) return { ids:out, info };
    let d = null;
    for(const raw of polys){
      const A = mp(raw), ids = [];
      g.edges.forEach((e, i) => { if(e.mb && inArea(e, A.p)) ids.push(i); });
      const avail = ids.reduce((x, i) => x + g.edges[i].mb, 0);
      let use = ids;
      if(A.n > 0 && A.n < avail){
        if(!d){ const root = nearestNode(g, start, g.pts.map((p, i) => i).filter(i => g.adj[i].length)); d = sssp(g, root).d; }
        const k = i => Math.min(d[g.edges[i].a], d[g.edges[i].b]);
        use = []; let sum = 0;
        for(const i of ids.slice().sort((x, y) => k(x) - k(y))){ if(sum >= A.n) break; use.push(i); sum += g.edges[i].mb; }
      }
      for(const i of use) out.push(i);
      info.push({ avail, used:use.reduce((x, i) => x + g.edges[i].mb, 0), n:A.n });
    }
    return { ids:[...new Set(out)], info };
  }
  // radius (m) the loaded square needs so that all drawn areas lie inside it
  function mustRadius(start, polys){
    let r = 0; for(const a of polys || []) for(const q of mp(a).p) r = Math.max(r, dist(start, q));
    return r ? r + 400 : 0;
  }
  // own work area: a copy of the graph in which streets outside the zone (and outside the must areas) have no mailboxes
  function zoneView(g, zone, must){
    if(!zone || zone.length < 3) return g;
    const ps = [zone, ...(must || []).map(a => mp(a).p)];
    return { ...g, zoned:true, edges:g.edges.map(e => !e.mb || ps.some(P => inArea(e, P)) ? e : { ...e, mb:0, boxes:[] }) };
  }
  // the usual selection for the remaining flyers plus the mandatory streets (they count towards the flyers)
  function selectWithMust(g, start, flyers, polys, zone){
    g = zoneView(g, zone, polys);
    const zone_mb = g.zoned ? g.edges.reduce((a, e) => a + e.mb, 0) : null;
    const pk = mustPick(g, start, polys), must = pk.ids;
    if(!must.length) return { ...selectForFlyers(g, start, flyers), must_mb:0, must_ids:[], must_info:pk.info, zone_mb };
    const mustSet = new Set(must), mustMb = must.reduce((a, i) => a + g.edges[i].mb, 0);
    let rest = Math.max(0, flyers - mustMb), sel = rest > 0 ? selectForFlyers(g, start, rest) : { ids:[], mailboxes:0, reach_m:0 };
    // streets chosen anyway that lie in a mandatory area would be counted twice: ask once more for that much
    const overlap = sel.ids.reduce((a, i) => a + (mustSet.has(i) ? g.edges[i].mb : 0), 0);
    if(rest > 0 && overlap > 0) sel = selectForFlyers(g, start, rest + overlap);
    const ids = [...new Set([...sel.ids, ...must])], mailboxes = ids.reduce((a, i) => a + g.edges[i].mb, 0);
    const root = nearestNode(g, start, g.pts.map((p, i) => i).filter(i => g.adj[i].length)), d = sssp(g, root).d;
    const reach = Math.max(sel.reach_m || 0, ...must.map(i => Math.max(d[g.edges[i].a], d[g.edges[i].b])).filter(isFinite));
    return { ...sel, ids, mailboxes, reach_m:Math.round(reach), must_mb:mustMb, must_ids:must, must_info:pk.info, zone_mb };
  }

  // Reserve of every route: streets with mailboxes near the route that no route of the order takes (left out to save time,
  // or more mailboxes than flyers). When the distributor cannot walk a piece (closed, no access …), the app hands out the
  // flyers on the nearest reserve streets instead. r.reserve = [{ p:[[lat, lng] …], mb }], nearest first, at most RES_MAX.
  const RES_R = 400, RES_MAX = 120;
  // opt.skip(edgeIndex): leave a street out (tours: the same street is also in another place's map and walked there)
  function reserveFor(g, used, routes, opt){
    const skip = opt && opt.skip;
    const cell = 0.004, key = (a, b) => Math.floor(a / cell) + ':' + Math.floor(b / cell), grid = new Map();
    routes.forEach((r, k) => { r.reserve = []; const pp = r.path || []; for(let i = 0; i < pp.length; i += 2){ const q = pp[i], gk = key(q[0], q[1]); let l = grid.get(gk); if(!l) grid.set(gk, l = []); l.push([q[0], q[1], k]); } });
    if(!grid.size) return;
    const cand = routes.map(() => []);
    g.edges.forEach((e, i) => {
      if(used.has(i) || !(e.mb > 0) || !e.coords || e.coords.length < 2 || (skip && skip(i))) return;
      const m = e.coords[Math.floor(e.coords.length / 2)], i0 = Math.floor(m[0] / cell), j0 = Math.floor(m[1] / cell);
      let best = -1, bd = Infinity;
      for(let a = -1; a <= 1; a++) for(let b = -1; b <= 1; b++){ const l = grid.get((i0 + a) + ':' + (j0 + b)); if(l) for(const q of l){ const d = dist(m, q); if(d < bd){ bd = d; best = q[2]; } } }
      if(best >= 0 && bd <= RES_R) cand[best].push({ d:bd, p:e.coords.map(c => [+c[0].toFixed(6), +c[1].toFixed(6)]), mb:Math.round(e.mb) });
    });
    cand.forEach((l, k) => { routes[k].reserve = l.sort((a, b) => a.d - b.d).slice(0, RES_MAX).map(({ p, mb }) => ({ p, mb })); });
  }
  function planFlyers(g, start, flyers, n, opt){
    opt = opt || {};
    g = zoneView(g, opt.zone, opt.must);
    // Time-first mode already selected the nearest reachable street prefix.
    // Do not run selectForFlyers again: its density/cluster optimizer can drop
    // near residential side streets in favour of distant high-mailbox blocks.
    const sel = Array.isArray(opt.selectedEdgeIds)
      ? (() => {
          const ids = [...new Set(opt.selectedEdgeIds)]
            .filter(i => Number.isInteger(i) && i >= 0 && i < g.edges.length && g.edges[i].mb > 0);
          return { ids, mailboxes:ids.reduce((sum, i) => sum + g.edges[i].mb, 0) };
        })()
      : selectWithMust(g, start, flyers, opt.must);
    const total = sel.ids.reduce((s, i) => s + g.edges[i].len, 0), mbTotal = sel.mailboxes || 1;
    const w = e => 0.5 * e.len / (total || 1) + 0.5 * e.mb / mbTotal;
    // routes end where the last street is done (open), unless the caller needs a loop back to a parked car (opt.closed)
    const open = !opt.closed;
    const N = n || 1, build = (parts, rootNode, roots) => { const own = new Map(); parts.forEach((p, k) => p.forEach(e => own.set(e, k)));
      return parts.map((part, k) => {
        const rr = planPart(g, part, start, roots ? roots[k] : rootNode, opt.walkTree, open), { walked, ...r } = rr;
        const boxes = []; let mb = 0; for(const i of part){ mb += g.edges[i].mb; for(const b of g.edges[i].boxes) boxes.push(b); }
        // metres walked on streets that another worker delivers (crossing his area); not saved with the route
        let foreign = 0; for(const e of walked || []){ const o = own.get(e); if(o != null && o !== k) foreign += g.edges[e].len; }
        const out = { idx:k, ...r, part, mailboxes:mb, boxes, minutes:routeMinutes(r.length_m, mb), transit:rr.transit };   // transit: for drawing only (not saved)
        Object.defineProperty(out, 'foreign_m', { value:Math.round(foreign), enumerable:false });
        Object.defineProperty(out, 'endNode', { value:rr.endNode, enumerable:false });
        return out;
      }); };
    // Equal slices of the street length give unequal days: the walk to far villages and back is not in the weights.
    // So several candidate splits are built (equal slices + time-balanced cuts from different starting angles), each is
    // every split is cleaned up so each worker gets ONE connected area (no detached streets inside a colleague's area), evened out
    // along the borders, routed for real, and scored: the slowest worker first, total walking second.
    const score = rs => { const m = rs.map(r => r.minutes), mx = Math.max(...m), sum = m.reduce((a, b) => a + b, 0); return mx + 0.3 * sum / m.length + 0.01 * (mx - Math.min(...m)); };
    let bestParts = null, routes = null, builds = 0;
    const two = opt.compact && N === 2 && !opt.legacySplit, tidy = two ? strictTidy : tidyParts;
    // two workers: whole areas first (no detached piece, short border), then the hours – a difference up to 15 % of the
    // average is fine, above it every % costs; the slowest worker still decides between otherwise equal splits
    const splitScore = (rs, parts) => {
      if(!two) return score(rs) + (opt.compact ? 250 * mixShare(g, parts) : 0);
      const m = rs.map(r => r.minutes), mean = m.reduce((a, b) => a + b, 0) / m.length, spread = mean ? (Math.max(...m) - Math.min(...m)) / mean : 0;
      return score(rs) + 6000 * Math.max(0, spread - 0.15) + 400 * (countPieces(g, parts) - parts.length) + 500 * mixShare(g, parts) + 0.05 * rs.reduce((a, r) => a + (r.foreign_m || 0), 0);
    };
    const tryParts = parts => { const rs = build(parts); builds++; if(!routes || splitScore(rs, parts) < splitScore(routes, bestParts)){ routes = rs; bestParts = parts; return true; } return false; };
    // every candidate with its stray bits handed over; the three best are also evened out along the borders
    const cands = [partition(g, start, N, sel.ids, w), ...(N > 1 ? balancedSplits(g, start, N, sel.ids, 8) : [])];
    if(opt.compact) cands.push(...centreSplits(g, N, sel.ids, w, 4));
    if(two){
      // straight cuts: rough pre-check without routing (pieces, border, rough hours), only the best few are routed for real
      const rough = t => { const c = t.map(p => p.reduce((a, e) => a + edgeMin(g.edges[e]), 0)), mean = (c[0] + c[1]) / 2;
        return 400 * (countPieces(g, t) - 2) + 500 * mixShare(g, t) + 6000 * Math.max(0, Math.abs(c[0] - c[1]) / (mean || 1) - 0.15); };
      const lines = lineSplits(g, sel.ids, w).map(raw => balanceParts(g, strictTidy(g, raw), 20, strictTidy)).map(t => ({ t, r:rough(t) })).sort((a, b) => a.r - b.r);
      cands.push(...lines.slice(0, 4).map(x => x.t));
    }
    const tried = cands.map(raw => { const t = tidy(g, raw), rs = build(t), sc = splitScore(rs, t); builds++; if(!routes || sc < splitScore(routes, bestParts)){ routes = rs; bestParts = t; } return { t, sc }; });
    if(N > 1) for(const { t } of tried.sort((a, b) => a.sc - b.sc).slice(0, 3)) tryParts(balanceParts(g, t, undefined, tidy));
    if(N > 1){
      // fine tuning with the real routes: the slowest worker hands streets at the border to a faster neighbour
      // (a strip grown from the shared border, or the last pieces of its sector), stray bits are cleaned up again
      for(let it = 0; it < 10 && builds < 30; it++){
        const m = routes.map(r => r.minutes), own = owners(g, bestParts), P = m.indexOf(Math.max(...m));
        let better = false;
        for(const Q of [...neighbours(g, bestParts, P, own)].filter(q => m[q] < m[P] * 0.95).sort((a, b) => m[a] - m[b]).slice(0, 2)){
          for(const f of [0.5, 0.25]){ const parts = shiftStrip(g, bestParts, P, Q, (m[P] - m[Q]) * f, own, tidy); if(parts && tryParts(parts)){ better = true; break; } }
          if(better) break;
        }
        if(!better && !two){   // (two workers: no ring swap – it hands over pieces from the far end of a sector)   // the old way: neighbours in the ring of sectors swap their border pieces
          const parts = bestParts.map(p => p.slice());
          for(let k = 0; k < N; k++){
            const j = (k + 1) % N, a = m[k], b = m[j];
            if(a > b * 1.08 && parts[k].length > 1){ const c = Math.max(1, Math.min(parts[k].length - 1, Math.round(parts[k].length * Math.min(0.35, (a - b) / (2 * a))))); parts[j] = parts[k].splice(parts[k].length - c, c).concat(parts[j]); }
            else if(b > a * 1.08 && parts[j].length > 1){ const c = Math.max(1, Math.min(parts[j].length - 1, Math.round(parts[j].length * Math.min(0.35, (b - a) / (2 * b))))); parts[k] = parts[k].concat(parts[j].splice(0, c)); }
          }
          better = tryParts(tidyParts(g, parts));
        }
        if(!better) break;
      }
    }
    // open days of one worker, one after the other: day 1 starts at the worker's start, every next day starts where the day before
    // ended if its streets begin within 400 m of there (walking on), otherwise at its own street nearest to that point (a jump).
    // The order of the days: always the part nearest to where the walker is.
    const buildDays = (parts, rootNode) => {
      const left = parts.map((p, k) => k), out = []; let at = rootNode != null ? rootNode : startNode(g, start);
      while(left.length){
        const here = g.pts[at];
        const near = k => { let best = -1, bd = Infinity; for(const e of parts[k]) for(const v of [g.edges[e].a, g.edges[e].b]){ const d = dist(here, g.pts[v]); if(d < bd){ bd = d; best = v; } } return { v:best, d:bd }; };
        const cand = left.map(k => ({ k, ...near(k) })).sort((a, b) => a.d - b.d)[0];
        left.splice(left.indexOf(cand.k), 1);
        const root = out.length && cand.d > 400 ? cand.v : at;
        const [r] = build([parts[cand.k]], null, [root]);
        out.push(r); at = r.endNode != null ? r.endNode : root;
      }
      return out;
    };
    // one worker needing more than a working day gets separate loops per day, all starting and ending at the same junction
    const hpd = opt.hoursPerDay || WORK_HOURS, maxDays = opt.days || 1;
    const dayInfo = r => ({ length_m:r.length_m, street_m:r.street_m, minutes:r.minutes, mailboxes:r.mailboxes });
    const withDays = (part, k, base) => {
      const minDays = Math.min(maxDays, Math.max(1, Math.ceil(base.minutes / 60 / hpd)));
      if(minDays < 2 || part.length < minDays) return { ...base, days:[{ i0:0, i1:Math.max(0, base.path.length - 1), ...dayInfo(base) }] };
      // Compact cuts may add enough walking that a shift no longer fits.
      // In walking mode, try the next available work day before dropping streets.
      const lastDayCount = opt.compact ? Math.min(maxDays, part.length) : minDays;
      let best = null;
      for(let nd = minDays; nd <= lastDayCount; nd++){
        const raw = [partition(g, start, nd, part, w), ...balancedSplits(g, start, nd, part, 4), ...bandSplits(g, start, nd, part, w), ...centreSplits(g, nd, part, w, 4)];
        const cands = raw.flatMap(ps => { const t = tidyParts(g, ps); return [ps, t, balanceParts(g, t)]; });
        for(const ps of cands){
          const nonempty = ps.filter(x => x.length), rs = open ? buildDays(nonempty, base.root) : build(nonempty, base.root);
          if(rs.length < 2) continue;
          const mx = Math.max(...rs.map(r => r.minutes)), mn = Math.min(...rs.map(r => r.minutes));
          const overflow = opt.compact ? Math.max(0, mx - hpd * 60) : 0;
          const sc = mx + 0.3 * rs.reduce((a, r) => a + r.minutes, 0) / rs.length + 0.01 * (mx - mn) + 250 * mixShare(g, nonempty);
          if(!best || overflow < best.overflow || (overflow === best.overflow && sc < best.sc)) best = { rs, sc, overflow };
        }
        if(best?.overflow === 0) break;
      }
      if(!best) return { ...base, days:[{ i0:0, i1:Math.max(0, base.path.length - 1), ...dayInfo(base) }] };
      const path = [], steps = [], boxes = [], days = [];
      for(const d of best.rs){
        // closed days all begin at the same junction; open days begin where the day before ended or – a part further away – with
        // a jump [lat, lng, 1] (the walker comes there by bus / train, no street drawn in between)
        const same = path.length && d.path.length && dist(path[path.length - 1], d.path[0]) < 1;
        const off = same || !path.length ? Math.max(0, path.length - 1) : path.length, i0 = off;
        if(same || !path.length) for(const q of (path.length ? d.path.slice(1) : d.path)) path.push(q);
        else d.path.forEach((q, j) => path.push(j === 0 ? [q[0], q[1], 1] : q));
        for(const st of d.steps) steps.push([off + st[0], st[1], st[2]]);
        for(const b of d.boxes) boxes.push(b);
        days.push({ i0, i1:path.length - 1, ...dayInfo(d) });
      }
      const sum = k => days.reduce((a, d) => a + d[k], 0);
      return { ...base, path, steps, boxes, days, length_m:sum('length_m'), street_m:sum('street_m'), minutes:sum('minutes'), mailboxes:sum('mailboxes') };
    };
    if(maxDays > 1) routes = bestParts.map((part, k) => withDays(part, k, routes[k]));
    else routes = routes.map(r => ({ ...r, days:[{ i0:0, i1:Math.max(0, r.path.length - 1), length_m:r.length_m, street_m:r.street_m, minutes:r.minutes, mailboxes:r.mailboxes }] }));
    const pts = []; for(const i of sel.ids) for(const c of g.edges[i].coords) pts.push(c);
    reserveFor(g, new Set(sel.ids), routes);
    return { routes, mailboxes:sel.mailboxes, must_mb:sel.must_mb || 0, must_info:sel.must_info || [], zone_mb:g.zoned ? g.edges.reduce((a, e) => a + e.mb, 0) : null, reach_m:sel.reach_m, zone:hull(pts), capacity:capacity(routes, flyers) };
  }
  function planRoutes(g, start, n){
    return partition(g, start, n).map((part, k) => ({ idx:k, ...planPart(g, part, start) }));
  }

  const api = { linkedPieces, walkingTransfers, walkingTreeCache, reserveFor, censusFill, setTileStamp, setPace, denseEntry, pathRuns, emptyGap, tilesFor, qTile, compactTile, mergeTiles, decodeTile, fetchOwnTile, TILES_URL, TILE_V, MUST_MAX_R, mustEdges, mustPick, mustRadius, selectWithMust, zoneView, COLORS, densifyPath, makeTracker, DIR_FROM, makeBoxCounter, walkRuns, DRIVE_MS, DRIVE_MIN_M, DRIVE_NET_M, fetchStreets, fetchStreetsAround, fetchBuildings, parseBuildings, estimateMailboxes, attachBuildings, selectForFlyers, nextRadius, MAX_R, planFlyers, loadForFlyers, capacity, hull, buildGraph, largestComponent, partition, planPart, planRoutes, loadZone, suggestWorkers, hours, routeMinutes, dist, inPoly, lineLen, WORK_HOURS, WALK_KMH, BOX_SEC };
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.Planner = api;
})(typeof window !== 'undefined' ? window : globalThis);
