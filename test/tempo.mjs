// work pace statistics (worker/src/tempo.js)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tempo, usable, modeOf, zoneOf, recommend, netPace } from '../worker/src/tempo.js';
const F = createRequire(import.meta.url)('./ui/fixtures.cjs'), rows = F.tables.shift_stats.map(r => ({ ...r, name:r.workers.name, done:r.tasks.status !== 'open' }));
const x = tempo(rows);
assert.equal(x.skipped, 1); assert.equal(x.all.n, 11);                         // the 50-minute shift is not in the averages
assert.equal(usable({ work_s:20000, walk_s:3000, fast_s:0, drive_s:0 }), false);  // phone off most of the day
assert.deepEqual([40, 80, 120, 200, null].map(zoneOf), [0, 1, 2, 3, null]);
assert.equal(modeOf({ walk_m:3000, fast_m:7000 }), 'fast');
assert.ok(x.zones[0].bph < x.zones[2].bph && x.zones[2].bph < x.zones[3].bph);
assert.ok(x.zones.reduce((s, z) => s + z.n, 0) === x.foot.n);
// in the village fewer mailboxes per hour, but compared with the others there the worker is normal
const w4 = tempo(rows.filter(r => r.task_id === 't3')).people.find(p => p.id === 'w4'); assert.ok(w4.rel > 80 && w4.rel < 120);
assert.equal(tempo(rows.filter(r => r.task_id === 't6')).people[0].rel, null);   // too few others: no comparison
assert.deepEqual(tempo([]).orders, []);
// suggested pace: the planner's own formula backwards – hours planned with it are the hours really worked
const shift = (i, x = {}) => ({ work_day:'2027-01-' + String(i % 28 + 1).padStart(2, '0'), work_s:18000, walk_s:16000, walk_m:16000, fast_s:0, fast_m:0, drive_s:600, boxes:1200, ...x });
const foot = Array.from({ length:9 }, (_, i) => shift(i)), rec = recommend(foot);
assert.equal(rec.foot.m, 1900); assert.equal(rec.foot.n, 9); assert.equal(rec.fast, null);      // 16000 m in 15000 s → 1920, rounded to 50
const P = netPace(foot), planned = 16000 / P * 30 * 60 + 1200 * 2 + 600; assert.ok(Math.abs(planned - 18000) < 1);
assert.equal(recommend(foot.slice(0, 7)).foot, null);                                             // too few shifts: no suggestion
const fast = Array.from({ length:8 }, (_, i) => shift(i, { walk_m:6000, walk_s:6000, fast_m:20000, fast_s:10000 })); assert.ok(recommend([...foot, ...fast]).fast.m > rec.foot.m && recommend([...foot, ...fast]).foot.m === rec.foot.m);
console.log('tempo ok');
