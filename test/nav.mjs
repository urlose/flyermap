// Navigation position: a small gap left behind must not pull the guidance back, and a street walked earlier that runs
// close by must not catch the walker. Run: node test/nav.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const P = require('../admin/planner.js');
const { makeNav, rerouteDay } = await import('../worker/src/nav.js');
let fail = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if(!ok) fail++; };
const M = 1 / 111320, K = 1 / (111320 * Math.cos(52 * Math.PI / 180)), at = (x, y) => [52 + y * M, 8 + x * K];   // metres → lat/lng
// A: east 400 m along y=0, B: north 45 m, C: west 400 m along y=45 (parallel to A), D: north 300 m along x=0
const path = [at(0, 0), at(100, 0), at(200, 0), at(300, 0), at(400, 0), at(400, 45), at(300, 45), at(200, 45), at(100, 45), at(0, 45), at(0, 150), at(0, 345)];
const plan = { path, steps:[], days:[{ i0:0, i1:path.length - 1 }] };
const tr = P.makeTracker(path), nav = makeNav(plan); nav.setDoneCheck(i => tr.isDone(i));
let last = null;
const walk = (x0, y0, x1, y1, step = 6, gapFrom = null, gapTo = null) => {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step);
  for(let k = 1; k <= n; k++){
    const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n + (gapFrom != null && x >= gapFrom && x <= gapTo ? -60 : 0);   // a piece not recorded on the street (detour / bad GPS)
    const p = at(x, y); if(last) tr.markLine(last, p); else tr.mark(p); last = p; nav.locate(p[0], p[1]);
  }
};
walk(0, 0, 400, 0, 6, 150, 230);           // street A, 80 m of it not recorded
walk(400, 0, 400, 45);                      // B
walk(400, 45, 250, 45);                     // first part of C (parallel to A, 45 m away)
const posC = nav.pos;
check(posC > 5.4 && posC < 7.2, `on street C after walking part of it (pos ${posC.toFixed(2)}, C = 5…9)`);
// the app is reopened: old way started at the first gap (street A); now the last fix decides
const nav2 = makeNav(plan); nav2.setDoneCheck(i => tr.isDone(i)); nav2.setPosFromSample(tr.nextIndex());
const oldPos = nav2.pos; nav2.locate(last[0], last[1], true); nav2.locate(last[0], last[1]);
check(oldPos < 3, `old behaviour: first gap is on street A (pos ${oldPos.toFixed(2)})`);
check(nav2.pos > 5.4 && nav2.pos < 7.2, `after reopening the guidance stays on C (pos ${nav2.pos.toFixed(2)})`);
walk(250, 45, 0, 45); walk(0, 45, 0, 200);
check(nav.pos > 9.4, `continues onto D, not back to the gap on A (pos ${nav.pos.toFixed(2)})`);
// off the route: distance reported, position kept
const before = nav.pos, r = nav.locate(...at(200, 150)); check(r.off > 50 && nav.pos === before, `off the route: ${r.off} m, position kept`);
// the end of the day runs back along the street walked first: walking that street must not jump to the end ("day done")
{
  const pth = [at(0, 0), at(0, 300), at(300, 300), at(300, 350), at(0, 350), at(0, 0)], pl = { path:pth, steps:[], days:[{ i0:0, i1:pth.length - 1 }] };
  const t2 = P.makeTracker(pth), n2 = makeNav(pl); n2.setDoneCheck(i => t2.isDone(i)); let lp = null;
  for(let y = 6; y <= 200; y += 6){ const p = at(0, y); if(lp) t2.markLine(lp, p); else t2.mark(p); lp = p; n2.locate(p[0], p[1]); }
  check(n2.pos < 1, `walking the first street: still at the beginning of the day (pos ${n2.pos.toFixed(2)}), not at its end`);
  check(!n2.next(0).lastOfDay, 'no "day done" there');
}
// a street that belongs to the end of day 1 and to the start of day 2 (Sara, Herten): walking it on day 1 stays day 1
{
  const pth = [at(0, 0), at(300, 0), at(300, 200), at(0, 200), at(0, 400), at(300, 400), at(300, 200), at(0, 200), at(0, 0)];
  const pl = { path:pth, steps:[], days:[{ i0:0, i1:4 }, { i0:4, i1:8 }] };
  const t3 = P.makeTracker(pth), n3 = makeNav(pl); n3.setDoneCheck(i => t3.isDone(i)); let lp = null;
  const go = (x0, y0, x1, y1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6); for(let k = 1; k <= n; k++){ const p = at(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n); if(lp) t3.markLine(lp, p); else t3.mark(p); lp = p; n3.locate(p[0], p[1]); } };
  n3.setDay(0); go(0, 0, 300, 0); go(300, 0, 300, 200); go(300, 200, 150, 200);
  check(n3.pos >= 2 && n3.pos <= 4, `on the street shared by day 1 and day 2, day 1 is kept (pos ${n3.pos.toFixed(2)}, day 1 = 0…4)`);
  check(!n3.next(0).lastOfDay || n3.next(0).dist > 100, 'no "day 1 done" in the middle of it');
}
// re-route: a grid of 3 streets planned 1-2-3, the walker did street 3 first → the new route covers 1 and 2 and ends at the start
{
  const pth = [at(0, 0), at(200, 0), at(200, 60), at(0, 60), at(0, 120), at(200, 120), at(200, 180), at(0, 180), at(0, 0)];
  const pl = { path:pth, steps:[], days:[{ i0:0, i1:pth.length - 1 }] }, t4 = P.makeTracker(pth); let lp = null;
  const go = (x0, y0, x1, y1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6); for(let k = 1; k <= n; k++){ const p = at(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n); if(lp) t4.markLine(lp, p); else t4.mark(p); lp = p; } };
  go(0, 0, 0, 180); go(0, 180, 200, 180);   // up the side street to the last street and along it
  const r = rerouteDay(pl, 0, i => t4.isDone(i), lp);
  const covers = (y, x0, x1) => r.some((p, i) => i && Math.abs(p[0] - at(0, y)[0]) < 1e-6 && Math.abs(r[i - 1][0] - at(0, y)[0]) < 1e-6 && Math.abs(p[1] - r[i - 1][1]) > 0);
  check(r && covers(0) && covers(60) && covers(120), `new order covers the open streets (${r ? r.length : 0} points)`);
  const e = r[r.length - 1]; check(Math.abs(e[0] - pth[8][0]) < 1e-6 && Math.abs(e[1] - pth[8][1]) < 1e-6, 'and ends at the start point');
  check(Math.abs(r[0][0] - at(200, 180)[0]) < 1e-6, 'and begins where the walker is');
}
// sparse GPS (one point every 200 m along the street) still marks the street; a jump across a block does not
{
  const pth = [at(0, 0), at(600, 0), at(600, 300), at(0, 300)], t5 = P.makeTracker(pth);
  t5.addTrack([at(0, 3), at(200, -4), at(400, 5), at(600, 2)]);
  const a = t5.pct(); check(a >= 38, `points 200 m apart along the first street: ${a} % of the route marked (street = 40 %)`);
  const t6 = P.makeTracker(pth); t6.addTrack([at(0, 0), at(500, 300)]);
  check(t6.pct() < 10, `a straight jump across the block marks nothing in between (${t6.pct()} %)`);
}
// Dead end walked in and back on one long segment each way (08.12.2026): following the line exactly, the position must not
// slide back onto the way in (that made the app re-route for "walking back" again and again while the walker did it right)
{
  const pth = [at(0, 0), at(150, 0), at(150, 160), at(150, 0), at(300, 0), at(450, 0)];
  const pl = { path:pth, steps:[], days:[{ i0:0, i1:pth.length - 1 }] }, t7 = P.makeTracker(pth), nv = makeNav(pl); nv.setDoneCheck(i => t7.isDone(i));
  let prev = null, worst = 0, lastM = 0;
  const go = (x0, y0, x1, y1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8); for(let k = 1; k <= n; k++){ const p = at(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n); if(prev) t7.markLine(prev, p); else t7.mark(p); prev = p; nv.locate(p[0], p[1]); const m = nv.mAt(nv.pos); worst = Math.min(worst, m - lastM); lastM = m; } };
  go(0, 0, 150, 0); go(150, 0, 150, 160); go(150, 160, 150, 0); go(150, 0, 450, 0);
  check(worst > -15, `in and out of a dead end: the position never goes back along the line (worst step ${Math.round(worst)} m)`);
  check(nv.pos > 4.5, `at the end the position is on the last street (pos ${nv.pos.toFixed(2)})`);
}
// Re-routing: the open streets in one walk without going back to the start (a long street with two side streets)
{
  const pth = [at(0, 0), at(200, 0), at(200, 150), at(200, 0), at(400, 0), at(400, 150), at(400, 0)];
  const pl = { path:pth, steps:[], days:[{ i0:0, i1:pth.length - 1 }] }, t8 = P.makeTracker(pth);
  const np = rerouteDay(pl, 0, i => t8.isDone(i), at(0, 0), null);
  let L = 0; for(let i = 1; i < (np || []).length; i++) L += P.dist(np[i - 1], np[i]);
  check(np && L <= 860, `re-routed way covers both side streets in ${Math.round(L)} m (≤ 860 m: ends in the last side street, no walk back)`);
}
process.exit(fail ? 1 : 0);
