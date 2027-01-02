// Working hours (01.01.2027): the pause is taken off exactly, in the working days as in the rating and the statistics (SQL: break_s in
// seconds). Run: node test/work-hours.mjs
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../worker/src/' + f, import.meta.url), 'utf8'), w = src('workdays.js');
const code = w.replace(/^import .*$/gm, '').replace(/^export /gm, '');
const { workMin, groupDays, brkMin } = new Function('t', 'esc', 'fmtDist', 'fmtHm', 'loc', code + '; return { workMin, groupDays, brkMin };')(x => x, x => x, x => x, x => x, () => 'de-DE');
const day = (from, to, break_s, x = {}) => ({ id:from, worker_id:'w', started_at:'2027-01-01T' + from + ':00Z', ended_at:'2027-01-01T' + to + ':00Z', break_s, ...x });
const sql = r => (new Date(r.ended_at) - new Date(r.started_at)) / 1000 - r.break_s + (r.adj_s || 0) - (r.together_s || 0);
for(const r of [day('08:40', '17:08', 6105), day('08:00', '16:00', 3540), day('08:00', '16:00', 3600), day('08:00', '16:00', 4500), day('08:00', '16:00', 7300, { adj_s:600, together_s:300 }), day('08:00', '16:00', 0)])
  assert.ok(Math.abs(workMin(r) * 60 - sql(r)) < 1, 'same as the statistics with a pause of ' + r.break_s + ' s');
assert.equal((workMin(day('08:40', '17:08', 6105)) / 60).toFixed(1), '6.8'); assert.equal(brkMin(day('08:40', '17:08', 6105)), 102);
const g = groupDays([day('12:00', '16:00', 2400), day('08:00', '11:00', 2400)]); assert.equal(g.length, 1); assert.equal(Math.round(workMin(g[0])), 340, 'two sessions of a day: both pauses exactly');
assert.equal(workMin(day('08:00', '08:10', 3000)), 0, 'never below zero');
const ms = src('worker.js').match(/const workMs = [^\n]+/)[0], now = Date.now();   // the clock of the distributor
assert.equal(new Function('W', ms + ' return workMs();')({ route:{ paused:true, pausedAt:now, startedAt:now - 8 * 3600e3, breakMs:6105e3 } }), 8 * 3600e3 - 6105e3);
console.log('work hours ok');
