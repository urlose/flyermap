// 01.12.2026: every checkpoint has its own zone (position on the route); a piece of a checkpoint can be removed alone.
// 11.12.2026: a street walked there and back (dead end) is ONE checkpoint – two checkpoints never lie on top of each other.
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
ok(cps.length === 2, 'two checkpoints: the dead end (in and back) and the street east (' + cps.length + ')');
const [A, C] = cps;
ok(A.q0 === 0 && A.q1 === 80 && C.q0 === 80 && C.q1 === path.length - 1, 'A = way in + way back, C = east, no gap (' + cps.map(c => c.q0 + '–' + c.q1).join(', ') + ')');
const dens = r => Planner.densifyPath(r, 8).map(q => [q[0], q[1]]);
const ent = (c, k, extra) => ({ at:'t', by:'Admin', why:'Entfernt', removed:true, cp:'1.' + c.n, pts:dens(c.runs[k]), seg:c.rq[k], pl:path.length, ...extra });

// remove A (the whole dead end)
const pl = base(); pl.skipped = A.runs.map((r, k) => ent(A, k));
const cs = checkpoints(pl, () => false, 1000, true);
ok(cs[0].removed && !cs[1].removed, 'A is removed, C stays');
ok(Math.abs(len(cutRemoved(Planner.pathRuns(path), pl)) - 1000) < 30, 'route line without A = C (' + Math.round(len(cutRemoved(Planner.pathRuns(path), pl))) + ' m of 3000)');
ok(effPct(addSkips(Planner.makeTracker(path), pl, false), pl) === 0, 'progress 0 %');
ok(dayProgress(pl, Planner.makeTracker(path))[0] === 0, 'day progress 0 %');
ok(keptBoxes(pl).length < 5, 'houses of the dead end leave the order (' + keptBoxes(pl).length + ' of ' + boxes.length + ' kept)');
ok(cpEntries(pl, cs[0]).length === 1 && cpEntries(pl, cs[1]).length === 0, 'the entry belongs to A only');
ok(cutRemoved(addSkips(Planner.makeTracker(path), pl, false).runs(), pl).length === 0, 'no green line');

// close only the way back as done: A is half done, C untouched
const pl2 = base(); pl2.skipped = [{ at:'t', by:'Admin', why:'Erledigt', cp:'1.1', pts:dens(path.slice(40, 81)), seg:[40, 80], pl:path.length }];
const c2 = checkpoints(pl2, i => addSkips(Planner.makeTracker(path), pl2).isDone(i), 1000, true);
ok(!c2[0].done && c2[0].pct > 30 && c2[0].pct < 70 && c2[1].pct < 10, 'closing the way back: A ' + c2[0].pct + ' %, C ' + c2[1].pct + ' %');

// remove only a piece: the middle 400 m of C; the marker moves off the removed piece
const pl3 = base(), q = C.q0 + (C.q1 - C.q0) * .3, q2 = C.q0 + (C.q1 - C.q0) * .7;
pl3.skipped = [{ at:'t', by:'Admin', why:'Entfernt', removed:true, cp:'1.2', pts:[[51, 6 + 12 * 0.000357], [51, 6 + 28 * 0.000357]], seg:[q, q2], pl:path.length }];
const c3 = checkpoints(pl3, () => false, 1000, true);
ok(!c3[1].removed && Math.abs(c3[1].rmShare - .4) < .05, 'C stays, 40 % of it removed (' + Math.round(c3[1].rmShare * 100) + ' %)');
ok(c3[1].at[1] < 6 + 12 * 0.000357 || c3[1].at[1] > 6 + 28 * 0.000357, 'the marker of C is not on the removed piece');
const l3 = cutRemoved(Planner.pathRuns(path), pl3);
ok(Math.abs(len(l3) - 2600) < 30 && l3.length === 2, 'line has a gap of 400 m exactly (' + Math.round(len(l3)) + ' m, ' + l3.length + ' pieces)');

// the path was planned anew (other length): the position is not valid any more, the points decide (as before)
const pl4 = base(); pl4.skipped = [{ ...ent(A, 0), pl:path.length + 5 }];
ok(checkpoints(pl4, () => false, 1000, true)[0].removed, 'old / outdated entries: by points as before');

// removing a street takes out every pass over it: the middle 400 m of the way in → the same 400 m of the way back too
const pl5 = base(), qa = 12, qb = 28, tw = twinSegs(pl5, [qa, qb]);
ok(tw.length === 1 && tw[0][0] > 40 && tw[0][1] < 80, 'second pass found on the way back (' + tw.map(x => x.map(v => v.toFixed(2)).join('–')).join(', ') + ')');
pl5.skipped = [[qa, qb], ...tw].map(sg => ({ at:'t', by:'Admin', why:'Entfernt', removed:true, cp:'1.1', pts:segPts(pl5, sg), seg:sg, pl:path.length }));
const l5 = cutRemoved(Planner.pathRuns(path), pl5);
ok(Math.abs(len(l5) - 2200) < 30, 'both passes gone: ' + Math.round(len(l5)) + ' m of 3000 left');
const c5 = checkpoints(pl5, () => false, 1000, true);
ok(!c5[0].removed && !c5[1].removed, 'no checkpoint disappears (A ' + Math.round(c5[0].rmShare * 100) + ' %)');
ok(keptBoxes(pl5).length < boxes.length - 10, 'houses of the removed stretch leave the order (' + keptBoxes(pl5).length + ' of ' + boxes.length + ')');
ok(twinSegs(pl5, [C.q0, C.q0 + 0.2]).length === 0, 'a street that only crosses is no second pass');

// 11.12.2026: a checkpoint never goes across a car / bus jump
const pj = path.map(x => [...x]); pj[60] = [pj[60][0] + 0.05, pj[60][1], 1]; for(let i = 61; i < pj.length; i++) pj[i] = [pj[i][0] + 0.05, pj[i][1]];
const cj = checkpoints({ id:'j', path:pj, boxes:[], skipped:[], days:[{ i0:0, i1:pj.length - 1 }] }, () => false, 1000, true);
ok(cj.every(c => !pj.slice(c.q0 + 1, c.q1 + 1).some(x => x[2] === 1)), 'no checkpoint across the jump (' + cj.map(c => c.q0 + '–' + c.q1).join(', ') + ')');
process.exit(bad ? 1 : 0);
