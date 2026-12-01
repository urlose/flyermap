// Leipheim on a saved snapshot of the real data (map tiles, census, OSM car roads, place names) – reproducible without
// Overpass. Two modes:
//   node test/leipheim-drive-snapshot.mjs record [file]   – needs network; records every request of the run (GitHub Actions)
//   node test/leipheim-drive-snapshot.mjs [file]          – replays the snapshot offline and checks Cem's rules
// Scenario: start of the Leipheim order (17.11.2026), 2 persons, 9 h/day, 3 days, max. 15 min / 32 h / 10.000 flyers.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const mode = process.argv[2] === 'record' ? 'record' : 'replay';
const pinned = new URL('./fixtures/leipheim-drive-2026-11-20.json.gz', import.meta.url).pathname;
const file = (mode === 'record' ? process.argv[3] : process.argv[2]) || pinned;
const keyOf = (url, init) => (init && init.method || 'GET') + ' ' + url + ' ' + createHash('sha1').update(String(init && init.body || '')).digest('hex').slice(0, 16);
const realFetch = globalThis.fetch, log = new Map();
let namingRequests = 0;
if(mode === 'record'){
  globalThis.fetch = async (url, init) => {
    const k = keyOf(String(url), init);
    try{ const r = await realFetch(url, init), buf = Buffer.from(await r.arrayBuffer());
      log.set(k, { s:r.status, t:r.headers.get('content-type') || '', b:buf.toString('base64') });
      return new Response(buf, { status:r.status, headers:{ 'content-type':r.headers.get('content-type') || '' } });
    }catch(e){ log.set(k, { err:String(e && e.message || e) }); throw e; }
  };
}else{
  const snap = JSON.parse(gunzipSync(readFileSync(file)).toString());
  globalThis.fetch = async (url, init) => {
    if(String(url).includes('photon.komoot.io') || decodeURIComponent(String(init?.body || '')).includes('node["place"')){
      namingRequests++;
    }
    const x = snap.requests[keyOf(String(url), init)];
    if(!x) throw new Error('not in the snapshot: ' + String(url).slice(0, 80));
    if(x.err) throw new Error(x.err);
    return new Response(Buffer.from(x.b, 'base64'), { status:x.s, headers:{ 'content-type':x.t } });
  };
}
const { createPlanService } = await import('../worker/src/plancore.js');
const start = [48.460716, 10.212487], h = m => Math.round(m / 6) / 10;
const service = createPlanService(null);
const args = { start, flyers:1, n:2, days:3, hours:9, quota:2500, travel:'zones', split:'even', exact:true, must:[], zone:null, side:[], mainName:'Leipheim',
  budget:{ strategy:'near-first', mode:'drive', tolerance:0, hours:32, driveMin:15, maxFlyers:10000 } };
const calculate = budget => service.plan({ ...args, budget }, () => {}, () => false);
const { plan } = await calculate(args.budget);
const b = plan.budget, v = b.drive;
const out = { stop:v.stop, full_min:v.full_min, next:v.next, rings:v.rings.map(r => [r.min, r.planned, r.mb]), flyers:plan.mailboxes,
  walk_h:h(b.work_minutes), ride_h:h(b.travel.minutes), total_min:b.actual_minutes, max_min:v.max_minutes, left_min:v.left_minutes,
  real_roads:v.real_roads, rides_known:b.travel.known, villages:v.villages.map(x => x.name + ' ' + x.min + ' Min.'), filled:v.filled,
  workers:plan.routes.map(r => ({ w:r.w + 1, walk_h:h(r.work_minutes), ride_h:h(r.ride_minutes), total_h:h(r.minutes), order:r.parts.map(p => p.place + ' ' + p.part).join(' → ') })),
  rides:b.travel.jumps.filter(j => !j.walk).map(j => j.from + ' → ' + j.to + ': ' + j.km + ' km, ' + j.min + ' Min.') };
console.log(JSON.stringify(out, null, 1));
if(mode === 'record'){
  if(!v.real_roads || !b.travel.known){ console.log('roads not reached – snapshot not written'); process.exit(3); }
  writeFileSync(file, gzipSync(JSON.stringify({ taken:new Date().toISOString(), start, requests:Object.fromEntries(log) })));
  console.log('snapshot written: ' + log.size + ' requests');
}else{
  assert.equal(namingRequests, 0, 'the route plan does not wait for place names');
  if(file === pinned){
    assert.ok(plan.mailboxes >= 5285, 'keep at least the original Leipheim coverage');
    // 27.11.: one line per person (no days) – 5 804 flyers in 1 896 min (before 5 851 in 1 916); the next street (2 min) was tried with
    // the real routes and brings no more flyers (v.topup), so ≥ 98 % of the 32 h is the bar now – the ceiling stays exact
    assert.ok(b.actual_minutes >= 1880 && b.actual_minutes <= 1920, 'use the budget without exceeding 32 hours: ' + b.actual_minutes);   // 24.11.: compact areas – 5 877 flyers in 1 908 min (before 5 813 in 1 917–1 920)
    assert.equal(v.max_minutes, 1920);
    assert.ok(plan.per_worker.every(m => m <= args.hours * 60 * args.days));
    assert.ok(Math.min(...plan.per_worker) >= .85 * Math.max(...plan.per_worker), 'balance the two tours');
  }
  // Cem's rules on the real data
  assert.ok(v.real_roads && b.travel.known, 'real roads in the snapshot');
  // 01.12.2026 (Asad): places whole, nearest first – no more "ring by ring" (that cut every village at its edge). The rings up to the
  // nearest places stay complete, and the same 32 h bring more flyers than the ring rule (5 804).
  const rings = v.rings;
  assert.ok(rings.filter(r => r.min <= 3).every(r => r.planned === r.mb), 'the first minutes (main town and the nearest places) complete');
  if(file === pinned) assert.ok(plan.mailboxes >= 5804, 'at least as many flyers as ring by ring: ' + plan.mailboxes);
  assert.ok(b.actual_minutes <= v.max_minutes, 'hours are a hard ceiling: ' + b.actual_minutes + ' ≤ ' + v.max_minutes);
  assert.ok(plan.mailboxes <= 10000 && v.stop === 'hours', 'stopped by the hours');
  assert.equal(b.actual_minutes, b.work_minutes + b.travel.minutes, 'every ride once');
  const cheapest = v.filled.next_cheapest;
  console.log(cheapest ? `next street of minute ${cheapest.ring}: ${cheapest.mb} mailboxes in ${cheapest.area}${cheapest.new_area ? ' (new area, incl. the ride)' : ''} would add ${cheapest.add_min} min – left ${v.left_minutes} min → ${cheapest.add_min <= v.left_minutes ? 'FITS' : 'does not fit'}` : 'no street left in the current ring');
  if(v.topup) console.log(`checked with the real routes: with that street ${v.topup.real_minutes} min for ${v.topup.real_flyers} flyers > ${v.max_minutes} → does not fit`);
  if(cheapest && v.left_minutes > 0 && cheapest.add_min > 0 && cheapest.add_min <= v.left_minutes) assert.ok(v.topup && (v.topup.stopped === 'passes' || v.topup.real_minutes > v.max_minutes || v.topup.real_flyers <= plan.mailboxes), 'a street of the current ring that fits by estimate must have been checked with the real routes (too long, or no more flyers)');
  if(process.env.FLYERMAP_CHECK_REPLAN){
    const saved = structuredClone(b.driveZone); // same shape as a grid sent from the admin to the worker
    assert.equal(saved._g, undefined);
    const { plan:replanned } = await calculate({ ...args.budget, _grid:saved });
    assert.ok(replanned.budget.travel.known);
    assert.deepEqual([replanned.mailboxes, replanned.budget.actual_minutes], [plan.mailboxes, b.actual_minutes]);
    assert.deepEqual(replanned.budget.travel.jumps.map(j => [j.min, j.km]), b.travel.jumps.map(j => [j.min, j.km]));
    console.log('saved grid: reapplied with the same real-road rides');
  }
  console.log('all ok');
}
