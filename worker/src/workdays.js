// Working days (routes) – shared by the admin (Mitarbeiter › Arbeitstage) and the worker app (Profil › Meine Arbeit, 07.12.2026),
// so both sides always show the same times and kilometres for a day.
import { t } from './i18n.js';
import { esc, fmtDist, fmtHm, loc } from './core.js';

export const dayKey = r => new Date(r.started_at).toLocaleDateString('sv-SE');   // local YYYY-MM-DD
// net working time: start to end minus breaks, plus a correction by the admin (adj_s; the GPS times stay as recorded)
// pause of a day: counted exactly, to the second (01.01.2027, Asad: everywhere and for everybody, past days too – before, from an hour on only
// full hours were taken off, so the working days showed more than the rating and the statistics of the same person)
export const pauseMin = sec => Math.max(0, sec || 0) / 60;   // minutes
// minus the time walked together with a colleague on the colleague's route (together_s, counted there)
export const rawMin = r => ((r.ended_at ? new Date(r.ended_at) : Date.now()) - new Date(r.started_at)) / 60000 + (r.adj_s || 0) / 60 - (r.together_s || 0) / 60;
export const workMin = r => r._min != null ? r._min : Math.max(0, rawMin(r) - pauseMin(r.break_s));
// several sessions of one person on one day (Feierabend + start again, app restarted …) are one working day:
// one line, one map, distances and times added up. id = first session (newest first lists stay newest first).
export function groupDays(routes){
  const groups = new Map();
  for(const r of routes || []){
    const k = r.worker_id + '|' + dayKey(r); let g = groups.get(k);
    if(!g){ g = { ...r, ids:[], _routes:[], distance_m:0, break_s:0, together_s:0, adj_s:0, _min:0, _raw:0 }; groups.set(k, g); }
    g.ids.push(r.id); g._routes.push(r); g.distance_m += r.distance_m || 0; g.break_s += r.break_s || 0; g.together_s += r.together_s || 0; g.adj_s += r.adj_s || 0; g._raw += rawMin(r); g._min = Math.max(0, g._raw - pauseMin(g.break_s));
    if(new Date(r.started_at) < new Date(g.started_at)) g.started_at = r.started_at;
    if(!r.ended_at) g.ended_at = null; else if(g.ended_at && new Date(r.ended_at) > new Date(g.ended_at)) g.ended_at = r.ended_at;
    if(!g.place && r.place) g.place = r.place; if(!g.plan_id && r.plan_id) g.plan_id = r.plan_id;
    if(r.track_deleted_at == null) g.track_deleted_at = null;
  }
  return [...groups.values()];
}
// place of a working day + order name, without repeats: "Rosenhammer, Weidenberg · Weidenberg 1" instead of
// "Rosenhammer, Weidenberg · Weidenberg 1 · Weidenberg (Tag 1)" (the "(Tag 1)" of a merged order was wrong on every other day)
export const placeTxt = r => { const pl = String(r.place || ''), low = pl.toLowerCase(), seen = new Set();
  const parts = String(r.task_title || '').split(' · ').map(x => x.replace(/\s*\(Tag \d+\)\s*$/i, '').trim()).filter(x => { const k = x.toLowerCase(); if(!x || seen.has(k) || low.split(/,\s*/).includes(k)) return false; seen.add(k); return true; });
  return [pl, ...parts].filter(Boolean).join(' · '); };
export const hhmm = d => new Date(d).toLocaleTimeString(loc(), { hour:'2-digit', minute:'2-digit' });
// pause of a working day in minutes (also a pause that is running right now)
export const brkMin = r => Math.round(pauseMin(r.break_s));
export const brkTxt = min => min >= 1 ? ' · ' + t('pauseLbl') + ' ' + fmtHm(min) + ' ' + t('h') : '';
// a correction in minutes as +7 Min. / −1:45 Std. (decimal hours like 0,1 were misread)
export const adjTxt = min => { const m = Math.round(Math.abs(min)); return (min > 0 ? '+' : '−') + (m < 60 ? m + ' ' + t('min') : Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' ' + t('h')); };
export const dayLine = (r, cls) => `<button class="row-line rbtn ${cls || ''}" data-r="${r.id}" data-w="${r.worker_id}"><div class="rb-main"><b>${esc(new Date(r.started_at).toLocaleDateString(loc(), { weekday:'short', day:'2-digit', month:'2-digit', year:'2-digit' }))} · ${esc(hhmm(r.started_at))}–${esc(r.ended_at ? hhmm(r.ended_at) : t('active'))}</b><small data-place="${r.id}">${esc(placeTxt(r) || '…')}</small></div><span>${esc(fmtDist(r.distance_m || 0))} · ${esc(fmtHm(workMin(r)) + ' ' + t('h') + brkTxt(brkMin(r)))}${r.adj_s ? `<em class="tg-badge">${esc(t('adjBadge', { m:adjTxt(r.adj_s / 60) }))}</em>` : ''}${r.together_s >= 60 ? `<em class="tg-badge">${esc(t('togetherBadge', { m:Math.round(r.together_s / 60) }))}</em>` : ''}</span></button>`;
export const daysSum = list => list.length ? t(list.length === 1 ? 'daysSum1' : 'daysSum', { n:list.length, km:fmtDist(list.reduce((a, r) => a + (r.distance_m || 0), 0)), h:fmtHm(list.reduce((a, r) => a + workMin(r), 0)) }) : '';
