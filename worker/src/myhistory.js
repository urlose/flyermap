// Worker app › Profil › "Meine Arbeit" (07.12.2026): own working days – when, where (order, place), km and working time,
// grouped by order, with month totals and the GPS track of a day on a map. Same numbers as the admin's
// Mitarbeiter › Arbeitstage (workdays.js). Planned hours are not shown here (14.11.2026: only the admin sees the estimate).
import L from 'leaflet';
import Planner from '../../admin/planner.js';
import { t } from './i18n.js';
import { rpc, esc, fmtDist, fmtHm, fmtDT, hav, loc, errText } from './core.js';
import { ICONS, shell, topbar, bindBack, makeMap, dot, emptyState } from './ui.js';
import { dayKey, groupDays, workMin, placeTxt, dayLine, daysSum } from './workdays.js';

const monthOf = r => dayKey(r).slice(0, 7);
const monthName = m => new Date(m + '-15T12:00:00').toLocaleDateString(loc(), { month:'long', year:'numeric' });
const splitJumps = ll => { const out = []; let cur = []; for(let i = 0; i < ll.length; i++){ if(i && hav(ll[i - 1][0], ll[i - 1][1], ll[i][0], ll[i][1]) > 150){ if(cur.length > 1) out.push(cur); cur = []; } cur.push(ll[i]); } if(cur.length > 1) out.push(cur); return out; };

// W: the worker state (token, me), back: the profile page
export async function viewMyWork(W, back, keep){
  const st = keep || { month:null, sel:null };
  shell('people', `${topbar(t('myWork'), true)}<div class="pad"><p class="muted small">${esc(t('loadingShort'))}</p></div>`);
  bindBack(back);
  let rows;
  try{ rows = await rpc('my_days', { p_token:W.token }); }
  catch(e){ shell('people', `${topbar(t('myWork'), true)}<div class="pad"><p class="err">${esc(errText(e))}</p></div>`); bindBack(back); return; }
  const all = groupDays(rows || []);
  const months = [...new Set(all.map(monthOf))].sort().reverse();
  if(st.month == null) st.month = months[0] || 'all';
  const list = st.month === 'all' ? all : all.filter(r => monthOf(r) === st.month);
  const hours = list.reduce((a, r) => a + workMin(r), 0), km = list.reduce((a, r) => a + (r.distance_m || 0), 0);
  // grouped by order (newest first), each with its sum – like the admin sees it
  const grp = new Map();
  for(const r of list){ const k = r.task_id || ''; if(!grp.has(k)) grp.set(k, []); grp.get(k).push(r); }
  const ordName = (k, rs) => (k && (rs.find(x => x.task_title) || {}).task_title) || t('daysNoOrder');

  shell('people', `${topbar(t('myWork'), true)}
    <div class="pad">
      ${all.length ? `
      <div class="chips" role="radiogroup" aria-label="${esc(t('mwMonth'))}">${months.slice(0, 12).map(m => `<button class="chip ${m === st.month ? 'on' : ''}" role="radio" aria-checked="${m === st.month}" data-m="${m}">${esc(monthName(m))}</button>`).join('')}<button class="chip ${st.month === 'all' ? 'on' : ''}" role="radio" aria-checked="${st.month === 'all'}" data-m="all">${esc(t('mwAll'))}</button></div>
      <div class="kpis"><div class="kpi"><b>${esc(fmtHm(hours))}</b><span>${esc(t('mwHours'))}</span></div><div class="kpi k-info"><b>${list.length}</b><span>${esc(t('workDays'))}</span></div><div class="kpi k-ok"><b>${esc(fmtDist(km))}</b><span>${esc(t('mwKm'))}</span></div></div>
      <div id="mwMap" class="wmap"></div>
      <div id="mwInfo" class="muted small" style="margin:0 0 12px"></div>
      <div id="mwDays">${[...grp].map(([k, rs]) => `<section class="wd-grp"><div class="wd-head"><b>${ICONS.flag}<span>${esc(ordName(k, rs))}</span></b><small>${esc(daysSum(rs))}</small></div>${rs.map(r => dayLine(r)).join('')}</section>`).join('')}</div>
      <p class="note">${esc(t('mwNote'))}</p>`
      : emptyState(t('mwNone'), 'calendar')}
    </div>`);
  bindBack(back);
  if(!all.length) return;
  document.querySelectorAll('.chip[data-m]').forEach(b => b.onclick = () => viewMyWork(W, back, { month:b.dataset.m, sel:null }));

  const m = makeMap(document.getElementById('mwMap'), null, 13, { dragging:true }), g = L.layerGroup().addTo(m);
  const show = async r => {
    st.sel = r.id;
    document.querySelectorAll('#mwDays .rbtn').forEach(x => x.classList.toggle('sel', x.dataset.r === r.id));
    const info = document.getElementById('mwInfo');
    info.textContent = [fmtDT(r.started_at), placeTxt(r), fmtDist(r.distance_m || 0), fmtHm(workMin(r)) + ' ' + t('h')].filter(Boolean).join(' · ');
    g.clearLayers(); const b = L.latLngBounds([]);
    // the planned route of the order, faded, while the order is still in the app
    const tk = ((W.me && W.me.tasks) || []).find(x => x.id === r.task_id), plans = tk ? [tk.plan, ...(tk.plans || [])].filter(p => p && p.path && p.path.length > 1 && (!r.plan_id || p.id === r.plan_id)) : [];
    plans.slice(0, 1).forEach(p => { L.polyline(Planner.pathRuns(p.path), { color:'#64748B', weight:4, opacity:.5, dashArray:'2 8', lineCap:'round', interactive:false }).addTo(g); p.path.forEach(q => b.extend(q)); });
    if(r.track_deleted_at){ info.textContent += ' · ' + t('trackDeleted'); }
    else {
      try{
        const pts = await rpc('my_day_points', { p_token:W.token, p_routes:(r.ids || [r.id]).slice(0, 10) });
        if(st.sel !== r.id) return;
        const P = (pts || []).map(p => [p[0], p[1], +new Date(p[2])]);
        if(P.length > 1){
          const sp = Planner.walkRuns(P);
          sp.walk.forEach(a => splitJumps(a.map(q => [q[0], q[1]])).forEach(part => { L.polyline(part, { color:'#fff', weight:7, opacity:.9, lineJoin:'round', interactive:false }).addTo(g); L.polyline(part, { color:'#16A34A', weight:4, opacity:1, lineJoin:'round', interactive:false }).addTo(g); }));
          sp.drive.forEach(a => L.polyline(a, { color:'#9333EA', weight:3, opacity:.9, dashArray:'8 6', interactive:false }).addTo(g));
          P.forEach(q => b.extend([q[0], q[1]]));
          L.marker([P[0][0], P[0][1]], { icon:dot('start-dot', 16) }).addTo(g);
          if(r.ended_at) L.marker([P[P.length - 1][0], P[P.length - 1][1]], { icon:dot('end-dot', 16) }).addTo(g);
        }
      }catch{}
    }
    try{ if(b.isValid()) m.fitBounds(b, { padding:[24, 24], maxZoom:17, animate:false }); }catch{}
  };
  document.querySelectorAll('#mwDays .rbtn').forEach(x => x.onclick = () => { const r = list.find(y => y.id === x.dataset.r); if(r){ show(r); document.getElementById('mwMap').scrollIntoView({ behavior:'smooth', block:'center' }); } });
  const first = list.find(r => r.id === st.sel) || list[0];
  if(first) show(first); else document.getElementById('mwMap').hidden = true;
}
