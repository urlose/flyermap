// work pace statistics (worker/src/tempo.js)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tempo, usable, modeOf, zoneOf } from '../worker/src/tempo.js';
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
console.log('tempo ok');
