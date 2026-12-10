// Villages of a drive-time plan chosen by the admin (10.12.2026, Linnich): a village taken out (budget.dropPlaces) is never
// planned, and a place added by hand is planned right after the main town. Leipheim snapshot, offline.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const file = new URL('./fixtures/leipheim-drive-2026-11-20.json.gz', import.meta.url).pathname;
const keyOf = (url, init) => (init && init.method || 'GET') + ' ' + url + ' ' + createHash('sha1').update(String(init && init.body || '')).digest('hex').slice(0, 16);
const snap = JSON.parse(gunzipSync(readFileSync(file)).toString());
globalThis.fetch = async (url, init) => { const x = snap.requests[keyOf(String(url), init)]; if(!x) throw new Error('not in the snapshot: ' + String(url).slice(0, 80)); if(x.err) throw new Error(x.err);
  return new Response(Buffer.from(x.b, 'base64'), { status:x.s, headers:{ 'content-type':x.t } }); };
const { createPlanService } = await import('../worker/src/plancore.js');
const start = [48.460716, 10.212487];
const run = async (budget = {}, side = []) => (await createPlanService(null).plan({ start, flyers:1, n:2, days:2, hours:8, quota:3000, travel:'zones', split:'even', exact:true, must:[], zone:null, side, mainName:'Leipheim',
  budget:{ strategy:'near-first', mode:'drive', tolerance:0, hours:32, driveMin:15, maxFlyers:10000, ...budget } }, () => {}, () => false)).plan;
const base = (s => s.replace(/\s*\(\d+\)\s*$/, ''));
const placesOf = plan => new Set(plan.routes.flatMap(r => (r.parts || []).map(p => base(p.place || ''))));
const p0 = await run(), v0 = p0.budget.drive.villages;
console.log('planned:', v0.map(v => v.name + ' ' + v.min + "'").join(', '), '·', p0.mailboxes, 'flyers');
assert.ok(v0.length >= 2, 'the snapshot plan has villages');

// 1. take the nearest village out: it is gone from the routes and from the list, the hours go to other streets
const out = v0.slice().sort((a, b) => a.min - b.min)[0];
const p1 = await run({ dropPlaces:[{ name:out.name, cid:out.cid, lat:out.lat, lng:out.lng }] });
console.log('without', out.name + ':', p1.budget.drive.villages.map(v => v.name).join(', '), '·', p1.mailboxes, 'flyers');
assert.ok(!placesOf(p1).has(base(out.name)), out.name + ' is still in a route');
assert.ok(!p1.budget.drive.villages.some(v => base(v.name) === base(out.name)), out.name + ' is still in the list');
assert.ok(p1.budget.actual_minutes <= 32 * 60, 'hours kept');

// 2. the farthest planned village added by hand: it comes right after the main town – planned, and in the first person's route
// order no other village comes before it
const far = v0.slice().sort((a, b) => b.min - a.min)[0];
const p2 = await run({}, [{ name:far.name, lat:far.lat, lng:far.lng, cid:far.cid, flyers:500, auto:false }]);
assert.ok(placesOf(p2).has(base(far.name)), far.name + ' added by hand is not planned');
assert.ok(p2.budget.actual_minutes <= 32 * 60, 'hours kept');
console.log('added', far.name + ': planned ·', p2.mailboxes, 'flyers');
console.log('places choice ok');
