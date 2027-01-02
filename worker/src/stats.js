// Analytics: per-worker rating + "Geprüft" badge (automatic or set by the admin) and the company's statistics tab.
import { t } from './i18n.js';
import { I } from './i18n.js';
import { sb, esc, fmtN } from './core.js';
import { shell, topbar, statusPill, toast } from './ui.js';
import { tabsHtml, viewTempo } from './tempoview.js';

const L = () => (['ru', 'en'].includes(I.lang) ? I.lang : 'de');
const TX = {
  de:{ cmpPrev:'Vorherige {n} Tage', cmpNo:'Vergleich nur für 14 und 30 Tage (es sind die letzten 60 Tage gespeichert).', cmpToday:'Gezählt werden beendete Arbeitstage; heute läuft noch.', cmpPart:'Vorzeitraum unvollständig: Daten erst ab {d}', cmpNone:'Noch keine Daten für den Vorzeitraum', tab:'Statistik', ok:'Geprüft', orders:'Aufträge', done:'erledigt', days:'Arbeitstage', hours:'Std.', km:'km', pace:'Tempo zur Quote', cancels:'Absagen', late:'zu spät', skips:'„Nicht nötig“',
    rating:'Bewertung', auto:'Automatisch', yes:'Geprüft', no:'Nicht geprüft', autoHint:'Automatisch geprüft: ≥ 3 erledigte Aufträge, Tempo ≥ 80 % der Quote, keine späte Absage in 60 Tagen.',
    month:'Top 5 diesen Monat', tasks:'Aufträge', flyers:'Flyer', per1000:'Std. / 1.000 Flyer', people:'Pers.', none:'Noch keine Daten.', total:'Gesamt', h1000Hint:'Weniger Stunden pro 1.000 Flyer = wirtschaftlicher. ● ≤ 3 gut · ▲ 3–5 mittel · ■ > 5 teuer.', perDay:'pro Tag', lastN:'letzte {n} Tage', kmh:'km pro Std.', activeDays:'Arbeitstage', peopleMax:'Max. Personen/Tag', weekdays:'Wochentage (Std.)', daysShort:'Tage', running:'läuft', status:'Status', table:'Tabelle', sum:'Summe', avgDay:'Ø pro Arbeitstag', peopleL:'Personen', noWork:'Kein Arbeitstag', perDayT:'Verlauf pro Tag' },
  ru:{ cmpPrev:'Предыдущие {n} дн.', cmpNo:'Сравнение только для 14 и 30 дней (хранятся последние 60 дней).', cmpToday:'Считаются законченные рабочие дни; сегодняшний ещё идёт.', cmpPart:'Прошлый период неполный: данные только с {d}', cmpNone:'Нет данных за прошлый период', tab:'Статистика', ok:'Проверен', orders:'Заказы', done:'выполнено', days:'Рабочие дни', hours:'ч', km:'км', pace:'Темп к квоте', cancels:'Отказы', late:'поздно', skips:'«Не нужно»',
    rating:'Оценка', auto:'Автоматически', yes:'Проверен', no:'Не проверен', autoHint:'Автоматически «проверен»: ≥ 3 выполненных заказа, темп ≥ 80 % квоты, нет поздних отказов за 60 дней.',
    month:'Топ-5 за этот месяц', tasks:'Заказы', flyers:'Флаеры', per1000:'ч / 1 000 флаеров', people:'чел.', none:'Пока нет данных.', total:'Всего', h1000Hint:'Меньше часов на 1 000 флаеров = выгоднее. ● ≤ 3 хорошо · ▲ 3–5 средне · ■ > 5 дорого.', perDay:'в день', lastN:'последние {n} дн.', kmh:'км в час', activeDays:'Рабочих дней', peopleMax:'Макс. людей в день', weekdays:'Дни недели (ч)', daysShort:'дн.', running:'идёт', status:'Статус', table:'Таблица', sum:'Сумма', avgDay:'Ø за рабочий день', peopleL:'Люди', noWork:'Не рабочий день', perDayT:'По дням' },
  en:{ cmpPrev:'Previous {n} days', cmpNo:'Comparison only for 14 and 30 days (the last 60 days are stored).', cmpToday:'Finished working days count; today is still running.', cmpPart:'Previous period incomplete: data only from {d}', cmpNone:'No data for the previous period yet', tab:'Statistics', ok:'Verified', orders:'Orders', done:'finished', days:'Working days', hours:'h', km:'km', pace:'Pace vs quota', cancels:'Cancellations', late:'late', skips:'“Not needed”',
    rating:'Rating', auto:'Automatic', yes:'Verified', no:'Not verified', autoHint:'Verified automatically: ≥ 3 finished orders, pace ≥ 80 % of quota, no late cancellation in 60 days.',
    month:'Top 5 this month', tasks:'Orders', flyers:'Flyers', per1000:'h / 1,000 flyers', people:'pers.', none:'No data yet.', total:'Total', h1000Hint:'Fewer hours per 1,000 flyers = more economical. ● ≤ 3 good · ▲ 3–5 medium · ■ > 5 costly.', perDay:'per day', lastN:'last {n} days', kmh:'km per hour', activeDays:'Working days', peopleMax:'Max. people/day', weekdays:'Weekdays (h)', daysShort:'days', running:'running', status:'Status', table:'Table', sum:'Total', avgDay:'Ø per working day', peopleL:'People', noWork:'No work', perDayT:'Per day' },
};
export const S = k => TX[L()][k];
const n1 = x => (+x || 0).toLocaleString(I.lang === 'en' ? 'en' : 'de-DE', { maximumFractionDigits:1 });

/* ---------- worker rating ---------- */
export const STATS = { byId:new Map(), at:0 };
export async function loadWorkerStats(force){
  if(!force && Date.now() - STATS.at < 60e3) return STATS.byId;
  const { data, error } = await sb.rpc('worker_stats'); if(error) return STATS.byId;
  STATS.byId = new Map((data || []).map(x => [x.id, x])); STATS.at = Date.now(); return STATS.byId;
}
export const isVerified = id => !!(STATS.byId.get(id) || {}).verified;
export const okBadge = id => isVerified(id) ? `<span class="ok-badge" title="${esc(S('ok'))}">✓ ${esc(S('ok'))}</span>` : '';
// "2 Aufträge erledigt · 28,1 Std. · Tempo 145 %" (German nouns stay capitalised, singular for one order)
const doneTxt = n => ({ de:`${n} ${n === 1 ? 'Auftrag' : 'Aufträge'} erledigt`, en:`${n} ${n === 1 ? 'order' : 'orders'} done`, ru:`выполнено заказов: ${n}` })[L()];
const paceTxt = p => ({ de:'Tempo', en:'pace', ru:'темп' })[L()] + ' ' + p + ' %';
export const shortLine = id => { const s = STATS.byId.get(id); if(!s || !s.days) return ''; return `${doneTxt(s.done)} · ${n1(s.hours)} ${S('hours')}${s.pace != null ? ' · ' + paceTxt(s.pace) : ''}`; };

export function workerStatsHtml(id){
  const s = STATS.byId.get(id); if(!s) return '';
  const tile = (k, v, sub) => `<div class="stat-t"><span>${esc(k)}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const mode = s.manual == null ? 'auto' : s.manual ? 'yes' : 'no';
  return `<div class="sec-row" style="display:flex;align-items:center;gap:10px"><h2 class="sec" style="margin:0">${esc(S('rating'))}</h2>${okBadge(id)}</div>
    <div class="card" style="display:block;padding:16px">
      <div class="stat-grid">
        ${tile(S('orders'), s.orders, `${s.done} ${esc(S('done'))}`)}${tile(S('hours'), n1(s.hours), `${s.days} ${esc(S('daysShort'))}`)}${tile(S('km'), n1(s.km))}${tile(S('pace'), s.pace != null ? s.pace + ' %' : '–')}
      </div>
      <p class="small muted" style="margin:10px 2px 0">${esc(S('cancels'))}: <b style="color:var(--color-text)">${s.cancels}</b>${s.late ? ` (${s.late} ${esc(S('late'))})` : ''} · ${esc(S('skips'))}: <b style="color:var(--color-text)">${s.skips}</b></p>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:16px"><b style="font-size:14px">${esc(S('status'))}</b>
        <div class="seg-row" role="radiogroup">${['auto', 'yes', 'no'].map(m => `<button class="seg-b ${m === mode ? 'on' : ''}" data-ver="${m}" role="radio" aria-checked="${m === mode}">${esc(S(m))}</button>`).join('')}</div></div>
      <p class="small muted" style="margin:10px 0 0">${esc(S('autoHint'))}</p>
    </div>`;
}
export function bindWorkerStats(id, reload){
  document.querySelectorAll('[data-ver]').forEach(b => b.onclick = async () => {
    const v = b.dataset.ver === 'auto' ? null : b.dataset.ver === 'yes';
    const { error } = await sb.rpc('set_verified', { p_worker:id, p_v:v }); if(error) return toast(error.message);
    await loadWorkerStats(true); reload && reload();
  });
}

/* ---------- company statistics tab ---------- */
const DAY = 864e5, iso = d => new Date(d).toLocaleDateString('sv-SE');
const locale = () => I.lang === 'en' ? 'en' : I.lang === 'ru' ? 'ru' : 'de-DE';
// last n days, missing days = 0
function series(daily, key, n){ const by = new Map(daily.map(x => [String(x.d).slice(0, 10), +x[key] || 0])), out = []; for(let k = n - 1; k >= 0; k--){ const d = iso(Date.now() - k * DAY); out.push({ d, v:by.get(d) || 0 }); } return out; }
function spark(pts, w = 220, h = 46){
  const max = Math.max(1, ...pts.map(p => p.v)), dx = w / Math.max(1, pts.length - 1), y = v => h - 4 - (v / max) * (h - 10);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(i * dx).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:${h}px;display:block;margin-top:10px" aria-hidden="true"><path d="${d}L${w},${h}L0,${h}Z" fill="rgba(255,255,255,.18)"/><path class="fm-draw" pathLength="2000" d="${d}" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}
// interactive daily chart: one measure at a time (one axis), bars per day, crosshair + tooltip with all values of that day
const METRICS = [['hours', 'hours'], ['km', 'km'], ['people', 'peopleL'], ['orders', 'tasks']];
const niceStep = max => { const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
function mountChart(el, daily){
  const st = { m:'hours', n:30, table:false };
  const by = new Map(daily.map(x => [String(x.d).slice(0, 10), x]));
  const draw = () => {
    const days = []; for(let k = st.n - 1; k >= 0; k--){ const d = iso(Date.now() - k * DAY), x = by.get(d) || {}; days.push({ d, hours:+x.hours || 0, km:+x.km || 0, people:+x.people || 0, orders:+x.orders || 0 }); }
    const unit = st.m === 'hours' ? S('hours') : st.m === 'km' ? S('km') : '', vals = days.map(x => x[st.m]);
    const worked = vals.filter(v => v > 0), avg = worked.length ? worked.reduce((a, v) => a + v, 0) / worked.length : 0, sum = vals.reduce((a, v) => a + v, 0);
    // comparison with the n days before (the data reaches back 60 days, so only for 14 and 30). Today is still running
    // (only finished working days count); a previous period from before the first working day of the company is incomplete.
    const cmpHtml = () => {
      if(st.n * 2 > 60) return `<p class="small muted st-cmp">${esc(S('cmpNo'))}</p>`;
      let prev = 0; for(let k = 2 * st.n - 1; k >= st.n; k--){ const x = by.get(iso(Date.now() - k * DAY)) || {}; prev += +x[st.m] || 0; }
      const first = daily.length ? String(daily[0].d).slice(0, 10) : null, prevStart = iso(Date.now() - (2 * st.n - 1) * DAY);
      const part = !first || first > prevStart, diff = prev ? (sum - prev) / prev * 100 : null;
      const arrow = diff == null ? '' : diff > 0.5 ? '▲' : diff < -0.5 ? '▼' : '＝';
      return `<p class="small st-cmp"><span class="muted">${esc(S('cmpPrev').replace('{n}', st.n))}:</span> <b>${n1(prev)} ${esc(unit)}</b>${diff != null ? ` <span class="st-diff">${arrow} ${diff > 0 ? '+' : ''}${n1(diff)} %</span>` : ''}
        <br><span class="muted">${esc(S('cmpToday'))}${part ? ' · ' + esc(first ? S('cmpPart').replace('{d}', fmtD(first)) : S('cmpNone')) : ''}</span></p>`;
    };
    const step = niceStep(Math.max(1, ...vals)), top = Math.ceil(Math.max(1, ...vals) / step) * step;
    const W = 960, H = 280, pl = 44, pr = 10, pt = 12, pb = 30, cw = (W - pl - pr) / days.length, x = i => pl + i * cw, y = v => pt + (1 - v / top) * (H - pt - pb);
    const fmtD = (d, o) => new Date(d + 'T12:00:00').toLocaleDateString(locale(), o || { day:'2-digit', month:'2-digit' });
    const ticks = []; for(let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
    const every = Math.ceil(days.length / 8);
    const chip = (k, on, txt) => `<button class="chip ${on ? 'on' : ''}" data-${k}>${esc(txt)}</button>`;
    el.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
        <div style="display:flex;gap:6px;flex-wrap:wrap">${METRICS.map(([k, l]) => chip('m="' + k + '"', st.m === k, S(l))).join('')}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${[14, 30, 60].map(k => chip('n="' + k + '"', st.n === k, k + ' ' + S('daysShort'))).join('')}${chip('tbl', st.table, S('table'))}</div>
      </div>
      <div style="display:flex;gap:24px;margin:14px 0 4px;flex-wrap:wrap"><div><div class="small muted">${esc(S('sum'))}</div><b style="font-size:22px">${n1(sum)} ${esc(unit)}</b></div><div><div class="small muted">${esc(S('avgDay'))}</div><b style="font-size:22px">${n1(avg)} ${esc(unit)}</b></div><div><div class="small muted">${esc(S('activeDays'))}</div><b style="font-size:22px">${worked.length}</b></div></div>
      ${cmpHtml()}
      ${st.table ? `<div style="overflow-x:auto;max-height:340px;margin-top:8px"><table style="width:100%;border-collapse:collapse;font-size:14px"><tr>${['', S('hours'), S('km'), S('peopleL'), S('tasks')].map((h, i) => `<th style="text-align:${i ? 'right' : 'left'};padding:6px 8px;color:var(--color-text-secondary);font-weight:600">${esc(h)}</th>`).join('')}</tr>
        ${days.filter(x => x.hours || x.km).reverse().map(x => `<tr style="border-top:1px solid var(--color-border)"><td style="padding:6px 8px">${esc(fmtD(x.d, { weekday:'short', day:'2-digit', month:'2-digit' }))}</td>${[n1(x.hours), n1(x.km), x.people, x.orders].map(v => `<td style="text-align:right;padding:6px 8px">${v}</td>`).join('')}</tr>`).join('')}</table></div>` : `
      <div class="fm-chart" style="position:relative;margin-top:6px">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;fill:none;stroke:none;touch-action:pan-y" role="img" aria-label="${esc(S(METRICS.find(z => z[0] === st.m)[1]))}">
          ${days.map((dd, i) => [0, 6].includes(new Date(dd.d + 'T12:00:00').getDay()) ? `<rect x="${x(i)}" y="${pt}" width="${cw}" height="${H - pt - pb}" fill="var(--color-surface-subtle)" opacity=".55"/>` : '').join('')}
          ${ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--color-border)" stroke-width="1"/><text x="${pl - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--color-text-secondary)">${n1(v)}</text>`).join('')}
          ${days.map((dd, i) => i % every === 0 ? `<text x="${x(i) + cw / 2}" y="${H - 9}" text-anchor="middle" font-size="12" fill="var(--color-text-secondary)">${fmtD(dd.d)}</text>` : '').join('')}
          ${days.map((dd, i) => dd[st.m] > 0 ? `<rect class="fm-b" data-i="${i}" x="${x(i) + Math.max(1, cw * .18)}" y="${y(dd[st.m])}" width="${Math.max(2, cw * .64)}" height="${y(0) - y(dd[st.m])}" rx="${Math.min(4, cw * .2)}" fill="var(--color-primary)"/>` : '').join('')}
          ${avg ? `<line x1="${pl}" x2="${W - pr}" y1="${y(avg)}" y2="${y(avg)}" stroke="var(--color-text-secondary)" stroke-width="1.5" stroke-dasharray="6 5"/><text x="${W - pr}" y="${y(avg) - 6}" text-anchor="end" font-size="12" fill="var(--color-text-secondary)">Ø ${n1(avg)} ${esc(unit)}</text>` : ''}
          <line class="fm-x" x1="0" x2="0" y1="${pt}" y2="${H - pb}" stroke="var(--color-text-secondary)" stroke-width="1" opacity="0"/>
          <rect class="fm-hit" x="${pl}" y="${pt}" width="${W - pl - pr}" height="${H - pt - pb}" fill="transparent"/>
        </svg>
        <div class="fm-tip" style="position:absolute;pointer-events:none;opacity:0;transition:opacity .1s;font-size:13px;min-width:150px;z-index:2"></div>
      </div>`}`;
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { st.m = b.dataset.m; draw(); });
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { st.n = +b.dataset.n; draw(); });
    el.querySelector('[data-tbl]').onclick = () => { st.table = !st.table; draw(); };
    const svg = el.querySelector('.fm-chart svg'); if(!svg) return;
    const tip = el.querySelector('.fm-tip'), xl = svg.querySelector('.fm-x'), box = el.querySelector('.fm-chart');
    const show = ev => {
      const r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) * W / r.width, i = Math.max(0, Math.min(days.length - 1, Math.floor((sx - pl) / cw))), dd = days[i];
      xl.setAttribute('x1', x(i) + cw / 2); xl.setAttribute('x2', x(i) + cw / 2); xl.setAttribute('opacity', '.6');
      svg.querySelectorAll('.fm-b').forEach(bb => bb.setAttribute('opacity', +bb.dataset.i === i ? '1' : '.45'));
      const row = (k, l, u) => `<div style="display:flex;justify-content:space-between;gap:14px${st.m === k ? ';font-weight:700' : ''}"><span class="muted">${esc(S(l))}</span><span>${n1(dd[k])}${u ? ' ' + esc(u) : ''}</span></div>`;
      tip.innerHTML = `<div style="font-weight:700;margin-bottom:4px">${esc(fmtD(dd.d, { weekday:'long', day:'2-digit', month:'long' }))}</div>${dd.hours || dd.km ? row('hours', 'hours', '') + row('km', 'km', '') + row('people', 'peopleL') + row('orders', 'tasks') : `<span class="muted">${esc(S('noWork'))}</span>`}`;
      const px = (x(i) + cw / 2) * r.width / W, tw = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(r.width - tw, px + (px > r.width / 2 ? -tw - 12 : 12))) + 'px'; tip.style.top = '8px'; tip.style.opacity = '1';
    };
    const hide = () => { tip.style.opacity = '0'; xl.setAttribute('opacity', '0'); svg.querySelectorAll('.fm-b').forEach(bb => bb.setAttribute('opacity', '1')); };
    svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', hide);
    box.style.cursor = 'crosshair';
  };
  draw();
}
const bar = (pct, label, value) => `<div style="margin:var(--space-3) 0"><div style="display:flex;justify-content:space-between;gap:var(--space-2);font-size:14px"><span>${label}</span><b>${value}</b></div>
  <div class="st-bar"><i class="fm-grow" style="width:${Math.max(2, Math.min(100, pct))}%"></i></div></div>`;
const effPill = v => { if(v == null || !isFinite(v)) return '–'; const [c, k] = v <= 3 ? ['eff-good', '●'] : v <= 5 ? ['eff-mid', '▲'] : ['eff-bad', '■']; return `<span style="white-space:nowrap"><span class="${c}" aria-hidden="true">${k}</span> ${n1(v)}</span>`; };

let stTab = 0;
export async function viewStats(){
  shell('stats', `${topbar(S('tab'))}${tabsHtml(stTab)}<div id="stBody"><p class="muted">…</p></div>`);
  document.querySelectorAll('[data-sttab]').forEach(b => b.onclick = () => { stTab = +b.dataset.sttab; viewStats(); });
  if(stTab === 1) return viewTempo(document.getElementById('stBody'));
  const { data, error } = await sb.rpc('company_stats'); const box = document.getElementById('stBody'); if(!box) return;
  if(error){ box.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  const tasks = data.tasks || [], top = data.top || [], daily = data.daily || [];
  if(!tasks.length){ box.innerHTML = `<p class="muted">${esc(S('none'))}</p>`; return; }
  const tot = tasks.reduce((a, x) => ({ orders:a.orders + 1, flyers:a.flyers + (+x.flyers || 0), hours:a.hours + (+x.hours || 0), km:a.km + (+x.km || 0) }), { orders:0, flyers:0, hours:0, km:0 });
  const flyDaily = tasks.map(x => ({ d:String(x.first).slice(0, 10), flyers:+x.flyers || 0 })).reduce((m, x) => { m[x.d] = (m[x.d] || 0) + x.flyers; return m; }, {});
  const first = daily.length ? Math.ceil((Date.now() - new Date(String(daily[0].d).slice(0, 10) + 'T00:00:00')) / DAY) + 1 : 14, n = Math.max(14, Math.min(30, first)), sH = series(daily, 'hours', n), sK = series(daily, 'km', n), sO = series(daily, 'orders', n), sP = series(daily, 'people', n);
  const sF = series(Object.entries(flyDaily).map(([d, v]) => ({ d, f:v })), 'f', n);
  const card = (k, val, lbl, pts) => `<div class="kpi-card kc-${k}"><b>${val}</b><div class="kpi-l">${esc(lbl)}</div>${spark(pts)}</div>`;
  // weekdays: hours worked per weekday (all days of the last 60)
  const wd = [0, 0, 0, 0, 0, 0, 0]; daily.forEach(x => { wd[(new Date(String(x.d).slice(0, 10) + 'T12:00:00').getDay() + 6) % 7] += +x.hours || 0; });
  const wdMax = Math.max(1, ...wd), wdName = i => new Date(2026, 10, 2 + i).toLocaleDateString(locale(), { weekday:'long' });
  const topMax = Math.max(1, ...top.map(x => +x.hours || 0));
  box.innerHTML = `
    <p class="small muted st-period">${esc(t('stKpiAll', { n }))}</p>
    <div class="kpi-row">
      ${card(1, fmtN(tot.orders), S('tasks'), sO)}
      ${card(2, fmtN(tot.flyers), S('flyers'), sF)}
      ${card(3, n1(tot.hours), S('hours'), sH)}
      ${card(4, n1(tot.km), S('km'), sK)}
    </div>
    <div class="card st-card">
      <h3>${esc(S('perDayT'))}</h3>
      <div id="stChart"></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;border-top:1px solid var(--color-border);margin-top:8px;padding-top:12px">
        ${[[S('per1000'), effPill(tot.flyers ? tot.hours / tot.flyers * 1000 : null)], [S('kmh'), tot.hours ? n1(tot.km / tot.hours) : '–'], [S('peopleMax'), Math.max(0, ...sP.map(p => p.v))]].map(([k, v]) => `<div><div class="small muted">${esc(k)}</div><b style="font-size:18px">${v}</b></div>`).join('')}
      </div>
    </div>
    <div class="st-two">
      <div class="card st-card"><h3>${esc(S('month'))}</h3>
        ${top.length ? top.map((x, i) => bar(x.hours / topMax * 100, `${i + 1}. ${esc(x.name)} ${okBadge(x.id)}`, `${n1(x.hours)} ${esc(S('hours'))} · ${x.days} ${esc(S('daysShort'))}`)).join('') : `<p class="small muted">${esc(S('none'))}</p>`}</div>
      <div class="card st-card"><h3>${esc(S('weekdays'))}</h3>
        ${wd.map((h, i) => bar(h / wdMax * 100, esc(wdName(i)), `${n1(h)} ${esc(S('hours'))}`)).join('')}</div>
    </div>
    <h2 class="sec">${esc(S('tasks'))}</h2><p class="small muted" style="margin-top:-4px">${esc(S('h1000Hint'))}</p>
    <div class="card" style="display:block;overflow-x:auto;padding:4px 8px"><table style="width:100%;border-collapse:collapse;font-size:14px">
      <tr>${['', S('flyers'), S('hours'), S('km'), S('people'), S('per1000')].map((x, i) => `<th style="text-align:${i ? 'right' : 'left'};padding:8px;font-weight:600;color:var(--color-text-secondary);white-space:nowrap">${esc(x)}</th>`).join('')}</tr>
      ${tasks.map(x => `<tr style="border-top:1px solid var(--color-border)"><td style="padding:10px 8px"><button class="link" data-task="${esc(x.id)}" style="text-align:left">${esc(x.title)}</button>${x.status === 'open' ? ` ${statusPill('info', esc(S('running')))}` : ''}</td>
        ${[fmtN(+x.flyers || 0), n1(x.hours), n1(x.km), x.people, effPill(+x.flyers ? x.hours / x.flyers * 1000 : null)].map(v => `<td style="text-align:right;padding:10px 8px;white-space:nowrap">${v}</td>`).join('')}</tr>`).join('')}
    </table></div>`;
  mountChart(document.getElementById('stChart'), daily);
  box.querySelectorAll('[data-task]').forEach(b => b.onclick = () => window.dispatchEvent(new CustomEvent('fm-open-task', { detail:b.dataset.task })));
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches) box.querySelectorAll('.kpi-card > b').forEach(el => {
    const txt = el.textContent, num = parseFloat(txt.replace(/\./g, '').replace(',', '.')); if(!isFinite(num) || !num) return;
    const dec = txt.includes(',') ? 1 : 0, t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / 700), v = num * (1 - Math.pow(1 - k, 3)); el.textContent = v.toLocaleString('de-DE', { minimumFractionDigits:dec, maximumFractionDigits:dec }); if(k < 1) requestAnimationFrame(step); else el.textContent = txt; };
    requestAnimationFrame(step);
  });
}
