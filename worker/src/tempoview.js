// Statistics → "Arbeitstempo": how people work (pace, mailboxes per hour, kind of area, course of a shift), per order and per person.
import { I } from './i18n.js';
import { sb, esc, fmtN } from './core.js';
import { tempo, agg, usable, modeOf, recommend } from './tempo.js';

const L = () => (['ru', 'en'].includes(I.lang) ? I.lang : 'de');
const TX = {
  de:{ tab1:'Übersicht', tab2:'Arbeitstempo', done:'Fertige Aufträge', all:'Alle', none:'Noch keine beendeten Schichten.', noneDone:'Noch kein fertiger Auftrag mit Daten.', shifts:'Schichten', notCounted:'{n} nicht in den Schnitten (unter 1,5 Std. oder zu wenig GPS)',
    bph:'Briefkästen pro Std.', kmh:'km/h in Bewegung, zu Fuß', m30:'Empfohlenes Tempo zu Fuß, m in 30 Min.', h1000:'Std. pro 1.000 Briefkästen',
    zoneT:'Nach Gebiet, zu Fuß', zoneS:'Briefkästen pro Stunde. Die Gehgeschwindigkeit steht darunter.', z:['Dorf, Streusiedlung', 'Kleinstadt', 'Stadt', 'Dichte Stadt'], zr:['unter 60 pro km', '60–100 pro km', '100–150 pro km', 'ab 150 pro km'],
    modeT:'Zu Fuß oder schneller', modeS:'Meter in 30 Minuten, ohne Fahrten und ohne 2 Sek. pro Briefkasten. So rechnet auch der Plan.', foot:'Zu Fuß', mixed:'Gemischt', fast:'Schnell (7–14 km/h)', quota:'Quote der Aufträge', 
    hourT:'Verlauf der Schicht, zu Fuß', hourS:'Briefkästen pro Stunde in der 1., 2., 3. … Stunde in Bewegung', hourL:'{h}. Std.',
    timeT:'Wofür die Arbeitszeit draufgeht', walk:'Gehen', run:'Schnell', drive:'Fahrt', stop:'Stehen oder kein GPS', brk:'Pause',
    ordT:'Aufträge', ordS:'Antippen zeigt jede Schicht.', pplT:'Mitarbeiter', pplS:'„Vergleich“: 100 % = so viele Briefkästen pro Stunde wie die anderen in gleichen Gebieten.', rel:'Vergleich', hours:'Std.', boxes:'Briefkästen', perH:'pro Std.', kmhS:'km/h', perKm:'pro km', area:'Gebiet', day:'Tag', time:'Zeit', who:'Mitarbeiter', order:'Auftrag', running:'läuft', short:'nicht im Schnitt',
    note:'Briefkasten = Haus, an dem jemand im Umkreis von 35 m vorbeigegangen ist, nur einmal gezählt. Eine Schätzung, kein Nachweis der Zustellung. Zeiten ohne Handkorrekturen; nur zurückgegebene Pausen zählen mit.' },
  ru:{ tab1:'Обзор', tab2:'Темп работы', done:'Готовые заказы', all:'Все', none:'Законченных смен пока нет.', noneDone:'Готовых заказов с данными пока нет.', shifts:'Смен', notCounted:'{n} не входят в средние (меньше 1,5 ч или мало GPS)',
    bph:'Ящиков в час', kmh:'км/ч в движении, пешком', m30:'Рекомендуемый темп пешком, м за 30 мин', h1000:'Часов на 1 000 ящиков',
    zoneT:'По типу района, пешком', zoneS:'Ящиков в час. Ниже указана скорость ходьбы.', z:['Деревня, хутора', 'Маленький город', 'Город', 'Плотный город'], zr:['до 60 на км', '60–100 на км', '100–150 на км', 'от 150 на км'],
    modeT:'Пешком или быстрее', modeS:'Метров за 30 минут, без поездок и без 2 сек на ящик. Так же считает и план.', foot:'Пешком', mixed:'Смешанно', fast:'Быстро (7–14 км/ч)', quota:'Норма заказов',
    hourT:'Ход смены, пешком', hourS:'Ящиков в час в 1-й, 2-й, 3-й … час движения', hourL:'{h}-й ч',
    timeT:'На что уходит рабочее время', walk:'Ходьба', run:'Быстро', drive:'Езда', stop:'Стоит или нет GPS', brk:'Пауза',
    ordT:'Заказы', ordS:'Нажмите, чтобы увидеть каждую смену.', pplT:'Работники', pplS:'«Сравнение»: 100 % = столько же ящиков в час, сколько у других в таких же районах.', rel:'Сравнение', hours:'ч', boxes:'Ящики', perH:'в час', kmhS:'км/ч', perKm:'на км', area:'Район', day:'День', time:'Время', who:'Работник', order:'Заказ', running:'идёт', short:'не в среднем',
    note:'Ящик = дом, мимо которого прошли не дальше 35 м; считается один раз. Это оценка, а не доказательство доставки. Время без ручных поправок, учитываются только возвращённые паузы.' },
  en:{ tab1:'Overview', tab2:'Work pace', done:'Finished orders', all:'All', none:'No finished shifts yet.', noneDone:'No finished order with data yet.', shifts:'Shifts', notCounted:'{n} not in the averages (under 1.5 h or too little GPS)',
    bph:'Mailboxes per hour', kmh:'km/h in motion, on foot', m30:'Suggested pace on foot, m in 30 min', h1000:'Hours per 1,000 mailboxes',
    zoneT:'By kind of area, on foot', zoneS:'Mailboxes per hour. Walking speed below.', z:['Village, scattered', 'Small town', 'Town', 'Dense town'], zr:['under 60 per km', '60–100 per km', '100–150 per km', '150+ per km'],
    modeT:'On foot or faster', modeS:'Metres in 30 minutes, without trips and without 2 s per mailbox. The plan calculates the same way.', foot:'On foot', mixed:'Mixed', fast:'Fast (7–14 km/h)', quota:'Quota of the orders',
    hourT:'Course of a shift, on foot', hourS:'Mailboxes per hour in the 1st, 2nd, 3rd … hour in motion', hourL:'Hour {h}',
    timeT:'Where the working time goes', walk:'Walking', run:'Fast', drive:'Driving', stop:'Standing or no GPS', brk:'Break',
    ordT:'Orders', ordS:'Tap to see every shift.', pplT:'Workers', pplS:'“Compared”: 100 % = as many mailboxes per hour as the others in the same kind of area.', rel:'Compared', hours:'h', boxes:'Mailboxes', perH:'per hour', kmhS:'km/h', perKm:'per km', area:'Area', day:'Day', time:'Time', who:'Worker', order:'Order', running:'running', short:'not in average',
    note:'Mailbox = a house somebody passed within 35 m, counted once. An estimate, not proof of delivery. Times without manual corrections; only returned breaks count.' }
};
const T = k => TX[L()][k], loc = () => I.lang === 'en' ? 'en' : 'de-DE';
const n0 = v => v == null ? '–' : Math.round(v).toLocaleString(loc()), n1 = v => v == null ? '–' : (+v).toLocaleString(loc(), { minimumFractionDigits:1, maximumFractionDigits:1 });
const dayTxt = d => new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString(I.lang === 'en' ? 'en-GB' : 'de-DE', { day:'2-digit', month:'2-digit' });
const clock = d => d ? new Date(d).toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit', timeZone:'Europe/Berlin' }) : '';
export const tabsHtml = on => `<div class="tp-tabs"><div class="seg-row" role="tablist">${['tab1', 'tab2'].map((k, i) => `<button class="seg-b ${on === i ? 'on' : ''}" role="tab" aria-selected="${on === i}" data-sttab="${i}">${esc(T(k))}</button>`).join('')}</div></div>`;

const PARTS = [['walk', 'walk', 1], ['fast', 'run', 2], ['drive', 'drive', 3], ['stop', 'stop', 0]];
function split(a, h){ const tot = PARTS.reduce((s, [k]) => s + a[k], 0) || 1;
  return `<div class="tp-split" style="height:${h}px">${PARTS.filter(([k]) => a[k] / tot > .004).map(([k, l, c]) => `<i class="tp-c${c}" style="flex:${(a[k] / tot).toFixed(4)}" title="${esc(T(l))}: ${n0(a[k] / tot * 100)} % · ${n1(a[k] / 3600)} ${esc(T('hours'))}"></i>`).join('')}</div>`; }
const legend = a => { const tot = PARTS.reduce((s, [k]) => s + a[k], 0) || 1; return `<div class="tp-legend">${PARTS.map(([k, l, c]) => `<span><i class="tp-c${c}"></i>${esc(T(l))} <b>${n0(a[k] / tot * 100)} %</b></span>`).join('')}</div>`; };
const hbar = (label, sub, v, max, tip) => `<div class="tp-row" title="${esc(tip)}"><div class="tp-lab"><b>${esc(label)}</b><small>${esc(sub)}</small></div><div class="tp-track"><i style="width:${v ? Math.max(1.5, v / max * 100) : 0}%"></i></div><b class="tp-val">${n0(v)}</b></div>`;
function columns(hours){
  const max = Math.max(...hours.map(x => x.bph)), step = [50, 100, 200, 250, 500, 1000].find(s => max / s <= 4) || 2000, top = Math.ceil(max / step) * step, ticks = []; for(let v = 0; v <= top; v += step) ticks.push(v);
  return `<div class="tp-cols"><div class="tp-grid">${ticks.map(v => `<span style="bottom:${v / top * 100}%"><em>${n0(v)}</em></span>`).join('')}</div>
    <div class="tp-bars">${hours.map(x => `<div title="${esc(T('hourL').replace('{h}', x.h))}: ${n0(x.bph)} ${esc(T('perH'))} · ${n1(x.kmh)} ${esc(T('kmhS'))} · ${esc(T('shifts'))}: ${x.n}"><b>${n0(x.bph)}</b><i style="height:${x.bph / top * 100}%"></i></div>`).join('')}</div></div>
    <div class="tp-x">${hours.map(x => `<span>${esc(T('hourL').replace('{h}', x.h))}<small>${n1(x.kmh)} ${esc(T('kmhS'))}</small></span>`).join('')}</div>`;
}
const th = a => `<tr>${a.map((x, i) => `<th class="${i ? 'r' : ''}">${esc(x)}</th>`).join('')}</tr>`;
const modeTxt = k => T(k);
// the shifts behind an order or a person
function detail(rows, by){
  return `<div class="tp-detail">${[...rows].sort((a, b) => a.work_day < b.work_day ? 1 : -1).map(r => { const a = agg([r]);
    return `<div class="tp-shift"><div class="tp-sh"><b>${esc(by === 'order' ? r.name : r.task_title || '–')}</b><span>${esc(dayTxt(r.work_day))} · ${esc(clock(r.started_at))}–${esc(clock(r.ended_at))}</span></div>
      <div class="tp-nums"><span><b>${n0(a.bph)}</b> ${esc(T('perH'))}</span><span><b>${n1(a.kmh)}</b> ${esc(T('kmhS'))}</span><span><b>${n0(a.boxes)}</b> ${esc(T('boxes'))}</span><span><b>${n1(a.hours)}</b> ${esc(T('hours'))}</span><span>${esc(T('brk'))} <b>${n1(a.brk / 3600)}</b> ${esc(T('hours'))}</span><span>${esc(modeTxt(modeOf(r)))}</span>${usable(r) ? '' : `<span class="tp-out">${esc(T('short'))}</span>`}</div>
      ${split(a, 8)}</div>`; }).join('')}</div>`;
}
const st = { only:true };
export async function viewTempo(box){
  const rows = []; for(let from = 0; ; from += 1000){   // the server gives at most 1,000 rows at once
    const { data, error } = await sb.from('shift_stats').select('id,worker_id,task_id,task_title,work_day,started_at,ended_at,break_s,pause_back_s,work_s,walk_s,walk_m,fast_s,fast_m,drive_s,drive_m,stop_s,boxes,quota_m30,hours,workers(name),tasks(status)').order('id', { ascending:true }).range(from, from + 999);
    if(!box.isConnected) return;
    if(error){ box.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
    rows.push(...data.map(r => ({ ...r, name:(r.workers && r.workers.name) || '?', done:!r.tasks || r.tasks.status !== 'open' }))); if(data.length < 1000) break; }
  const draw = () => {
    const use = st.only ? rows.filter(r => r.done) : rows, x = tempo(use), head = `<div class="chips tp-filter">${[[true, 'done'], [false, 'all']].map(([v, k]) => `<button class="chip ${st.only === v ? 'on' : ''}" aria-pressed="${st.only === v}" data-only="${v ? 1 : ''}">${esc(T(k))}</button>`).join('')}</div>`;
    if(!x.orders.length){ box.innerHTML = head + `<p class="muted">${esc(T(rows.length ? 'noneDone' : 'none'))}</p>`; bind(); return; }
    const zMax = Math.max(1, ...x.zones.map(z => z.bph || 0)), quotas = use.map(r => r.quota_m30).filter(Boolean), q = quotas.length ? quotas.reduce((a, v) => a + v, 0) / quotas.length : null, mMax = Math.max(1, q || 0, ...x.modes.map(m => m.pace || 0));
    const tile = (v, l) => `<div class="stat-t"><span>${esc(l)}</span><b>${v}</b></div>`;
    box.innerHTML = `${head}
      <p class="small muted">${esc(T('shifts'))}: ${x.all.n} · ${n0(x.all.hours)} ${esc(T('hours'))}${x.skipped ? ' · ' + esc(T('notCounted').replace('{n}', x.skipped)) : ''}</p>
      <div class="stat-grid">${tile(n0(x.all.bph), T('bph'))}${tile(n1(x.foot.kmh), T('kmh'))}${tile(n0((recommend(rows).foot || {}).m), T('m30'))}${tile(n1(x.all.h1000), T('h1000'))}</div>
      <div class="st-two">
        <div class="card st-card"><h3>${esc(T('zoneT'))}</h3><p class="small muted tp-sub">${esc(T('zoneS'))}</p>${x.zones.map(z => hbar(T('z')[z.z], `${T('zr')[z.z]}${z.n ? ` · ${n1(z.kmh)} ${T('kmhS')}` : ''}`, z.bph, zMax, `${T('shifts')}: ${z.n} · ${n1(z.hours)} ${T('hours')}`)).join('')}</div>
        <div class="card st-card"><h3>${esc(T('modeT'))}</h3><p class="small muted tp-sub">${esc(T('modeS'))}</p>${x.modes.map(m => hbar(T(m.k), `${T('shifts')}: ${m.n} · ${n0(m.bph)} ${T('boxes')} ${T('perH')}`, m.pace, mMax, `${n1(m.kmh)} ${T('kmhS')}`)).join('')}${q ? `<p class="small muted tp-quota">${esc(T('quota'))}: <b>${n0(q)} m</b></p>` : ''}</div>
      </div>
      ${x.hours.length > 2 ? `<div class="card st-card tp-gap"><h3>${esc(T('hourT'))}</h3><p class="small muted tp-sub">${esc(T('hourS'))}</p>${columns(x.hours)}</div>` : ''}
      <div class="card st-card tp-gap"><h3>${esc(T('timeT'))}</h3>${split(x.all, 24)}${legend(x.all)}</div>
      <h2 class="sec">${esc(T('ordT'))}</h2><p class="small muted tp-sub">${esc(T('ordS'))}</p>
      <div class="card tp-table"><table>${th([T('order'), T('perH'), T('kmhS'), T('boxes'), T('hours'), T('perKm'), T('area')])}
        ${x.orders.map((o, i) => `<tr><td><button class="link" data-open="o${i}" aria-expanded="false">${esc(o.title || '–')}</button><small>${esc(dayTxt(o.last))} · ${esc(T('shifts'))}: ${o.rows.length}${o.done ? '' : ' · ' + esc(T('running'))}</small></td>${[n0(o.bph), n1(o.kmh), n0(o.boxes), n1(o.hours), n0(o.perKm), o.zone == null ? '–' : esc(T('z')[o.zone])].map(v => `<td class="r">${o.n ? v : '–'}</td>`).join('')}</tr><tr hidden id="o${i}"><td colspan="7">${detail(o.rows, 'order')}</td></tr>`).join('')}</table></div>
      <h2 class="sec">${esc(T('pplT'))}</h2><p class="small muted tp-sub">${esc(T('pplS'))}</p>
      <div class="card tp-table"><table>${th([T('who'), T('rel'), T('perH'), T('kmhS'), T('hours'), T('shifts'), ''])}
        ${x.people.map((p, i) => `<tr><td><button class="link" data-open="p${i}" aria-expanded="false">${esc(p.name)}</button></td>${[p.rel == null ? '–' : n0(p.rel) + ' %', n0(p.bph), n1(p.kmh), n1(p.hours), p.n, esc(T(p.mode))].map(v => `<td class="r">${v}</td>`).join('')}</tr><tr hidden id="p${i}"><td colspan="7">${detail(p.rows, 'person')}</td></tr>`).join('')}</table></div>
      <p class="small muted">${esc(T('note'))}</p>`;
    bind();
  };
  const bind = () => {
    box.querySelectorAll('[data-only]').forEach(b => b.onclick = () => { st.only = !!b.dataset.only; draw(); });
    box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const r = box.querySelector('#' + b.dataset.open); r.hidden = !r.hidden; b.setAttribute('aria-expanded', String(!r.hidden)); });
  };
  draw();
}
