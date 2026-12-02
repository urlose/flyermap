// removed sections (01.12.2026): not drawn as done, not counted in %, a walker can still be sent past them
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Planner = require('../admin/planner.js');
globalThis.Planner = Planner;
const { addSkips, effPct, cutRemoved, dayProgress } = await import('../worker/src/nav.js');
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
process.exit(bad ? 1 : 0);
