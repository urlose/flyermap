// Pauses of shifts (order page and worker page): when, how long, how it came about, why – a full admin can give a single pause back.
import { I, t } from './i18n.js';
import { sb, esc, fmtDT, errText } from './core.js';
import { modal, toast } from './ui.js';

const L = () => (['ru', 'en'].includes(I.lang) ? I.lang : 'de');
const TX = {
  de:{ title:'Pausen', none:'Keine Pausen.', sum:'{n} Pausen · {h}', sum1:'1 Pause · {h}', back:'{h} zurückgegeben', rest:'Weitere Pausen ohne Uhrzeit (vor dem 27.11.2026 oder von Hand geändert): {h}', running:'läuft seit {t}', min:'Min.', h:'Std.',
    button:'Selbst gedrückt', auto:'Automatisch, keine Bewegung', unsure:'Automatisch vom Handy oder verspätet gesendet', late:'Stillstand, später im GPS erkannt', noWhy:'kein Grund angegeben',
    give:'Zurückgeben', undo:'Wieder abziehen', given:'Zurückgegeben', giveT:'Pause zurückgeben', giveQ:'{s} zählen dann wieder als Arbeitszeit.', undoT:'Pause wieder abziehen', undoQ:'{s} werden wieder von der Arbeitszeit abgezogen.', reason:'Grund (Pflicht)', quick:['Hat gearbeitet', 'Falsche Pause', 'GPS oder Handy ausgefallen'], need:'Bitte einen Grund angeben.', cancel:'Abbrechen', closed:'Schicht während der Pause beendet von {n}, {t}', already:'Für diese Schicht wurden die Pausen schon ganz zurückgegeben.', saved:'Gespeichert',
    food:'Essen, Ausruhen', way:'Weg, Fahrt', flyers:'Flyer holen', phone:'Handy, Akku', work:'Habe gearbeitet', other:'Anderes', ask:'Warum Pause? (freiwillig)' },
  ru:{ title:'Паузы', none:'Пауз нет.', sum:'Пауз: {n} · {h}', sum1:'Пауз: 1 · {h}', back:'возвращено {h}', rest:'Ещё паузы без времени (до 27.11.2026 или изменены вручную): {h}', running:'идёт с {t}', min:'мин', h:'ч',
    button:'Нажал сам', auto:'Автоматически, нет движения', unsure:'Автоматически с телефона или отправлено с опозданием', late:'Стоял, найдено позже по GPS', noWhy:'причина не указана',
    give:'Отменить', undo:'Вычесть снова', given:'Отменена', giveT:'Отменить паузу', giveQ:'{s} снова будут считаться рабочим временем.', undoT:'Вычесть паузу снова', undoQ:'{s} снова будут вычтены из рабочего времени.', reason:'Причина (обязательно)', quick:['Работал', 'Неправильная пауза', 'Не работал GPS или телефон'], need:'Укажите причину.', cancel:'Закрыть', closed:'Смену во время паузы закрыл(а) {n}, {t}', already:'Паузы этой смены уже полностью возвращены.', saved:'Сохранено',
    food:'Еда, отдых', way:'Дорога', flyers:'За флаерами', phone:'Телефон, батарея', work:'Я работал', other:'Другое', ask:'Почему пауза? (по желанию)' },
  en:{ title:'Breaks', none:'No breaks.', sum:'{n} breaks · {h}', sum1:'1 break · {h}', back:'{h} given back', rest:'More breaks without a time (before 27 Nov 2026 or changed by hand): {h}', running:'running since {t}', min:'min', h:'h',
    button:'Pressed by the worker', auto:'Automatic, no movement', unsure:'Automatic on the phone or sent late', late:'Standing, found later in the GPS', noWhy:'no reason given',
    give:'Give back', undo:'Take off again', given:'Given back', giveT:'Give the break back', giveQ:'{s} count as working time again.', undoT:'Take the break off again', undoQ:'{s} are taken off the working time again.', reason:'Reason (required)', quick:['Was working', 'Wrong break', 'GPS or phone failed'], need:'Please enter a reason.', cancel:'Cancel', closed:'Shift ended during the break by {n}, {t}', already:'The breaks of this shift were already given back completely.', saved:'Saved',
    food:'Food, rest', way:'On the way', flyers:'Getting flyers', phone:'Phone, battery', work:'I was working', other:'Other', ask:'Why the break? (optional)' }
};
export const P = k => TX[L()][k];
const loc = () => I.lang === 'en' ? 'en-GB' : 'de-DE';
const dur = s => { const m = Math.round(s / 60); return s < 60 ? '< 1 ' + P('min') : m < 60 ? m + ' ' + P('min') : Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' ' + P('h'); };
const tm = d => new Date(d).toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit', timeZone:'Europe/Berlin' });
const span = p => p.from ? tm(p.from) + '–' + tm(+new Date(p.from) + p.s * 1000) : '–';
// one list out of the server's answer: grouped by person and day when several people are shown
export function groupPauses(data, routes, nameOf){
  const by = new Map(), rt = new Map(routes.map(r => [r.id, r])), day = r => new Date(r.started_at).toLocaleDateString('sv-SE', { timeZone:'Europe/Berlin' });
  const g = id => { const r = rt.get(id); if(!r) return null; const k = r.worker_id + '|' + day(r); if(!by.has(k)) by.set(k, { k, name:nameOf ? nameOf(r.worker_id) : '', day:day(r), items:[], closed:[], running:null, brk:0, listed:0, back:0 }); return by.get(k); };
  for(const x of data.routes || []){ const o = g(x.route); if(o){ o.brk += x.break_s || 0; o.back += Math.min(x.returned || 0, x.break_s || 0); } }
  for(const p of data.pauses || []){ const o = g(p.route); if(o){ o.items.push(p); o.listed += p.s; } }
  for(const p of data.running || []){ const o = g(p.route); if(o) o.running = p; }
  for(const c of data.closed || []){ const o = g(c.route); if(o) o.closed.push(c); }
  return [...by.values()].filter(o => o.items.length || o.closed.length || o.running || o.brk >= 60).sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : a.name.localeCompare(b.name));
}
// opt: nameOf(worker id) → list of several people · edit → the admin may give pauses back · done() after a change
export async function pausesBox(box, routes, opt = {}){
  const open = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.k));
  const { data, error } = routes.length ? await sb.rpc('route_pauses', { p_routes:routes.map(r => r.id) }) : { data:{} };
  if(!box.isConnected || (opt.still && !opt.still())) return; box.hidden = false;
  if(error){ box.innerHTML = `<p class="err small">${esc(errText(error))}</p>`; return; }
  const gs = groupPauses(data || {}, routes, opt.nameOf);
  const row = p => `<div class="pz-row ${p.back ? 'pz-back' : ''}"><div class="pz-t"><b>${esc(span(p))}</b><span>${esc(dur(p.s))}</span></div>
    <div class="grow"><span>${esc(P(p.how))}</span><small class="${p.why ? '' : 'muted'}">${esc(p.why ? P(p.why) : P('noWhy'))}</small>${p.back ? `<small class="ok-text">✓ ${esc(P('given'))} · ${esc(p.by || '')} · ${esc(fmtDT(p.at))}</small><small class="muted">${esc(String(p.note || '').replace(/^Pause[^:]*(:\d\d[^:]*){0,2}: /, ''))}</small>` : ''}</div>
    ${opt.edit ? `<button class="btn ghost small" data-pz="${p.id}" data-undo="${p.back ? 1 : ''}">${esc(P(p.back ? 'undo' : 'give'))}</button>` : ''}</div>`;
  const inner = g => `${g.running ? `<div class="pz-row"><div class="pz-t"><b>${esc(tm(g.running.from))}–…</b></div><div class="grow"><span>${esc(P(g.running.how))}</span><small>${esc(P('running').replace('{t}', tm(g.running.from)))}${g.running.why ? ' · ' + esc(P(g.running.why)) : ''}</small></div></div>` : ''}${g.items.map(row).join('')}${g.closed.map(c => `<p class="small muted pz-rest">${esc(P('closed').replace('{n}', c.by || '?').replace('{t}', fmtDT(c.at)))}</p>`).join('')}${g.brk - g.listed >= 60 ? `<p class="small muted pz-rest">${esc(P('rest').replace('{h}', dur(g.brk - g.listed)))}</p>` : ''}`;
  const sum = g => P(g.items.length === 1 ? 'sum1' : 'sum').replace('{n}', g.items.length).replace('{h}', dur(g.brk)) + (g.back >= 30 ? ' · ' + P('back').replace('{h}', dur(g.back)) : '');
  box.innerHTML = !gs.length ? (opt.nameOf ? `<p class="muted small">${esc(P('none'))}</p>` : '')
    : opt.nameOf ? `<div class="list-card">${gs.map(g => `<details class="pz-grp" data-k="${esc(g.k)}" ${open.has(g.k) ? 'open' : ''}><summary class="lc-row"><span class="grow"><b>${esc(g.name)}</b><small class="muted">${esc(new Date(g.day + 'T12:00:00').toLocaleDateString(loc(), { weekday:'short', day:'2-digit', month:'2-digit' }))} · ${esc(sum(g))}</small></span><span class="pz-chev" aria-hidden="true">›</span></summary><div class="pz-list">${inner(g)}</div></details>`).join('')}</div>`
    : `<b class="small">${esc(P('title'))}</b><p class="small muted" style="margin:0">${esc(sum(gs[0]))}</p><div class="pz-list">${gs.map(inner).join('')}</div>`;
  const byId = new Map((data.pauses || []).map(p => [String(p.id), p]));
  box.querySelectorAll('[data-pz]').forEach(b => b.onclick = () => ask(byId.get(b.dataset.pz), !!b.dataset.undo, async () => { if(opt.done) await opt.done(); if(box.isConnected) await pausesBox(box, routes, opt); }));
}
function ask(p, undo, done){
  const mo = modal(`<h2>${esc(P(undo ? 'undoT' : 'giveT'))}</h2><p><b>${esc(span(p))}</b> · ${esc(P(p.how))}${p.why ? ' · ' + esc(P(p.why)) : ''}</p><p class="muted small">${esc(P(undo ? 'undoQ' : 'giveQ').replace('{s}', dur(p.s)))}</p>
    ${undo ? '' : `<div class="chips">${P('quick').map(q => `<button class="chip" type="button" data-q>${esc(q)}</button>`).join('')}</div>`}
    <label class="f" for="pzR">${esc(P('reason'))}</label><textarea class="in" id="pzR" rows="2" maxlength="400"></textarea>
    <button class="btn primary" id="pzGo" style="margin-top:12px">${esc(P(undo ? 'undoT' : 'giveT'))}</button><button class="btn ghost" id="pzNo">${esc(P('cancel'))}</button><div class="err" id="pzErr" role="alert"></div>`);
  const $ = s => mo.querySelector(s);
  mo.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { $('#pzR').value = b.textContent; });
  $('#pzNo').onclick = () => mo.remove();
  $('#pzGo').onclick = async () => {
    const why = $('#pzR').value.trim(); if(why.length < 3){ $('#pzErr').textContent = P('need'); return; }
    const go = $('#pzGo'); go.disabled = true;
    const { error } = await sb.rpc('admin_return_pause', { p_pause:p.id, p_reason:why, p_undo:undo });
    if(error){ go.disabled = false; $('#pzErr').textContent = /already_returned/.test(error.message || '') ? P('already') : /below_zero/.test(error.message || '') ? t('adjBelowZero') : errText(error); return; }
    mo.remove(); toast(P('saved')); await done();
  };
}
/* worker app: why this pause (voluntary). "I was working" only for an automatic pause */
export const WHY = ['food', 'way', 'flyers', 'phone', 'other'];
export const whyHtml = r => `<div class="pz-why" role="group" aria-label="${esc(P('ask'))}"><span class="small muted">${esc(P('ask'))}</span><div class="chips">${[...(r.autoPaused ? ['work'] : []), ...WHY].map(k => `<button type="button" class="chip ${r.pauseWhy === k ? 'on' : ''}" aria-pressed="${r.pauseWhy === k}" data-why="${k}">${esc(P(k))}</button>`).join('')}</div></div>`;
