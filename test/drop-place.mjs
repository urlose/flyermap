// ✕ on a place of the plan (30.12.2026, Nittenau): only that place goes, nothing is calculated again. Leipheim snapshot, offline.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const snap = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/leipheim-drive-2026-11-20.json.gz', import.meta.url))).toString());
const keyOf = (url, init) => (init && init.method || 'GET') + ' ' + url + ' ' + createHash('sha1').update(String(init && init.body || '')).digest('hex').slice(0, 16);
globalThis.fetch = async (url, init) => { const x = snap.requests[keyOf(String(url), init)]; if(!x) throw new Error('not in the snapshot: ' + String(url).slice(0, 80)); if(x.err) throw new Error(x.err);
  return new Response(Buffer.from(x.b, 'base64'), { status:x.s, headers:{ 'content-type':x.t } }); };
const { createPlanService } = await import('../worker/src/plancore.js');
const { dropPlaces } = await import('../worker/src/planedit.js');
const { budgetDays, planRows } = await import('../worker/src/budgetplan.js');
const { savedMailboxCounts } = await import('../worker/src/savecounts.js');
const start = [48.460716, 10.212487];
const run = async (budget, days = 3, hours = 9) => (await createPlanService(null).plan({ start, flyers:1, n:2, days, hours, quota:2500, travel:'zones', split:'even', exact:true, must:[], zone:null, side:[], mainName:'Leipheim',
  budget:{ strategy:'near-first', tolerance:0, hours:32, maxFlyers:10000, ...budget } }, () => {}, () => false)).plan;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ' / ' + b);
const D = (a, b) => { const r = Math.PI / 180, x = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
// everything in a plan has to fit together: that is what is saved and what the distributor sees
function sound(plan, what){
  let mb = 0;
  plan.routes.forEach((r, i) => {
    const L = r.path.length - 1; assert.equal(r.idx, i);
    r.path.forEach((p, k) => { assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1])); if(k && p[2] !== 1) assert.ok(D(r.path[k - 1], p) < 900, what + ': straight line of ' + Math.round(D(r.path[k - 1], p)) + ' m drawn at ' + k); });
    near(r.boxes.reduce((s, b) => s + b[2], 0), r.mailboxes, 1.5, what + ': mailboxes of route ' + i);
    assert.equal(r.days[0].i0, 0); assert.equal(r.days.at(-1).i1, L); r.days.forEach((x, k) => { if(k) assert.equal(x.i0, r.days[k - 1].i1); assert.ok(x.i1 > x.i0); });
    near(r.days.reduce((s, x) => s + x.minutes, 0), r.minutes, 3, what + ': minutes of the days'); near(r.days.reduce((s, x) => s + x.mailboxes, 0), r.mailboxes, 3, what + ': mailboxes of the days');
    r.steps.forEach(s => assert.ok(s[0] >= 0 && s[0] <= L));
    (r.jumps || []).forEach(j => { assert.ok(j.idx > 0 && j.idx <= L); assert.ok(r.parts.some(p => p.i0 === j.idx), what + ': a ride ends at its place'); });
    r.path.forEach((p, k) => { if(p[2] === 1) assert.ok(r.jumps.some(j => j.idx === k), what + ': jump without a transfer at ' + k); });
    mb += r.mailboxes; assert.ok(budgetDays(r, plan).length);
  });
  near(mb, plan.mailboxes, 1, what + ': total'); near(plan.budget.actual_minutes, plan.per_worker.reduce((a, x) => a + x, 0), 2, what + ': hours');
  assert.equal(planRows(plan, { taskId:null, counts:savedMailboxCounts(plan.routes).routes, colors:['x'] }).length, plan.routes.length);
}
const boxKeys = r => r.boxes.map(b => b.join()).join('|');

for(const [name, args] of [['one day line', [{ mode:'drive', driveMin:15 }]], ['short days', [{ mode:'drive', driveMin:15, hours:20 }, 3, 4]]]){
  const plan = await run(...args), before = JSON.stringify(plan.routes), vs = plan.budget.drive.villages; sound(plan, name + ' planned');
  assert.ok(vs.length >= 3);
  for(const v of vs){
    const t0 = performance.now(), { plan:q, kept } = dropPlaces(plan, [v], start), ms = performance.now() - t0; sound(q, name + ' without ' + v.name);
    assert.ok(ms < 1500, 'at once: ' + Math.round(ms) + ' ms');
    const lost = plan.routes.flatMap(r => r.parts).filter(p => p.place === v.name).reduce((s, p) => s + p.mb, 0);
    near(q.mailboxes, plan.mailboxes - lost, 1, 'only the mailboxes of ' + v.name + ' are gone');
    assert.ok(!q.routes.some(r => r.parts.some(p => p.place === v.name)) && !q.budget.drive.villages.some(x => x.name === v.name));
    // everybody else keeps every other place, in the same order; a person without the place keeps the same route
    kept.forEach((i, k) => { const a = plan.routes[i], z = q.routes[k]; assert.deepEqual(z.parts.map(p => p.place + p.part), a.parts.filter(p => p.place !== v.name).map(p => p.place + p.part)); assert.equal(z.w, a.w);
      if(!a.parts.some(p => p.place === v.name)) assert.equal(boxKeys(z), boxKeys(a)); });
    assert.ok(q.budget.actual_minutes < plan.budget.actual_minutes + 5, v.name + ': not longer than before');
  }
  assert.equal(JSON.stringify(plan.routes), before, 'the calculated plan itself is not changed (↩ needs it)');
  // several at once = one after the other; all villages out = the main town stays
  const two = dropPlaces(plan, vs.slice(0, 2), start).plan, step = dropPlaces(dropPlaces(plan, [vs[0]], start).plan, [vs[1]], start).plan;
  assert.equal(two.mailboxes, step.mailboxes); sound(step, name + ' one after the other');
  const all = dropPlaces(plan, vs, start).plan; sound(all, name + ' all out'); assert.ok(all.routes.every(r => r.parts.every(p => p.place === 'Leipheim')));
  console.log('ok  ', name, plan.mailboxes, '→', vs.length, 'villages, each alone and all:', all.mailboxes);
}
assert.equal(dropPlaces(await run({ mode:'drive', driveMin:15 }), [{ name:'Nirgendwo' }], start), null, 'unknown place: calculate as before');

// walking plan: the village is a stretch of one line (small made-up map: town at x 0…400 m, village street from 1000 m, more town behind)
{
  const q = x => [50 + x / 111195, 10.9], out = [], boxes = [];
  for(let x = 0; x <= 1400; x += 20) out.push(q(x)); for(let x = 1380; x >= 0; x -= 20) out.push(q(x));
  for(let x = 20; x <= 400; x += 20) boxes.push([...q(x), 2]); const a = boxes.length; for(let x = 1000; x <= 1400; x += 20) boxes.push([...q(x), 1]);
  const len = 2800, route = { w:0, idx:0, path:out, steps:[[0, 'start', 'A'], [60, 'S', 'B']], boxes, parts:[{ place:'M', part:1, i0:0, i1:out.length - 1 }], jumps:[], days:[{ i0:0, i1:out.length - 1, minutes:40, mailboxes:61, length_m:len, street_m:1400 }], mailboxes:61, minutes:40, work_minutes:40, ride_minutes:0, length_m:len, street_m:1400 };
  const v = { name:'V', cid:'1', bx:[boxes.map((_, i) => i).filter(i => i >= a)] };
  const plan = { routes:[route], mailboxes:61, per_worker:[40], split:[{ name:'M', flyers:61 }], budget:{ mode:'walk', max_minutes:60, target_minutes:60, walk:{ villages:[v] }, travel:{} } };
  const r = dropPlaces(plan, [v], start).plan; sound(r, 'walk');
  assert.equal(r.mailboxes, 40); assert.ok(r.routes[0].length_m < 950, 'the road to the village is not walked: ' + r.routes[0].length_m);
  assert.ok(r.budget.actual_minutes < 20); assert.equal(r.budget.walk.villages.length, 0);
  // the walk goes on behind the village: the way through stays
  const b2 = [...boxes, [...q(1900), 2], [...q(1920), 2]], p2 = []; for(let x = 0; x <= 1920; x += 20) p2.push(q(x));
  const through = { ...plan, routes:[{ ...route, path:p2, boxes:b2, mailboxes:65, days:[{ ...route.days[0], i1:p2.length - 1 }] }] };
  const t = dropPlaces(through, [v], start).plan; sound(t, 'walk through'); assert.equal(t.mailboxes, 44); near(t.routes[0].length_m, 1920, 5, 'way through the village kept');
  console.log('ok   walking plan: village out, dead-end road out, way through kept');
}
console.log('drop place ok');
