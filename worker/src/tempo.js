// Work pace from shift_stats (one row per worker, order and working day; written by the server after the shift): plain calculations, no page.
const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const moved = r => (+r.walk_m || 0) + (+r.fast_m || 0), moveS = r => (+r.walk_s || 0) + (+r.fast_s || 0);
// counts for averages: at least 1.5 h of work and GPS movement for 55 % of it (phone off, entered by hand → would only distort)
export const usable = r => r.work_s >= 5400 && moveS(r) + (+r.drive_s || 0) >= .55 * r.work_s;
// on foot: less than 10 % of the way at 7–14 km/h; fast: from 35 % on (bike, scooter, running)
export const modeOf = r => { const f = moved(r) ? r.fast_m / moved(r) : 0; return f >= .35 ? 'fast' : f >= .1 ? 'mixed' : 'foot'; };
export function agg(rows){
  const w = sum(rows, r => r.work_s), m = sum(rows, moved), s = sum(rows, moveS), b = sum(rows, r => r.boxes), q = (a, c) => c ? a / c : null;
  return { n:rows.length, hours:w / 3600, boxes:b, km:m / 1000, bph:q(b * 3600, w), kmh:q(m * 3.6, s), m30:q(m * 1800, w), perKm:q(b * 1000, m), pace:netPace(rows), h1000:b ? w / 3600 / b * 1000 : null,
    walk:sum(rows, r => r.walk_s), fast:sum(rows, r => r.fast_s), drive:sum(rows, r => r.drive_s), stop:sum(rows, r => r.stop_s), brk:sum(rows, r => r.break_s - (r.pause_back_s || 0)) };
}
// Pace for the planner, out of what was really walked: metres per 30 minutes without trips and without the 2 s per mailbox – the planner
// adds both itself (walkMin in admin/planner.js). Checked 02.01.2027 against 12 orders walked on foot: hours planned with it 1 % off in
// total (the quotas used until then: 17 % too short). The kind of area makes no difference here, going fast (bike, scooter) does.
export const BOX_SEC = 2;
export const netPace = rows => { const s = sum(rows, r => r.work_s - r.drive_s - BOX_SEC * r.boxes); return s > 0 ? sum(rows, moved) * 1800 / s : null; };
export const PACE_MIN = 8, PACE_LAST = 300;   // shifts needed for a suggestion; only the latest ones count, so it follows the team
export function recommend(rows){
  const ok = rows.filter(usable).sort((a, b) => a.work_day < b.work_day ? 1 : -1).slice(0, PACE_LAST), out = {};
  for(const k of ['foot', 'fast']){ const x = ok.filter(r => modeOf(r) === k), p = x.length >= PACE_MIN ? netPace(x) : null;
    out[k] = p ? { m:Math.min(6000, Math.max(1000, Math.round(p / 50) * 50)), n:x.length } : null; }
  return out;
}
export const ZONES = [60, 100, 150, Infinity];   // mailboxes per km walked: village · small town · town · dense town
export const zoneOf = perKm => perKm == null ? null : ZONES.findIndex(z => perKm < z);
const groups = (rows, k) => { const m = new Map(); for(const r of rows){ const x = k(r); if(!m.has(x)) m.set(x, []); m.get(x).push(r); } return m; };
export function tempo(rows){
  const ok = rows.filter(usable), zone = new Map();
  for(const [id, rs] of groups(ok, r => r.task_id || r.task_title)) zone.set(id, zoneOf(agg(rs).perKm));
  const zOf = r => zone.get(r.task_id || r.task_title), foot = ok.filter(r => modeOf(r) === 'foot');
  const zones = ZONES.map((_, z) => ({ z, ...agg(foot.filter(r => zOf(r) === z)) }));
  const modes = ['foot', 'mixed', 'fast'].map(k => ({ k, ...agg(ok.filter(r => modeOf(r) === k)) })).filter(x => x.n);
  // course of a shift: on foot, at least 4 h in motion, full hours only, always the same people up to the 4th hour
  const long = foot.filter(r => moveS(r) >= 14400), hours = [];
  for(let h = 0; h < 10; h++){ const x = long.flatMap(r => (r.hours || []).filter(q => q.h === h && q.s >= 2400)); if(x.length < 3) break;
    const s = sum(x, q => q.s); hours.push({ h:h + 1, n:x.length, bph:sum(x, q => q.b) * 3600 / s, kmh:sum(x, q => q.m) * 3.6 / s }); }
  const orders = [...groups(rows, r => r.task_id || r.task_title)].map(([id, rs]) => ({ id, title:rs[0].task_title, done:rs[0].done, last:rs.reduce((a, r) => r.work_day > a ? r.work_day : a, ''), zone:zone.get(id) ?? null, people:new Set(rs.map(r => r.worker_id)).size, rows:rs, skipped:rs.filter(r => !usable(r)).length, ...agg(rs.filter(usable)) }))
    .sort((a, b) => a.last < b.last ? 1 : -1);
  // people: compared with what the others reach in the same kind of area – a village never gives as many mailboxes per hour as a town
  const people = [...groups(ok, r => r.worker_id)].map(([id, rs]) => { let own = 0, exp = 0;
    for(const r of rs){ const o = ok.filter(x => x.worker_id !== id && zOf(x) === zOf(r)), a = agg(o); if(o.length < 3 || !a.bph) continue; own += r.boxes; exp += a.bph * r.work_s / 3600; }
    return { id, name:rs[0].name, rows:rs, rel:exp ? own / exp * 100 : null, mode:modeOf({ walk_m:sum(rs, r => r.walk_m), fast_m:sum(rs, r => r.fast_m) }), ...agg(rs) }; }).sort((a, b) => b.hours - a.hours);
  return { all:agg(ok), foot:agg(foot), zones, modes, hours, orders, people, skipped:rows.length - ok.length };
}
