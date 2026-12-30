// Trips without a goal (30.12.2026, Nittenau): the ride to a place goes when all its checkpoints are removed. Run: node test/trips.mjs
import assert from 'node:assert/strict';
import { tripsLeft, minutesAt } from '../worker/src/trips.js';
const q = (x, y = 0) => [50 + x / 111195, 10 + y / 71500], street = (x, y) => Array.from({ length:21 }, (_, i) => q(x + i * 20, y));   // 400 m
const jump = l => l.map((p, i) => i ? p : [...p, 1]);
const A = street(0, 0), B = street(3000, 0), C = street(3000, 4000), D = street(7000, 0), path = [...A, ...jump(B), ...jump(C), ...jump(D)];   // indices 0–20, 21–41, 42–62, 63–83
const ride = (idx, from, to, a, b) => ({ idx, from, to, km:3, min:5, known:true, walk:false, geom:[a, b] });
const rides = [ride(21, 'A', 'B', A[20], B[0]), ride(42, 'B', 'C', B[20], C[0]), ride(63, 'C', 'D', C[20], D[0])];
const plan = { path, length_m:1600, mailboxes:60, days:[{ i0:0, i1:83, rides }] };
const rm = (...segs) => ({ ...plan, skipped:segs.map(([a, b]) => ({ removed:true, seg:[a, b], pl:path.length, pts:path.slice(a, b + 1).map(p => [p[0], p[1]]) })) });
const jumps = t => t.path.filter(p => p[2] === 1).length, is = (a, b, m = 30) => assert.ok(Math.hypot((a[0] - b[0]) * 111195, (a[1] - b[1]) * 71500) < m, a + ' / ' + b);
assert.equal(tripsLeft(plan).path, path, 'nothing removed: as before'); assert.equal(tripsLeft(plan).rides.length, 3);
let t = tripsLeft(rm([42, 62])); assert.equal(jumps(t), 2, 'C removed: no ride there'); assert.equal(t.rides[0].from, 'A'); is(t.path[2], B[20]); is(t.path[3], D[0]); assert.equal(t.rides[1].idx, 3); assert.equal(t.rides[1].known, false);
t = tripsLeft(rm([42, 50], [50, 62])); assert.equal(jumps(t), 2, 'removed checkpoint by checkpoint: the same');
t = tripsLeft(rm([21, 41], [42, 62], [63, 83])); assert.equal(jumps(t), 0, 'only A left: no ride at all');
t = tripsLeft(rm([0, 20])); assert.equal(jumps(t), 2, 'first place removed');
t = tripsLeft(rm([42, 52])); assert.equal(jumps(t), 3, 'half of C left: the ride stays'); is(t.path[3], C[10]);
t = tripsLeft({ ...rm([42, 62]), days:[{ i0:0, i1:83 }] }); assert.equal(jumps(t), 2, 'order without saved rides'); assert.equal(t.rides.length, 0);
// new pace: 1600 m at 2400 m / 30 min = 20 min + 60 mailboxes × 2 s + rides 15 min; half removed = half of the walking, fewer rides
assert.equal(minutesAt(plan, 2400, 2), 37);
assert.ok(Math.abs(minutesAt({ ...rm([42, 62], [63, 83]), mailboxes:30 }, 2400, 2) - 16) <= 1, 'removed streets are not counted again');
console.log('trips ok');
