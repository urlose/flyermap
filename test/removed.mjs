// removed sections (01.12.2026): not drawn as done, not counted in %, a walker can still be sent past them
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Planner = require('../admin/planner.js');
globalThis.Planner = Planner;
const { addSkips, effPct, cutRemoved, dayProgress, restOf } = await import('../worker/src/nav.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if(!c) bad++; };
const path = []; for(let i = 0; i <= 200; i++) path.push([51 + i * 0.0001, 6.0]);           // ~2.2 km straight north
const S = Planner.makeTracker(path).samples.map(q => [q[0], q[1]]), half = S.slice(Math.floor(S.length / 2));   // the admin stores the section in 8 m steps along the route
const plan = { path, length_m:2200, skipped:[{ by:'Admin', why:'Entfernt', removed:true, cp:'1.2', pts:half }], days:[{ i0:0, i1:200 }] };
const tr = addSkips(Planner.makeTracker(path), plan);
ok(tr.pct() > 40, 'removed half counts as done for guidance (' + tr.pct() + ' %)');
ok(effPct(tr, plan) <= 2, 'nothing walked: progress ' + effPct(tr, plan) + ' %');
const trA = addSkips(Planner.makeTracker(path), plan, false);   // admin maps
ok(effPct(trA, plan) === 0, 'admin: nothing walked = 0 %');
const green = cutRemoved(trA.runs(), plan).reduce((s, r) => s + r.length, 0);
ok(green <= 3, 'no green line where the section was removed (' + green + ' points left)');
tr.addTrack(path.slice(0, 101));
ok(effPct(tr, plan) >= 95, 'the kept half walked: ' + effPct(tr, plan) + ' %');
ok(dayProgress(plan, Planner.makeTracker(path))[0] === 0, 'day progress without removed: 0 %');
const plan2 = { path, length_m:2200, skipped:[{ removed:true, pts:S }] };
ok(effPct(addSkips(Planner.makeTracker(path), plan2), plan2) === 100, 'everything removed: 100 %');
// "Noch offen" (29.12.2026, Eisfeld: 25 km shown, all of it removed): removed sections are never open
const fresh = (p, wr) => addSkips(Planner.makeTracker(p.path), p, wr), near = (a, b, tol) => Math.abs(a - b) <= tol;
for(const wr of [false, true]){   // the admin page does not mark removed sections in the tracker, the distributor's page does
  const who = wr ? 'distributor' : 'admin', one = { path, length_m:2200, minutes:30, skipped:plan.skipped, days:[{ i0:0, i1:200, length_m:2200, minutes:60 }] };
  let r = restOf(one, fresh(one, wr));
  ok(near(r.m, 1100, 40) && near(r.min, 30, 1), who + ': half removed, nothing walked = half open (' + Math.round(r.m) + ' m, ' + Math.round(r.min) + ' min)');
  // ±70 m: the tracker reaches up to 25 m past each end of the walked and of the removed piece
  const w = fresh(one, wr); w.addTrack(path.slice(0, 51)); r = restOf(one, w);
  ok(near(r.m, 550, 70) && near(r.min, 15, 3), who + ': half of the rest walked (' + Math.round(r.m) + ' m)');
  w.addTrack(path.slice(50, 101)); r = restOf(one, w);
  ok(r.m === 0 && r.min === 0 && r.days[0].pct >= 95, who + ': the kept half walked = nothing open');
  const two = { ...one, days:[{ i0:0, i1:100, length_m:1100, minutes:30 }, { i0:100, i1:200, length_m:1100, minutes:30 }] };
  r = restOf(two, fresh(two, wr));
  ok(near(r.m, 1100, 40) && r.days[1].m < 40, who + ': two days, the second one removed = only the first open (' + Math.round(r.m) + ' m)');
  const none = { path, length_m:2200, minutes:60 }; r = restOf(none, fresh(none, wr));
  ok(near(r.m, 2200, 1) && near(r.min, 60, .1), who + ': nothing removed, nothing walked = everything open');
}
// both pages use this one calculation
const { readFileSync } = await import('fs');
for(const f of ['admin.js', 'worker.js']){ const src = readFileSync(new URL('../worker/src/' + f, import.meta.url), 'utf8');
  ok(/restOf\(/.test(src) && !/length_m \|\| 0\) \* \(dp\[k\]/.test(src), f + ' uses restOf'); }
process.exit(bad ? 1 : 0);
