// Routes of the colleagues in the same order (02.12.2026): whoever finished early can see what is still open on a
// colleague's route and help there. Their GPS track counts for the order like any other track (the admin map and the
// colleague's app count the streets as done); hours stay on the helper's own session.
import L from 'leaflet';
import Planner from '../../admin/planner.js';
import { addSkips, cutRemoved, nearestOpen, effPct } from './nav.js';
import { rpc } from './core.js';

const cache = new Map();   // task id → { at, list }
export async function loadColleagues(token, taskId, fresh){
  const c = cache.get(taskId); if(c && !fresh && Date.now() - c.at < 120e3) return c.list;
  let list = [];
  try{ list = (await rpc('colleague_plans', { p_token:token, p_task_id:taskId })) || []; }catch{ return c ? c.list : []; }
  list = list.filter(p => Array.isArray(p.path) && p.path.length > 1);
  cache.set(taskId, { at:Date.now(), list }); return list;
}
const trackerOf = (p, tracks) => { const tr = addSkips(Planner.makeTracker(p.path), p, false); (tracks || []).forEach(pts => pts && pts.length && tr.addTrack(pts)); return tr; };

// the colleague's route faded and dashed, what is still open in the colleague's colour, the done part green
export function drawColleagues(g, list, tracks, label){
  g.clearLayers(); const out = [];
  for(const p of list){
    const tr = trackerOf(p, tracks), col = '#A855F7';   // one colour for all colleagues (theirs could be green = done)
    L.polyline(Planner.pathRuns(p.path), { color:col, weight:5, opacity:.75, dashArray:'6 7', lineJoin:'round', interactive:true })
      .bindTooltip(label(p, Math.round(effPct(tr, p))), { sticky:true }).addTo(g);
    cutRemoved(tr.runs(), p).forEach(r => L.polyline(r, { color:'#16A34A', weight:5, opacity:.8, lineJoin:'round', interactive:false }).addTo(g));
    out.push({ p, tr });
  }
  return out;
}
// the nearest open place of a colleague's route (start of a helper's session there)
export function nearestColleagueOpen(list, tracks, lat, lng){
  let best = null;
  for(const p of list){ const near = nearestOpen(p, trackerOf(p, tracks), lat, lng); if(near && (!best || near.d < best.d)) best = { ...near, p }; }
  return best;
}
