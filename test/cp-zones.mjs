// 01.12.2026: every checkpoint has its own zone (position on the route). A street walked there and back (dead end):
// removing / closing the outward checkpoint must not touch the one coming back; a piece of a checkpoint can be removed alone.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Planner = require('../admin/planner.js'); globalThis.Planner = Planner;
const { checkpoints, addSkips, effPct, cutRemoved, keptBoxes, cpEntries, removedMask, dayProgress, twinSegs, segPts } = await import('../worker/src/nav.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if(!c) bad++; };
const hav = (a, b) => 111320 * Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180));
const len = runs => runs.reduce((s, r) => { for(let i = 1; i < r.length; i++) s += hav(r[i - 1], r[i]); return s; }, 0);
// 1 km north (25 m steps), the same street back, then 1 km east: 3 checkpoints of ~1 km
const path = []; for(let i = 0; i <= 40; i++) path.push([51 + i * 0.000225, 6]);
for(let i = 39; i >= 0; i--) path.push([51 + i * 0.000225, 6]);
for(let i = 1; i <= 40; i++) path.push([51, 6 + i * 0.000357]);
const boxes = []; for(let i = 0; i <= 40; i++) boxes.push([51 + i * 0.000225, 6.0002, 1]);   // houses along the dead-end street
const base = () => ({ id:'p', path, boxes, skipped:[], days:[{ i0:0, i1:path.length - 1 }] });
const pl0 = base(), cps = checkpoints(pl0, () => false, 1000, true);
ok(cps.length === 3, 'three checkpoints (' + cps.length + ')');
const [A, B, C] = cps;
ok(A.q0 === 0 && Math.abs(A.q1 - B.q0) < 1e-9 && Math.abs(B.q1 - C.q0) < 1e-9, 'zones follow each other without gap');
const dens = r => Planner.densifyPath(r, 8).map(q => [q[0], q[1]]);
const ent = (c, k, extra) => ({ at:'t', by:'Admin', why:'Entfernt', removed:true, cp:'1.' + c.n, pts:dens(c.runs[k]), seg:c.rq[k], pl:path.length, ...extra });

// remove A (the way into the dead end)
const pl = base(); pl.skipped = A.runs.map((r, k) => ent(A, k));
const cs = checkpoints(pl, () => false, 1000, true);
ok(cs[0].removed, 'A is removed');
ok(!cs[1].removed && !cs[2].removed, 'B (same street, back) and C stay');
const lineB = cutRemoved(Planner.pathRuns(path), pl);
ok(Math.abs(len(lineB) - 2000) < 30, 'route line without A = B + C (' + Math.round(len(lineB)) + ' m of 3000)');
const tr = addSkips(Planner.makeTracker(path), pl);
const m = removedMask(pl), nA = [...m].filter(Boolean).length;
ok(tr.doneCount() <= nA + 2, 'guidance: only A counts as passed (' + tr.doneCount() + ' samples, A ' + nA + ')');
ok(effPct(addSkips(Planner.makeTracker(path), pl, false), pl) === 0, 'progress 0 %');
ok(dayProgress(pl, Planner.makeTracker(path))[0] === 0, 'day progress 0 %');
ok(keptBoxes(pl).length === boxes.length, 'houses of the street stay in the order – B still passes them (' + keptBoxes(pl).length + ')');
ok(cpEntries(pl, cs[0]).length === 1 && cpEntries(pl, cs[1]).length === 0, 'the entry belongs to A only');
// tracker lines drawn green: nothing
ok(cutRemoved(addSkips(Planner.makeTracker(path), pl, false).runs(), pl).length === 0, 'no green line');

// close B as done (not removed): A stays open
const pl2 = base(); pl2.skipped = B.runs.map((r, k) => ({ ...ent(B, k), removed:undefined, why:'Erledigt' }));
const c2 = checkpoints(pl2, i => addSkips(Planner.makeTracker(path), pl2).isDone(i), 1000, true);
ok(c2[1].done && !c2[0].done && c2[0].pct < 10, 'closing B does not close A (A ' + c2[0].pct + ' %, B ' + c2[1].pct + ' %)');

// remove only a piece: the middle 400 m of C
const pl3 = base(), q = C.q0 + (C.q1 - C.q0) * .3, q2 = C.q0 + (C.q1 - C.q0) * .7;
pl3.skipped = [{ at:'t', by:'Admin', why:'Entfernt', removed:true, cp:'1.3', pts:[[51, 6 + 12 * 0.000357], [51, 6 + 28 * 0.000357]], seg:[q, q2], pl:path.length }];
const c3 = checkpoints(pl3, () => false, 1000, true);
ok(!c3[2].removed && Math.abs(c3[2].rmShare - .4) < .05, 'C stays, 40 % of it removed (' + Math.round(c3[2].rmShare * 100) + ' %)');
const l3 = cutRemoved(Planner.pathRuns(path), pl3);
ok(Math.abs(len(l3) - 2600) < 30 && l3.length === 2, 'line has a gap of 400 m exactly (' + Math.round(len(l3)) + ' m, ' + l3.length + ' pieces)');

// the path was planned anew (other length): the position is not valid any more, the points decide (as before)
const pl4 = base(); pl4.skipped = [{ ...ent(A, 0), pl:path.length + 5 }];
ok(checkpoints(pl4, () => false, 1000, true)[1].removed, 'old / outdated entries: by points as before (B goes with A)');

// removing a street takes out every pass over it: the middle 400 m of the way in → the same 400 m of the way back too
const pl5 = base(), qa = A.q0 + (A.q1 - A.q0) * .3, qb = A.q0 + (A.q1 - A.q0) * .7, tw = twinSegs(pl5, [qa, qb]);
ok(tw.length === 1 && tw[0][0] > B.q0 && tw[0][1] < B.q1, 'second pass found in B (' + tw.map(x => x.map(v => v.toFixed(2)).join('–')).join(', ') + ')');
pl5.skipped = [[qa, qb], ...tw].map(sg => ({ at:'t', by:'Admin', why:'Entfernt', removed:true, cp:'1.1', pts:segPts(pl5, sg), seg:sg, pl:path.length }));
const l5 = cutRemoved(Planner.pathRuns(path), pl5);
ok(Math.abs(len(l5) - 2200) < 30, 'both passes gone: ' + Math.round(len(l5)) + ' m of 3000 left');
const c5 = checkpoints(pl5, () => false, 1000, true);
ok(!c5[0].removed && !c5[1].removed && !c5[2].removed, 'no checkpoint disappears (A ' + Math.round(c5[0].rmShare * 100) + ' %, B ' + Math.round(c5[1].rmShare * 100) + ' %)');
ok(keptBoxes(pl5).length < boxes.length - 10, 'houses of the removed stretch leave the order (' + keptBoxes(pl5).length + ' of ' + boxes.length + ')');
ok(twinSegs(pl5, [C.q0, C.q0 + 0.2]).length === 0, 'a street that only crosses is no second pass');
process.exit(bad ? 1 : 0);
