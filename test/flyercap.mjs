// Smaller print run (worker/src/flyercap.js): allocation per place and which mailboxes stay. Run: node test/flyercap.mjs
import assert from 'node:assert/strict';
import { allocate, capPlan, chooseKeep, plannedBoxes } from '../worker/src/flyercap.js';
import { cellOf } from '../worker/src/zensus.js';

const sum = q => Object.values(q).reduce((a, b) => a + b, 0);
const C = { main:{ n:1000, main:true }, A:{ n:600 }, B:{ n:300 }, C:{ n:50 } }, D = { A:1, B:2, C:3 };   // A nearest, C farthest
let q = allocate(C, 1950, D);
assert.deepEqual(q, { main:1000, A:600, B:300, C:50 }, 'target above the plan: nothing cut');
q = allocate(C, 1700, D);
assert.deepEqual(q, { main:1000, A:600, B:300, C:0 }, 'whole places, nearest first; B whole: 200 over 1700 (≤ 15 %), C left out: ' + JSON.stringify(q));
q = allocate(C, 1610, D);
assert.deepEqual(q, { main:1000, A:600, B:0, C:50 }, 'B 290 over (> 15 %) and only 10 left for it: B left out, the small C whole (40 over ≤ 15 %): ' + JSON.stringify(q));
q = allocate({ main:{ n:1000, main:true }, A:{ n:2000 } }, 1800, { A:1 });
assert.deepEqual(q, { main:1000, A:800 }, 'A far too big but 800 left (≥ 30 %): its nearest part: ' + JSON.stringify(q));
q = allocate({ main:{ n:1000, main:true }, A:{ n:600 }, B:{ n:300 } }, 1500, { A:1, B:2 });
assert.deepEqual(q, { main:1000, A:600, B:0 }, 'the last place whole: 100 over a print run of 1500 (≤ 15 %)');
q = allocate({ main:{ n:5000, main:true }, A:{ n:300 }, B:{ n:200 } }, 5100, { A:1, B:2 });
assert.deepEqual(q, { main:5000, A:300, B:0 }, 'A whole (200 over 5100 ≤ 15 %), B left out');
q = allocate(C, 600, D);
assert.equal(Math.round(sum(q)), 600); assert.ok(q.main === 600 && q.A === 0, 'main town bigger than the print run: only the main town');
q = allocate({ main:{ n:100, main:true }, A:{ n:500 }, B:{ n:40 } }, 300, { A:2, B:1 });
assert.deepEqual(q, { main:100, B:40, A:160 }, 'nearest first (B), A far too big for the rest: its nearest part (160 ≥ 150)');

// boxes along a line north of the start: main town near, village A 3 km away
const start = [48.45, 10.22], at = (m, w = 1) => [start[0] + m / 111320, start[1], w];
const routes = [{ mailboxes:200, boxes:[...Array(100)].map((_, i) => at(i * 5)) }, { mailboxes:100, boxes:[...Array(100)].map((_, i) => at(3000 + i * 5)) }];
const cells = m => { const out = []; for(let i = 0; i < 6; i++){ const [a, b] = cellOf(...at(m + i * 100)); out.push(a, b); } return out; };
const places = [{ id:'M', lat:at(200)[0], lng:start[1], cells:cells(0) }, { id:'A', lat:at(3200)[0], lng:start[1], cells:cells(3000) }];
assert.equal(Math.round(plannedBoxes(routes).reduce((s, b) => s + b.w, 0)), 300, 'route mailboxes spread over the boxes');
const r = capPlan(routes, places, start, 230);
const rep = Object.fromEntries(r.report.map(x => [x.id, x]));
assert.equal(rep.M.full, 200); assert.equal(rep.M.keep, 200, 'main town keeps all');
assert.equal(rep.A.keep, 0, 'village (100) for a rest of 30: 70 over (> 15 %) and 30 not worth it – left out, no single street: ' + rep.A.keep);
const r2 = capPlan(routes, places, start, 290), rep2 = Object.fromEntries(r2.report.map(x => [x.id, x]));
assert.equal(rep2.A.keep, 100, 'village whole when it goes only a little over (300 for 290): ' + rep2.A.keep);
// a big building that does not fit is skipped; a smaller one farther on still fits
const keep = chooseKeep([{ k:'1', p:at(10), w:5, place:'X' }, { k:'2', p:at(20), w:50, place:'X' }, { k:'3', p:at(30), w:5, place:'X' }], { X:20 }, start);
assert.deepEqual([...keep], ['1', '3']);
console.log('all ok');
