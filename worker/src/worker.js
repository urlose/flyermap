import L from 'leaflet';
import { tripsLeft } from './trips.js';
import { registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import Planner from '../../admin/planner.js';
import { loadColleagues, drawColleagues, nearestColleagueOpen } from './colleagues.js';
import { makeNav, dayProgress, restOf, nearestOpen, rerouteDay, stepsFromPath, checkpoints, addSkips, openStraight, pieceAt, piecesBoxes, pickReserve, insertDetour, cutRemoved } from './nav.js';
import { REASONS, faqFor } from './help.js';
import { drawPieces, legendHtml, arrowsAlong, drawCps, showCp, ROUTE_C } from './routedraw.js';
import { openMapView } from './routeview.js';
import { locationNote, legalLinks, bindLegal } from './legalview.js';
import { setLegalFirm } from './legal.js';
import { commitDialog, commitNote, cancelDialog, cancelLabel, contractGate } from './contractview.js';
import { amountFieldHtml, bindAmount, sendHelp } from './helpform.js';
import { introOnce, introVideo } from './introview.js';
import { viewMyWork } from './myhistory.js';
import { t, I } from './i18n.js';
import { NATIVE, PRIVACY_URL, sb, store, rpc, errText, deMobile, $, esc, css, hav, fmtDist, fmtHm, fmtN, fmtTime, fmtDay, loopPath, startAddress, mapsSearch } from './core.js';
import { whyHtml } from './pauses.js';
import { waVerify } from './auth.js';
import { UI, ICONS, shell, setLoc, getLoc, prefetchRoute, plain, topbar, bindBack, makeMap, dot, fit, drawJumps, rideMinOf, ridesOf, modal, confirmBox, reasonBox, toast, cityPicker, langSwitch, themeSwitch, statusPill, emptyState, avatar, every } from './ui.js';

const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');
const GREEN_C = () => css('--color-map-route-completed') || '#16A34A';   // done parts: the theme's "completed" colour

// ✕ on the "far from the route" hint (14.12.2026)
document.addEventListener('click', e => { if(!e.target.closest || !e.target.closest('#navTrX')) return; W.trOff = { id:W.route && W.route.id, until:Date.now() + 30 * 60000 }; const tr = document.getElementById('navTr'); if(tr) tr.hidden = true; });
export const W = { gps:{ state:'wait', acc:null, at:0 }, canAdmin:false, token:null, me:null, route:null, queue:[], track:[], busy:false, watcherId:null, focus:null, tracker:null, counter:null, prev:null, sim:null, flushFailed:false, hooks:{} };
const tasks = () => (W.me && W.me.tasks) || [];
const openRoutes = () => (W.me && W.me.open) || [];   // routes of the company nobody has yet: can be taken
// free routes grouped by order: one card per order, the nearest to the person's own cities first
function openGroups(){
  const cities = ((W.me && W.me.cities) || []).filter(c => c && c.lat != null && c.lng != null), by = new Map();
  openRoutes().forEach((x, i) => { if(!by.has(x.id)) by.set(x.id, { id:x.id, task:x, items:[], i }); by.get(x.id).items.push(x); });
  const gs = [...by.values()];
  gs.forEach(g => { g.items.sort((a, b) => a.plan.idx - b.plan.idx); const tk = g.task; let best = null;
    if(tk.start_lat != null && tk.start_lng != null) cities.forEach(c => { const d = hav(c.lat, c.lng, tk.start_lat, tk.start_lng); if(!best || d < best.d) best = { d, name:c.name }; });
    g.near = best; });
  return gs.sort((a, b) => (a.near ? a.near.d : Infinity) - (b.near ? b.near.d : Infinity) || a.i - b.i);
}
const openGroup = id => openGroups().find(g => g.id === id);
// joined orders: one person has several routes (zones) in one order – all of them are shown, the person picks the order
const multiZone = tk => !!(tk && Array.isArray(tk.plans) && tk.plans.length > 1);
const allPlans = () => tasks().flatMap(x => multiZone(x) ? x.plans : x.plan ? [x.plan] : []);
const zoneTask = (base, p) => ({ ...base, plans:null, others:null, plan:p, title:p.place || base.title, district:p.place ? null : base.district, city_name:p.place || base.city_name, _zone:true, _base:base });
// the summary of all zones of an order (list card): status "new" while one zone still waits for an answer
function zoneSum(tk){
  if(!multiZone(tk)) return tk.plan;
  const ps = tk.plans, sum = k => ps.reduce((a, p) => a + (+p[k] || 0), 0);
  return { length_m:sum('length_m'), minutes:sum('minutes'), mailboxes:sum('mailboxes'), work_dates:[...new Set(ps.flatMap(p => p.work_dates || []))],
    status:ps.some(p => p.status === 'offered') ? 'offered' : ps.every(p => p.status === 'done') ? 'done' : 'accepted' };
}

/* ================= sync ================= */
// this phone's own id: a session belongs to one phone, another phone of the same account takes it over only on purpose
async function deviceId(){ let d = await store.get('deviceId'); if(!d){ d = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); await store.set('deviceId', d); } return d; }
async function clearRoute(){ W.route = null; W.queue = []; W.track = []; W.tracker = null; W.counter = null; W.prev = null; await store.del('route'); await store.del('queue'); await store.del('track'); }
// the session goes on on another phone: this one stops (nothing is counted twice)
async function routeTaken(){
  await clearRoute(); stopDemoWalk(); keepAwake(false); await stopWatching(); await loadMe(); workerTab('tasks');
  const mo = modal(`<h2>${esc(t('takenT'))}</h2><p>${esc(t('takenQ'))}</p><button class="btn primary" data-n>${esc(t('ok'))}</button>`); mo.querySelector('[data-n]').onclick = () => mo.remove();
}
// an admin closed the shift during a pause and it did not go on by itself (forgotten shift): tell the worker instead of recording on for nothing
async function routeClosed(at){
  await clearRoute(); stopDemoWalk(); keepAwake(false); await stopWatching(); await loadMe(); workerTab('tasks');
  warnBox(t('closedT'), t('closedQ', { t:new Date(at || Date.now()).toLocaleTimeString(I.lang, { hour:'2-digit', minute:'2-digit' }) }));
}
// the server paused a session that did not move for 10 minutes: this phone shows the pause; walking on (or "Weiter") goes on
async function routeAutoPaused(at){
  const r = W.route; if(!r) return;
  W.queue = []; if(r.paused){ await saveRoute(); return; }   // paused here too: the pause / resume steps go through
  r.paused = true; r.pausedAt = Math.min(Date.now(), at || Date.now()); r.autoPaused = true; r.pauseWhy = null;
  keepAwake(false); await saveRoute(); startWatching();
  if(UI.tab === 'map') viewTracking();
  toast(t('autoPaused', { t:new Date(r.pausedAt).toLocaleTimeString(I.lang, { hour:'2-digit', minute:'2-digit' }) }));
}
async function saveRoute(){ await store.set('route', W.route); await store.set('queue', W.queue); await store.set('track', W.track.slice(-6000)); }
export async function flush(){
  if(W.busy || !W.token || !W.route) return;
  W.busy = true; let after = null;
  try{
    const r = W.route;
    if(!r.id){ r.id = await rpc('start_route', { p_token:W.token, p_task_id:r.taskId, p_started_at:new Date(r.startedAt).toISOString(), p_plan_id:r.planId || null, p_device:await deviceId() }); await saveRoute(); }
    let whole = false;
    const pushUpTo = async limit => {
      while(W.queue.length && (limit == null || Date.parse(W.queue[0].t) < limit)){
        const batch = []; for(const p of W.queue){ if(batch.length >= 300 || (limit != null && Date.parse(p.t) >= limit)) break; batch.push(p); }
        const res = await rpc('push_points2', { p_token:W.token, p_route_id:r.id, p_points:batch });
        if(res && res.state === 'taken'){ after = () => routeTaken(); throw 'stop'; }
        if(res && res.state === 'closed'){ after = () => routeClosed(Date.parse(res.ended_at)); throw 'stop'; }
        // after a silence the first batch can be short: before the track is given up, all of it is shown to the server once
        if(res && res.state === 'paused' && !whole && limit == null && W.queue.length > batch.length){ whole = true; continue; }
        if(res && res.state === 'paused'){ after = () => routeAutoPaused(Date.parse(res.paused_at)); throw 'stop'; }
        if(res && res.near) warnTogether(res.near);
        W.queue.splice(0, batch.length); await store.set('queue', W.queue);
      }
    };
    while(r.ops && r.ops.length){
      const op = r.ops[0]; await pushUpTo(op.t);
      if(op.k === 'why'){   // only a note: a refusal must never hold up the pauses behind it
        try{ await rpc('pause_reason', { p_token:W.token, p_route_id:r.id, p_at:new Date(op.t).toISOString(), p_reason:op.why }); }catch(e){ if(e.message === 'net' || e.message === 'invalid_token') throw e; }
      } else await rpc(op.k === 'pause' ? 'pause_route' : 'resume_route', { p_token:W.token, p_route_id:r.id, p_at:new Date(op.t).toISOString() });
      r.ops.shift(); await saveRoute();
    }
    await pushUpTo(null);
    if(r.endedAt){
      await rpc('end_route', { p_token:W.token, p_route_id:r.id, p_ended_at:new Date(r.endedAt).toISOString() });
      W.route = null; W.queue = []; W.track = []; W.tracker = null; W.counter = null; W.prev = null;
      await store.del('route'); await store.del('queue'); await store.del('track');
    }
    W.flushFailed = false;
  }catch(e){
    if(e === 'stop'){ W.flushFailed = false; }
    else if(e.message === 'invalid_token') await forceLogout(t('e_invalid_token')); else W.flushFailed = true;
  }finally{ W.busy = false; updateSync(); }
  if(after) await after();
}
setInterval(flush, 4000);

// "my orders" from the server. The heavy parts of a route (path, boxes, steps) are sent only when the phone does not have
// them yet: the phone tells which routes it keeps ({ id: hash }), unchanged ones come back marked "_same" and are filled in
// from the copy on the phone. An older server (no worker_me2) answers the old way.
const HEAVY = ['path', 'boxes', 'steps'];
function mePlans(me){
  const out = [], add = p => { if(p && typeof p === 'object' && p.id) out.push(p); };
  for(const tk of (me && me.tasks) || []){ add(tk.plan); (Array.isArray(tk.plans) ? tk.plans : []).forEach(add); (Array.isArray(tk.others) ? tk.others : []).forEach(add); }
  for(const tk of (me && me.open) || []) add(tk.plan);
  return out;
}
async function fetchMe(){
  const old = W.me || await store.get('me'), known = {}, have = {};
  for(const p of mePlans(old)) if(p._h && !p._same){ known[p.id] = p._h; have[p.id] = p; }
  let me;
  try{ me = await rpc('worker_me2', { p_token:W.token, p_known:known }); }
  catch(e){ if(e.message === 'invalid_token' || e.message === 'net') throw e; return rpc('worker_me', { p_token:W.token }); }
  let missing = false;
  for(const p of mePlans(me)){
    if(!p._same) continue;
    const src = have[p.id]; if(!src || src._h !== p._h){ missing = true; break; }
    for(const k of HEAVY) if(k in src) p[k] = src[k];
    delete p._same;
  }
  return missing ? rpc('worker_me2', { p_token:W.token, p_known:{} }) : me;   // should not happen: then everything once more, complete
}
export async function loadMe(){
  try{ W.me = await fetchMe(); await store.set('me', W.me); setLegalFirm(W.me && W.me.company); if(!W.ctAsked){ W.ctAsked = true; const working = !!(W.route && !W.route.endedAt); contractGate(rpc, W.token, { must:!working, logout:() => forceLogout() }).then(ok => { if(ok) introOnce(() => !W.canAdmin && !(W.route && !W.route.endedAt)); }); } }
  catch(e){ if(e.message === 'invalid_token') return forceLogout(t('e_invalid_token')); W.me = W.me || await store.get('me'); return; }
  syncSkips();
  preloadMaps();
}
// the maps of the own accepted routes are loaded onto the phone in advance (one after the other, only with signal)
let preloading = null;
function preloadMaps(){
  if(preloading) return;
  const ps = allPlans().filter(p => p && p.status === 'accepted' && p.path && p.path.length > 1);
  preloading = (async () => { for(const p of ps){ try{ await prefetchRoute(p.path, p.id + ':' + p.path.length); }catch{} } })().finally(() => { preloading = null; });
}
// pieces marked "not needed" (by a colleague on the same route or by the admin) reach a running route too
function syncSkips(){
  const pl = W.route && !W.route.endedAt && W.route.task && W.route.task.plan; if(!pl) return;
  const fresh = allPlans().find(p => p.id === pl.id);
  if(!fresh || !Array.isArray(fresh.skipped) || fresh.skipped.length === (pl.skipped || []).length) return;
  pl.skipped = fresh.skipped; saveRoute(); W.tracker = null;
  if(document.getElementById('nav')) viewTracking(); else ensureTracker();
}
export async function forceLogout(msg){
  await stopWatching(); stopDemoWalk();
  Object.assign(W, { token:null, me:null, route:null, queue:[], track:[], tracker:null, counter:null, prev:null });
  for(const k of ['token', 'me', 'route', 'queue', 'track', 'role', 'canAdmin']) await store.del(k);
  W.hooks.loggedOut && W.hooks.loggedOut();
  if(msg) modal(`<h2>FlyerMap</h2><p>${esc(msg)}</p>`);
}

/* ================= tracking ================= */
function routeTask(){ return W.route && W.route.task; }
function ensureTracker(){
  const p = routeTask() && routeTask().plan;
  if(p && p.path && p.path.length > 1 && !W.tracker){
    W.tracker = addSkips(Planner.makeTracker(p.path), p); if(W.prev) W.tracker.addTrack(W.prev); W.tracker.addTrack(W.track);
  }
  if(p && p.boxes && p.boxes.length && !W.counter){
    W.counter = Planner.makeBoxCounter(p.boxes); if(W.prev) W.counter.visitAll(W.prev); W.counter.visitAll(W.track.map(x => [x[0], x[1]]));
  }
}
function onLocation(lat, lng, acc, time, sim){
  if(!W.route || W.route.endedAt) return;
  if(W.sim && !sim) return;
  // automatic pause: as soon as the person walks on (more than MOVE_M from where they stood) the working time goes on by itself
  if(W.route.paused){
    if(!W.route.autoPaused || (acc != null && acc > 35)) return;
    const st = W.route.stillPos || W.track[W.track.length - 1];
    if(st && hav(st[0], st[1], lat, lng) <= MOVE_M) return;
    autoResume(Math.min(Date.now(), time || Date.now()), lat, lng);
  }
  if(acc == null || acc <= 50){ const sp = W.route.stillPos; if(!sp || hav(sp[0], sp[1], lat, lng) > STILL_M){ W.route.stillPos = [lat, lng]; W.route.stillAt = time || Date.now(); } }
  W.gps.at = Date.now(); W.gps.acc = acc == null ? null : Math.round(acc);
  if(acc != null && acc > 50){ setGps('weak'); return; }
  setGps('ok');
  const last = W.track[W.track.length - 1];
  if(last && sim === 'first'){ /* demo jumps to its own start */ }
  else if(last){
    const d = hav(last[0], last[1], lat, lng), dt = (time - last[2]) / 1000;
    if(dt <= 0) return;
    if(d < 4){ view.me && view.me(lat, lng); return; }
    if(dt < 30 && d / dt > 12) return;
    W.route.distance += d;
  }
  // driving or riding between villages (faster than 14 km/h): no flyers then – streets passed do not count as done.
  // One fast step alone is usually a GPS jump: the fast steps wait until they add up to a real ride (DRIVE_MIN_M of way, ending
  // DRIVE_NET_M away from where they began). A fast run that ends earlier was walking and is counted after all.
  const fast = !!last && sim !== 'first' && (time - last[2]) > 0 && hav(last[0], last[1], lat, lng) > 30 && hav(last[0], last[1], lat, lng) / ((time - last[2]) / 1000) > Planner.DRIVE_MS;
  const walked = (a, b) => {
    if(W.tracker){ if(hav(a[0], a[1], b[0], b[1]) < 120) W.tracker.markLine(a, b); else { W.tracker.fillGap([a[0], a[1]], [b[0], b[1]]); W.tracker.addTrack([b]); } }   // a long gap (screen was off) counts only along the route
    if(W.counter) W.counter.visitLine([a[0], a[1]], [b[0], b[1]]);
  };
  if(fast){
    const F = W.fast || (W.fast = { segs:[], len:0, from:[last[0], last[1]], ride:false });
    F.len += hav(last[0], last[1], lat, lng);
    if(!F.ride){
      F.segs.push([last, [lat, lng, time]]);
      if(F.len >= Planner.DRIVE_MIN_M && hav(F.from[0], F.from[1], lat, lng) >= Planner.DRIVE_NET_M){ F.ride = true; F.segs = []; }
      else if(F.segs.length > 30){ F.segs.forEach(([a, b]) => walked(a, b)); W.fast = null; }   // hopping around one spot for a long time: walking
    }
  }else{
    if(W.fast){ if(!W.fast.ride) W.fast.segs.forEach(([a, b]) => walked(a, b)); W.fast = null; }
    if(last && sim !== 'first') walked(last, [lat, lng, time]);
    else { if(W.tracker) W.tracker.addTrack([[lat, lng, time]]); if(W.counter) W.counter.visit(lat, lng); }
  }
  W.track.push([lat, lng, time]);
  W.queue.push({ t:new Date(time).toISOString(), lat:+lat.toFixed(6), lng:+lng.toFixed(6), acc: acc == null ? null : Math.round(acc) });
  saveRoute();
  view.update && view.update(lat, lng);
  if(W.queue.length >= 10) flush();
}
async function startWatching(){
  if(W.watcherId) return;
  W.gps = { state:'wait', acc:null, at:0 };
  if(NATIVE){
    W.watcherId = await BackgroundGeolocation.addWatcher({ backgroundTitle:t('bgTitle'), backgroundMessage:t('bgMsg'), requestPermissions:true, stale:false, distanceFilter:5 },
      (loc, err) => { if(err){ if(err.code === 'NOT_AUTHORIZED'){ setGps('denied'); showLocDenied(); } else setGps('off'); return; } if(loc) onLocation(loc.latitude, loc.longitude, loc.accuracy, loc.time || Date.now()); });
  }else if(navigator.geolocation){
    W.watcherId = 'web:' + navigator.geolocation.watchPosition(p => onLocation(p.coords.latitude, p.coords.longitude, p.coords.accuracy, p.timestamp), e => setGps(e && e.code === 1 ? 'denied' : e && e.code === 2 ? 'off' : 'wait'), { enableHighAccuracy:true, maximumAge:0 });
  }else setGps('off');
}
async function stopWatching(){
  if(!W.watcherId) return;
  if(String(W.watcherId).startsWith('web:')) navigator.geolocation.clearWatch(+String(W.watcherId).slice(4));
  else { try{ await BackgroundGeolocation.removeWatcher({ id:W.watcherId }); }catch{} }
  W.watcherId = null;
}
function showLocDenied(){
  if(document.querySelector('.modal')) return;
  const m = modal(`<h2>${esc(t('locDenied'))}</h2><p class="muted">${esc(t('locDeniedText'))}</p>${NATIVE ? `<button class="btn primary" data-s>${esc(t('openSettings'))}</button>` : ''}<button class="btn ghost" data-n>OK</button>`);
  const s = m.querySelector('[data-s]'); if(s) s.onclick = () => { BackgroundGeolocation.openSettings(); m.remove(); };
  m.querySelector('[data-n]').onclick = () => m.remove();
}
let wakeLock = null;
async function keepAwake(on){ try{ if(on && !NATIVE && 'wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); if(!on && wakeLock){ await wakeLock.release(); wakeLock = null; } }catch{} }
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && W.route && !W.route.endedAt){ wakeLock = null; keepAwake(true); } });

// one position fix (native: through the background plugin, which also asks for permission)
function hereOnce(ms){
  return new Promise(resolve => {
    let done = false, id = null; const fin = v => { if(done) return; done = true; if(id != null){ if(String(id).startsWith('web:')) navigator.geolocation.clearWatch(+String(id).slice(4)); else BackgroundGeolocation.removeWatcher({ id }).catch(() => {}); } resolve(v); };
    setTimeout(() => fin(null), ms || 20000);
    if(NATIVE){
      BackgroundGeolocation.addWatcher({ requestPermissions:true, stale:false }, (loc, err) => { if(err){ if(err.code === 'NOT_AUTHORIZED') showLocDenied(); fin(null); return; } if(loc && loc.accuracy <= 100) fin({ lat:loc.latitude, lng:loc.longitude, acc:loc.accuracy }); }).then(x => { id = x; if(done) BackgroundGeolocation.removeWatcher({ id:x }).catch(() => {}); }, () => fin(null));
    }else if(navigator.geolocation){
      id = 'web:' + navigator.geolocation.watchPosition(p => { if(p.coords.accuracy <= 100) fin({ lat:p.coords.latitude, lng:p.coords.longitude, acc:p.coords.accuracy }); }, () => fin(null), { enableHighAccuracy:true, maximumAge:0 });   // fresh fix: "check again" right after walking to the start must not get the old position
    }else fin(null);
  });
}
const WHY_CHOICES = () => [t('why1'), t('why2'), t('why3'), t('why4'), t('why5')];
const START_RADIUS = 150;
const TRANSIT_M = 1500;   // further than this to where the route goes on: bus / train suggested (the walker decides)
const gTransit = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=transit`;
const aTransit = (lat, lng) => `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=r`;
const gBike = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=bicycling`;
const gCar = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
const byCar = task => task && (task.travel === 'car' || task.travel === 'zones');
const rideLink = task => byCar(task) ? gCar : gBike, rideTxt = task => byCar(task) ? 'byCar' : 'byBike';
const BIKE_M = 700;   // order with bike: from this distance on, riding is suggested   // metres from the start point within which the working day can begin
const AHEAD_M = 400;        // bright stretch of the route in front of the walker
// the working day starts at the start point or anywhere close to an open part of an unfinished day (then that day is worked);
// resolves { ok, day } – a test worker / admin may override
async function startHereOrAsk(task, plan, prev){
  if(!task || task.start_lat == null) return { ok:true };
  const mo = modal(`<h2>${esc(t('startCheck'))}</h2><p class="muted">${esc(t('startLocating'))}</p>`);
  const here = await hereOnce(20000); mo.remove();
  const tester = W.canAdmin || String((W.me && W.me.phone) || '').startsWith('+4900000000');
  const slack = here ? Math.min(here.acc || 0, 50) : 0;
  const d = here ? hav(here.lat, here.lng, task.start_lat, task.start_lng) : null;
  let near = null;
  if(here && plan && plan.path && plan.path.length > 1){ const tr = addSkips(Planner.makeTracker(plan.path), plan); if(prev && prev.length) tr.addTrack(prev); near = nearestOpen(plan, tr, here.lat, here.lng); }
  if(near && near.d - slack <= START_RADIUS) return { ok:true, day:near.day };
  // helping a colleague (02.12.2026): close to an open place of a colleague's route in the same order is fine too
  if(here && !task._zone){ try{ const cols = await loadColleagues(W.token, task.id); const cn = cols.length ? nearestColleagueOpen(cols, prev && prev.length ? [prev] : [], here.lat, here.lng) : null;
    if(cn && cn.d - slack <= START_RADIUS) return { ok:true }; }catch{} }
  // allowed by the admin for this worker: start anywhere (the day = the open part nearest to here) – only the distance
  // check is skipped, never the GPS: without a position nothing would be recorded (05.12.2026, Löhne)
  if(here && W.me && W.me.start_anywhere) return { ok:true, day:near && near.d < 3000 ? near.day : undefined };
  if(d != null && d - slack <= START_RADIUS) return { ok:true };
  return new Promise(resolve => {
    const noGps = d == null;   // no position: say so (not "not at the start point") and how to switch the location on
    const m2 = modal(`<h2>${esc(t(noGps ? 'locDenied' : 'notAtStart'))}</h2>
      <p>${esc(noGps ? t('startNoGps') : t('startTooFar2', { d:fmtDist(d), r:START_RADIUS + ' ' + t('m') }))}</p>
      ${noGps ? `<p class="muted small">${esc(t('locDeniedText'))}</p>` : `<a class="btn primary" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${task.start_lat},${task.start_lng}&travelmode=walking">${esc(t('toStart'))}</a>`}
      <button class="btn ghost" data-again>${esc(t('checkAgain'))}</button>
      ${tester ? `<button class="btn ghost" data-force>${esc(t('startAnyway'))}</button>` : ''}
      <button class="btn ghost" data-n>${esc(t('cancel'))}</button>`);
    m2.querySelector('[data-n]').onclick = () => { m2.remove(); resolve({ ok:false }); };
    m2.querySelector('[data-again]').onclick = async () => { m2.remove(); resolve(await startHereOrAsk(task, plan, prev)); };
    const f = m2.querySelector('[data-force]'); if(f) f.onclick = () => { m2.remove(); resolve({ ok:true }); };
  });
}
export async function beginRoute(task){
  if(!await locationNote(W.me, async v => { await rpc('ack_privacy', { p_token:W.token, p_version:v }); if(W.me){ W.me.privacy_version = v; await store.set('me', W.me); } })) return;
  if(task && (task._base || task.plans || task.others || task._zone)){ const { _base, _zone, plans, others, ...rest } = task; task = rest; }   // a zone of a joined order: only this zone goes along (the route is kept on the phone)
  const plan = task && task.plan;
  // start at the start point, or right where an open part of an unfinished day is (no walk back to the start)
  let prev = null; if(plan && plan.id){ try{ prev = await rpc('plan_progress', { p_token:W.token, p_plan_id:plan.id }); }catch{} }
  const st = await startHereOrAsk(task, plan, prev); if(!st.ok) return;
  // already working on another phone with this account? only on purpose (that phone then stops)
  try{ const el = await rpc('route_elsewhere', { p_token:W.token, p_device:await deviceId() });
    if(el && el.busy && !await confirmBox(t('otherPhoneT'), t('otherPhoneQ', { t:new Date(el.since).toLocaleTimeString(I.lang, { hour:'2-digit', minute:'2-digit' }) }), t('otherPhoneYes'), true)) return; }catch{}
  W.route = { id:null, taskId:task ? task.id : null, planId:plan ? plan.id : null, task:task || null, startedAt:Date.now(), endedAt:null, distance:0, paused:false, pausedAt:null, breakMs:0, ops:[] };
  W.queue = []; W.track = []; W.tracker = null; W.counter = null; W.prev = null;
  await saveRoute();
  W.prev = prev;
  // the day this session works on = the first day that is not finished yet (a few open metres of an earlier day do not count)
  const nd = st.day != null && plan && plan.days && plan.days.length > 1 ? st.day : nextDay(plan, prev); if(nd != null){ W.route.dayIdx = nd; await saveRoute(); }
  setTimeout(() => loadMe().catch(() => {}), 4000);   // today's totals without this new session
  workerTab('map');
  await startWatching(); flush();
}
function nextDay(plan, prev){
  if(!plan || !plan.path || plan.path.length < 2 || !(plan.days && plan.days.length > 1)) return null;
  const tr = addSkips(Planner.makeTracker(plan.path), plan); if(prev) tr.addTrack(prev);
  const k = dayProgress(plan, tr).findIndex(p => p < 95); return k >= 0 ? k : null;
}
// pauses count exactly, as in workdays.js; a running pause is not working time
const workMs = () => { const r = W.route; return Math.max(0, (r.paused ? r.pausedAt : Date.now()) - r.startedAt - (r.breakMs || 0)); };
function pace30(){ const now = Date.now(); let s = 0; for(let i = W.track.length - 1; i > 0; i--){ const a = W.track[i-1], b = W.track[i]; if(now - b[2] > 30 * 60e3) break; if(b[2] - a[2] > 90e3) continue; s += hav(a[0], a[1], b[0], b[1]); } return s; }
// standing still for 10 minutes = pause from the moment the person stopped (the time standing is not working time)
const STILL_MIN = 10, STILL_WARN = 8, STILL_M = 40, MOVE_M = 60;
// a warning that stays until it is read (the phone vibrates, it may be in the pocket)
function warnBox(title, text, okTxt, onOk){
  try{ navigator.vibrate && navigator.vibrate([300, 150, 300]); }catch{}
  document.querySelectorAll('.modal.warn-box').forEach(m => m.remove());
  const m = modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn primary" data-ok>${esc(okTxt || t('ok'))}</button>`); m.classList.add('warn-box');
  m.querySelector('[data-ok]').onclick = () => { m.remove(); onOk && onOk(); };
  return m;
}
// walking right next to a colleague: they get told before the time counts only once
function warnTogether(name){
  if(Date.now() - (W.togetherWarned || 0) < 15 * 60e3) return;
  W.togetherWarned = Date.now();
  warnBox(t('togetherT'), t('togetherQ', { n:name }));
}
async function autoPause(){
  const r = W.route; if(!r || r.paused || r.endedAt || W.sim) return;
  // only with fresh GPS fixes (05.12.2026): a tab/phone that gets no positions (second open tab, screen off in the browser) does not
  // know whether the person stands – it paused a walking distributor "from 15:31" while the other tab was recording him walking
  if(!W.gps || !W.gps.at || Date.now() - W.gps.at > 3 * 60e3) return;
  const since = Math.max(r.stillAt || r.startedAt, r.resumedAt || 0, r.startedAt);
  // 2 minutes before: a warning; "Ich arbeite noch" gives another 10 minutes (a big house with many mailboxes)
  if(Date.now() - since >= STILL_WARN * 60e3 && r.stillWarned !== since){
    r.stillWarned = since; saveRoute();
    warnBox(t('stillT'), t('stillQ', { m:STILL_MIN - STILL_WARN }), t('stillWork'), () => { if(W.route && !W.route.paused){ W.route.stillAt = Date.now(); W.route.stillWarned = null; saveRoute(); } });
  }
  if(Date.now() - since < STILL_MIN * 60e3) return;
  document.querySelectorAll('.modal.warn-box').forEach(m => m.remove());
  r.paused = true; r.pausedAt = since; r.autoPaused = true; r.pauseWhy = null; (r.ops = r.ops || []).push({ k:'pause', t:since }, { k:'why', t:since, why:'auto' });
  W.queue = W.queue.filter(p => Date.parse(p.t) < since);   // the standing around after that is not sent
  keepAwake(false); await saveRoute(); flush();
  if(UI.tab === 'map') viewTracking();
  toast(t('autoPaused', { t:new Date(since).toLocaleTimeString(I.lang, { hour:'2-digit', minute:'2-digit' }) }));
}
setInterval(autoPause, 30e3);
async function autoResume(at, lat, lng){
  const r = W.route; if(!r || !r.paused) return;
  at = Math.max(at, r.pausedAt);
  r.breakMs = (r.breakMs || 0) + (at - r.pausedAt); r.paused = false; r.pausedAt = null; r.autoPaused = false; r.resumedAt = at;
  r.stillPos = [lat, lng]; r.stillAt = at; (r.ops = r.ops || []).push({ k:'resume', t:at });
  keepAwake(true); await saveRoute(); flush();
  if(UI.tab === 'map') viewTracking();
  toast(t('autoResumed'));
}
async function pauseRoute(){
  const r = W.route; if(!r || r.paused) return;
  stopDemoWalk(); r.paused = true; r.pausedAt = Date.now(); r.autoPaused = false; r.pauseWhy = null; (r.ops = r.ops || []).push({ k:'pause', t:r.pausedAt });
  await stopWatching(); keepAwake(false); await saveRoute(); flush(); viewTracking();
}
async function resumeRoute(){
  const r = W.route; if(!r || !r.paused) return;
  const now = Date.now(); r.breakMs = (r.breakMs || 0) + (now - r.pausedAt); r.paused = false; r.pausedAt = null; r.autoPaused = false; r.resumedAt = now; r.stillAt = now; r.stillPos = null; (r.ops = r.ops || []).push({ k:'resume', t:now });
  await saveRoute(); await startWatching(); flush(); viewTracking();
}
async function finishRoute(){
  if(!await confirmBox(t('stopQ'), t('stopText'), t('stopYes'), true)) return;
  const r = W.route, task = routeTask(), net = workMs(), dist = r.distance, fl = W.counter ? W.counter.count() : null;
  stopDemoWalk(); keepAwake(false); await stopWatching();
  if(r.paused){ r.breakMs = (r.breakMs || 0) + (Date.now() - r.pausedAt); r.paused = false; r.pausedAt = null; (r.ops = r.ops || []).push({ k:'resume', t:Date.now() }); }
  r.endedAt = Date.now(); await saveRoute(); await flush();
  await loadMe(); workerTab('tasks');
  const plan = task && ((tasks().find(x => x.id === task.id) || {}).plan);
  const next = plan && (plan.work_dates || []).map(d => String(d).slice(0, 10)).filter(d => d > new Date().toISOString().slice(0, 10)).sort()[0];
  const hh = Math.floor(net / 3600000), mm = Math.floor(net % 3600000 / 60000);
  const mo = modal(`<h2>${esc(t('summaryTitle'))}</h2><p>${esc(t('summaryBody', { h:hh + ':' + String(mm).padStart(2, '0') + ' ' + t('h'), d:fmtDist(dist), f: fl == null ? '—' : fmtN(fl) }))}</p>
    <p class="muted">${esc(next ? t('nextDay', { date:fmtDay(next) }) : t('noNext'))}</p><button class="btn primary" data-n>${esc(t('ok'))}</button>`);
  mo.querySelector('[data-n]').onclick = () => mo.remove();
}

/* demo walk (web prototype): follows the planned route when there is one */
async function startDemoWalk(){
  if(W.sim) return stopDemoWalk();
  const task = routeTask(), last = W.track[W.track.length - 1];
  W.sim = { i:0, pts:null, timer:null }; view.refreshDemo && view.refreshDemo();
  const g = $('#gps'); if(g) g.textContent = t('demoRunning');
  let pts;
  if(task && task.plan && task.plan.path && task.plan.path.length > 1){
    pts = Planner.densifyPath(task.plan.path, 5);
    if(W.tracker){ const ni = W.tracker.nextIndex(); if(ni > 0){ const target = W.tracker.samples[ni]; let bi = 0, bd = Infinity; pts.forEach((p, i) => { const d = hav(p[0], p[1], target[0], target[1]); if(d < bd){ bd = d; bi = i; } }); pts = pts.slice(bi); } }
  }else{
    const c = task ? [task.start_lat, task.start_lng] : last ? [last[0], last[1]] : [51.2177, 6.7737];
    pts = await loopPath(c[0], c[1]);
  }
  if(!W.sim) return;
  W.sim.pts = pts; view.follow = true;
  W.sim.timer = setInterval(() => {
    if(!W.sim || !W.route || W.route.endedAt) return stopDemoWalk();
    const p = W.sim.pts[W.sim.i]; if(!p) return stopDemoWalk();
    onLocation(p[0], p[1], 5, Date.now(), W.sim.i === 0 ? 'first' : true); W.sim.i++;
  }, 450);
}
function stopDemoWalk(){ if(W.sim && W.sim.timer) clearInterval(W.sim.timer); W.sim = null; view.refreshDemo && view.refreshDemo(); flush(); }

/* ================= views ================= */
const view = {};   // hooks of the current map screen
// GPS indicator — only about the position signal, never about the route (a route can run while GPS is still searching)
// states: wait (searching) · ok (fix, ±m) · weak (inaccurate) · stale (no fix for 60 s) · denied (no permission) · off (location services off)
function setGps(state){ if(state) W.gps.state = state; renderGps(); }
function renderGps(){
  const g = $('#gps'); if(!g) return;
  if(W.sim){ g.className = 'gps ok'; g.innerHTML = ICONS.gps + esc(t('demoRunning')); return; }
  let st = W.gps.state;
  if((st === 'ok' || st === 'weak') && Date.now() - W.gps.at > 60e3) st = 'stale';
  const cls = { ok:'ok', weak:'warn', stale:'warn', wait:'', denied:'bad', off:'bad' }[st] || '';
  const txt = st === 'ok' ? t('gps_ok', { m:W.gps.acc != null ? W.gps.acc : '?' }) : st === 'weak' ? t('gps_weak', { m:W.gps.acc }) : t('gps_' + st);
  g.className = 'gps ' + cls; g.innerHTML = ICONS.gps + esc(txt);
}
// sending is a third, separate state: points are queued while there is no connection and sent later
function updateSync(){
  const el = $('#sync'); if(!el) return;
  const fail = W.queue.length && (W.flushFailed || !navigator.onLine);
  el.className = 'sync' + (fail ? ' danger-text' : '');
  el.textContent = fail ? t('pending', { n:W.queue.length }) : t('synced');
}

export function workerTab(tab){
  for(const k of Object.keys(view)) delete view[k];
  if(tab === 'map') return viewMap();
  if(tab === 'people') return viewProfile();
  return viewTasks();
}

// workers never see the planned time (only the admin does): it is an estimate, not the pay
function planInfo(task){ return task.plan ? fmtDist(task.plan.length_m) : '—'; }

const dayList = pl => (pl && pl.work_dates || []).map(d => String(d).slice(0, 10)).sort();
const stClass = p => !p ? '' : (p.status === 'accepted' && p.late_dates && !p.late_ok) ? 'warn' : p.status === 'open' ? 'info' : p.status === 'accepted' ? '' : p.status === 'declined' ? 'bad' : p.status === 'done' ? 'ok' : 'warn';
const accClass = p => ({ '':'acc-info', bad:'acc-bad', ok:'acc-ok', warn:'acc-warn' }[stClass(p)] || 'acc-neutral');
const lateWait = p => !!(p && p.status === 'accepted' && p.late_dates && !p.late_ok);   // dates after the deadline, admin has not approved yet
const stLabel = p => !p ? '' : lateWait(p) ? t('stLateWait') : p.status === 'open' ? t('stOpen') : p.status === 'accepted' ? t('stAccepted') : p.status === 'declined' ? t('stDeclined') : p.status === 'done' ? t('stDone') : t('stNew');
function taskDates(tk){ const d = dayList(zoneSum(tk)); return d.length ? d.map(fmtDay).join(', ') : fmtDay(tk.work_date); }
function viewTasks(){
  const list = tasks(), open = openGroups(), unread = ((W.me && W.me.inbox) || []).filter(n => !n.read).length;
  const nNew = list.filter(x => x.plan && zoneSum(x).status === 'offered').length, nAcc = list.filter(x => x.plan && zoneSum(x).status === 'accepted').length;
  shell('tasks', `${topbar(t('myTasks'), null, `<button class="icon-btn" id="helpBtn" aria-label="${esc(t('needHelp'))}">?</button><button class="icon-btn" id="rf" aria-label="${esc(t('refresh'))}">${ICONS.refresh}</button><button class="icon-btn" id="bell" aria-label="${esc(t('inbox'))}" style="position:relative">${ICONS.bell}${unread ? `<span class="badge">${unread}</span>` : ''}</button>`)}
    <div class="pad">
      ${list.length ? `<div class="kpis two"><div class="kpi k-warn"><b>${nNew}</b><span>${esc(t('kNew'))}</span></div><div class="kpi k-info"><b>${nAcc}</b><span>${esc(t('stAccepted'))}</span></div></div>` : ''}
      ${list.length ? list.map((tk, i) => { const pv = zoneSum(tk); return `<button class="card acc ${accClass(pv)} task-card" data-i="${i}">
        <div class="tc-main"><b>${esc(tk.title)}</b>
        <div class="tc-meta"><i>${ICONS.calendar}${esc(taskDates(tk))}</i>${multiZone(tk) ? `<i>${ICONS.map}${esc(t('zonesN', { n:tk.plans.length }))}</i>` : tk.district || tk.city_name ? `<i>${ICONS.pin}${esc([tk.district, tk.city_name].filter(Boolean).join(', '))}</i>` : ''}${pv ? `<i>${ICONS.route}${esc(fmtDist(pv.length_m))}</i><i>${ICONS.mail}${esc(fmtN(pv.mailboxes || 0))}</i>` : ''}</div>
        ${pv ? statusPill(stClass(pv) || 'info', stLabel(pv)) : ''}</div>${ICONS.chevron}</button>`; }).join('')
        : emptyState(t('noTasks'), 'flag')}
      ${open.length ? `<h2 class="sec">${esc(t('openTasks'))} <span class="muted small">(${open.length})</span></h2><p class="small muted" style="margin-top:-6px">${esc(t('openTasksHint'))}</p>
        ${open.map((g, i) => { const tk = g.task, n = g.items.length, mb = g.items.reduce((s, x) => s + (x.plan.mailboxes || 0), 0); return `<button class="card acc acc-info task-card open-card" data-o="${i}">
          <div class="tc-main"><b>${esc(tk.title)}</b>
          <div class="tc-meta"><i>${ICONS.calendar}${esc(fmtDay(tk.work_date))}</i>${tk.district || tk.city_name ? `<i>${ICONS.pin}${esc([tk.district, tk.city_name].filter(Boolean).join(', '))}</i>` : ''}<i>${ICONS.route}${esc(n > 1 ? t('openRoutesN', { n }) : fmtDist(g.items[0].plan.length_m))}</i><i>${ICONS.mail}${esc(fmtN(mb))}</i></div>
          ${statusPill('info', t('stOpen'))}${g.near ? ` <span class="small muted">${esc(t('openNear', { km:fmtN(Math.round(g.near.d / 1000)), c:g.near.name || '' }))}</span>` : ''}</div>${ICONS.chevron}</button>`; }).join('')}` : ''}
      <button class="btn ghost" id="free" style="margin-top:16px">${ICONS.route}${esc(t('freeRoute'))}</button>
      ${NATIVE ? '' : `<p class="note">${esc(t('webNote'))}</p>`}
    </div>`);
  document.querySelectorAll('.task-card[data-i]').forEach(b => b.onclick = () => viewTaskDetail(list[+b.dataset.i]));
  document.querySelectorAll('.task-card[data-o]').forEach(b => b.onclick = () => { const g = open[+b.dataset.o]; g.items.length > 1 ? viewOpenGroup(g) : viewTaskDetail(g.items[0]); });
  $('#bell').onclick = viewInbox; $('#helpBtn').onclick = () => viewHelp(null, () => workerTab('tasks'));
  $('#free').onclick = () => beginRoute(null);
  $('#rf').onclick = async () => { const b = $('#rf'); b.disabled = true; b.style.opacity = .5; try{ await loadMe(); }catch{ toast(t('netErr')); } viewTasks(); };
}
function viewInbox(){
  const items = (W.me && W.me.inbox) || [];
  shell('tasks', `${topbar(t('inbox'), true)}<div class="pad">${items.length ? items.map((n, i) => `<button class="notif ${n.read ? '' : 'new'}" data-i="${i}"><b>${esc(n.title)}</b><span>${esc(n.body || '')}</span></button>`).join('') : emptyState(t('noInbox'), 'bell')}</div>`);
  bindBack(viewTasks);
  document.querySelectorAll('.notif').forEach(b => b.onclick = () => { const n = items[+b.dataset.i]; const tk = tasks().find(x => x.id === n.task_id); if(tk) viewTaskDetail(tk); });
  if(items.some(n => !n.read)){ rpc('mark_notifications_read', { p_token:W.token }).then(() => { items.forEach(n => { n.read = true; }); store.set('me', W.me); }).catch(() => {}); }
}

async function drawCoverage(m, task, below){
  try{
    const cov = await rpc('task_coverage', { p_token:W.token, p_task_id:task.id });
    (cov || []).forEach(line => { if(line.length > 1) L.polyline(line, { color:GREEN_C(), weight:10, opacity:.22, lineCap:'round', interactive:false }).addTo(m); });
    below && below.forEach(l => l.bringToFront());
  }catch{}
}
// the route of a task on a map: every street once, coloured by what is left (see routedraw.js). At first nothing counts as
// walked; redraw(tracker, day) paints the real state as soon as the progress is known.
const DAY_COLORS = ['#2563EB', '#EA580C', '#9333EA', '#0891B2', '#DB2777', '#CA8A04'];   // no green: green means walked
const dayColor = k => DAY_COLORS[k % DAY_COLORS.length];
const runsOf = (pl, path) => cutRemoved(Planner.pathRuns(path).filter(r => r.length > 1).map(r => r.map(q => [q[0], q[1]])), pl);
// the whole planned route, day by day: white edge, a strong colour per day and the day's number where it starts
function drawDays(m, pl){
  const g = L.featureGroup().addTo(m), days = pl.days && pl.days.length > 1 ? pl.days : [{ i0:0, i1:pl.path.length - 1 }];
  const parts = days.map((d, k) => ({ k, runs:runsOf(pl, pl.path.slice(d.i0 || 0, (d.i1 == null ? pl.path.length - 1 : d.i1) + 1)) }));
  const o = { lineJoin:'round', lineCap:'round', interactive:false, smoothFactor:1.2 };
  parts.forEach(x => x.runs.forEach(r => L.polyline(r, { ...o, color:'#fff', weight:8, opacity:.9 }).addTo(g)));
  parts.forEach(x => x.runs.forEach(r => L.polyline(r, { ...o, color:dayColor(x.k), weight:5, opacity:1 }).addTo(g)));
  if(days.length > 1) parts.forEach(x => { const q = x.runs[0] && x.runs[0][0]; if(q) L.marker(q, { icon:L.divIcon({ className:'zone-pin', html:`<span style="background:${dayColor(x.k)}">${x.k + 1}</span>`, iconSize:[26, 26], iconAnchor:[13, 13] }), keyboard:false, interactive:false, zIndexOffset:500 }).addTo(g); });
  return g;
}
const dayLegend = pl => pl && pl.days && pl.days.length > 1 ? `<div class="rt-legend">${pl.days.map((d, k) => `<span><i class="rl" style="background:${dayColor(k)}"></i>${esc(t('dayN', { n:k + 1 }))}${d.length_m ? ' · ' + esc(fmtDist(d.length_m)) : ''}</span>`).join('')}</div>` : '';
function drawTaskBase(m, task, dayIdx, dim){
  let b = L.latLngBounds([[task.start_lat, task.start_lng]]);
  if(task.zone_polygon){ const z = L.polygon(task.zone_polygon, { color:css('--brand'), weight:2, fillOpacity:.06, interactive:false }).addTo(m); b = z.getBounds(); }
  let planLine = null, redraw = () => null; const pl = task.plan;
  if(pl && pl.path && pl.path.length > 1){
    // a route that is still free or only offered: the whole route bright, every day in its own colour with its number
    const preview = (pl.status === 'open' || pl.status === 'offered') && dim == null && !dayIdx;
    if(preview) drawDays(m, pl);
    planLine = L.featureGroup().addTo(m);
    redraw = (tr, day) => { const r = drawPieces(planLine, pl, tr || addSkips(Planner.makeTracker(pl.path), pl), day == null ? (dayIdx || 0) : day, dim, preview);
      // pieces reported as not walkable: orange, dashed (they count as handled, the admin decides)
      for(const x of pl.skipped || []) if(x && x.rep && Array.isArray(x.pts) && x.pts.length > 1) L.polyline(x.pts, { color:'#F97316', weight:6, opacity:.95, dashArray:'10 6', lineCap:'round', interactive:false }).addTo(planLine);
      return r; };
    redraw(null); b = L.latLngBounds(pl.path.map(q => [q[0], q[1]])); { const tl = tripsLeft(pl); drawJumps(m, tl.path, task.travel || (task.bike ? 'bike' : 'bus'), rideMinOf([pl]), tl.rides); }
  }
  L.marker([task.start_lat, task.start_lng], { icon:dot('pin-start', 24) }).addTo(m);
  return { b, planLine, redraw };
}
// a map before the start (order page, map tab): what is walked already, the checkpoints of the day that comes next, the legend
function showTaskProgress(m, task, base, legendEl, then){
  const plan = task.plan; if(!plan || !plan.path || plan.path.length < 2) return;
  const cpLayer = L.layerGroup().addTo(m), cpHl = L.layerGroup().addTo(m), cpState = {};
  // a free or offered route is only looked at: the checkpoint numbers come when the map is close enough (else they pile up)
  if(plan.status === 'open' || plan.status === 'offered'){ const z = () => { if(m.getZoom() >= 14) cpLayer.addTo(m); else cpLayer.remove(); }; m.on('zoomend', z); z(); }
  const paint = prev => {
    const tr = addSkips(Planner.makeTracker(plan.path), plan); tr.addTrack(prev || []);
    const pc = dayProgress(plan, tr), k = Math.max(0, pc.findIndex(p => p < 95)), p = base.redraw(tr, k);
    drawCps(cpLayer, plan, tr, k, (c, n) => showCp(m, cpHl, c, n, false), cpState);
    if(legendEl && p && (plan.status === 'open' || plan.status === 'offered')) legendEl.innerHTML = dayLegend(plan);
    else if(legendEl && p) legendEl.innerHTML = legendHtml(p, (plan.days || []).length > 1) + (p.m.done > 50 ? `<p class="small muted rt-left">${esc(t('lgLeft', { d:fmtDist(p.m.today + p.m.missed) }))}${p.m.missed > 30 ? ' · ' + esc(t('lgMissed', { d:fmtDist(p.m.missed) })) : ''}</p>` : '');
    then && then(tr, prev);
  };
  paint(null);
  rpc('plan_progress', { p_token:W.token, p_plan_id:plan.id }).then(paint).catch(() => {});
}

// after a change: the same screen again with the fresh data (a zone of a joined order stays that zone)
function reopenTask(task){
  const fresh = tasks().find(x => x.id === task.id);
  if(task._zone && fresh && multiZone(fresh)){ const p = fresh.plans.find(q => q.id === task.plan.id); return p ? viewTaskDetail(zoneTask(fresh, p)) : viewZones(fresh); }
  viewTaskDetail(fresh || task);
}
function viewTaskDetail(task){
  if(multiZone(task) && !task._zone) return viewZones(task);
  if(task._zone) W.focus = task;
  const me = W.me || {}, plan = task.plan, hrs = task.work_hours || 7;
  const need = plan ? (plan.days_left > 0 ? plan.days_left : plan.days && plan.days.length > 1 ? plan.days.length : Math.max(1, Math.ceil((plan.minutes || 0) / 60 / hrs))) : 1;   // the planned days decide (7,3 h days must not ask for a third date)
  const today = new Date().toISOString().slice(0, 10), addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const first = (task.work_date && String(task.work_date).slice(0, 10) >= today) ? String(task.work_date).slice(0, 10) : addDays(today, 1);
  const st = plan ? plan.status : null;
  shell('tasks', `${topbar(st === 'open' ? t('openRoute') : t('yourTask'), true)}
    <div class="pad">
      <div class="sec-row" style="margin-top:4px"><h2>${esc(task.title)}</h2>${plan ? statusPill(stClass(plan) || 'info', stLabel(plan)) : ''}</div>
      ${task._zone ? `<p class="small muted" style="margin:-4px 0 10px">${esc(t('zoneOf', { n:task._base.plans.findIndex(p => p.id === plan.id) + 1, k:task._base.plans.length }))} · ${esc(task._base.title)}</p>` : ''}
      <div class="info">
        <div><span>${esc(t('route'))}</span><b>${esc(task._zone ? task._base.title : task.title)}</b></div>
        <div><span>${esc(t('place'))}</span><b>${esc([task.district, task.city_name].filter(Boolean).join(', ') || '—')}</b></div>
        ${task.start_lat != null ? `<div><span>${esc(t('startPoint'))}</span><b><a class="start-addr" data-sa="${task.start_lat},${task.start_lng}" target="_blank" rel="noopener" href="${mapsSearch(task.start_lat, task.start_lng)}">${esc(t('startAddrLoading'))}</a></b></div>` : ''}
        ${task.deadline ? `<div><span>${esc(t('deadlineW'))}</span><b>${esc(fmtDay(task.deadline))}</b></div>` : ''}
        <div><span>${esc(t('dates'))}</span><b>${esc(taskDates(task))}</b></div>
        ${plan ? `<div><span>${esc(t('mailboxes'))}</span><b>${esc(t('mbApprox', { n:fmtN(plan.mailboxes || 0) }))}</b></div>
        <div><span>${esc(t('duration'))}</span><b>${esc(planInfo(task))}</b></div>
        <div id="tdRest" hidden><span>${esc(t('restLbl'))}</span><b></b></div>` : ''}
        ${task.quota_m30 ? `<div><span>${esc(t('quotaInfo'))}</span><b>${fmtN(task.quota_m30)} m / 30 ${esc(t('min'))}</b></div>` : ''}
        ${task.notes ? `<div><span>${esc(t('note'))}</span><b>${esc(task.notes)}</b></div>` : ''}
      </div>
      ${plan && plan.days && plan.days.length > 1 ? `<h2 class="sec">${esc(t('route'))}:</h2><div class="info">${plan.days.map((d, k) => `<div class="day-row" data-dbig="${k}" role="button" tabindex="0"><span>${esc(t('dayN', { n:k + 1 }) + (d.place ? ' · ' + d.place : ''))}${dayList(plan)[k] ? ' · ' + esc(fmtDay(dayList(plan)[k])) : ''}</span><b>${esc(t('routeLineW', { km:fmtDist(d.length_m), mb:fmtN(d.mailboxes || 0) }))} <i id="dp${k}"></i></b></div>`).join('')}</div>` : ''}
      <div class="mapbox" id="tdMap"></div>
      <div id="tdLegend"></div>
      ${plan && st !== 'open' ? `<button class="link" id="tdHelp" style="margin:2px 0 10px">${esc(t('helpRouteLink'))}</button>` : ''}
      ${plan && plan.path && plan.path.length > 1 ? `<button class="btn ghost small" id="tdBig" style="margin-top:8px">${ICONS.expand}${esc(t('rvBig'))}</button>` : ''}
      ${plan ? '' : `<p class="note">${esc(t('noPlan'))}</p>`}
      ${plan && st === 'open' ? `<p class="hint">${esc(t('openDetailHint'))}</p>` : ''}
      ${plan && (st === 'offered' || st === 'open') ? `<h2 class="sec">${esc(t('pickDays'))}</h2><p class="small muted" style="margin-top:-6px">${esc(t('dayHintW', { n:need }))}</p>
        <div class="dates">${Array.from({ length:need }, (_, i) => `<label><span>${esc(t('dayN', { n:i + 1 }))}</span><input class="in" type="date" data-day="${i}" min="${today}" value="${addDays(first, i)}"></label>`).join('')}</div>
        <p class="small" id="lateNote" hidden style="color:var(--color-warning,#B45309);margin:6px 0 0"></p>
        ${st === 'open' ? `<button class="btn primary" id="claim">${esc(t('claim'))}</button>` : `<button class="btn primary" id="acc">${esc(t('accept'))}</button><button class="btn ghost" id="dec">${esc(t('decline'))}</button>`}<div class="err" id="accErr"></div><p class="small muted" id="cmNote" style="margin:10px 0 0"></p>` : ''}
      ${plan && lateWait(plan) ? `<div class="warnbox">${esc(t('lateWaitText', { dl:fmtDay(task.deadline) }))}</div>` : ''}
      ${plan && st === 'accepted' ? `<p class="hint">${esc(t('yourDates'))}: <b>${esc(dayList(plan).map(fmtDay).join(', '))}</b> <button class="link" id="chgDates">${esc(t('chgDates'))}</button> · <button class="link danger-text" id="cnPlan">${esc(cancelLabel())}</button></p>
        <div id="chgBox" hidden><div class="dates">${Array.from({ length:need }, (_, i) => `<label><span>${esc(t('dayN', { n:i + 1 }))}</span><input class="in" type="date" data-cday="${i}" value="${esc(dayList(plan)[i] || addDays(dayList(plan)[0] || first, i))}"></label>`).join('')}</div>
        <p class="small" id="lateNote2" hidden style="color:var(--color-warning,#B45309);margin:6px 0 0"></p><button class="btn primary" id="chgSave">${esc(t('save'))}</button><div class="err" id="chgErr"></div></div>` : ''}
      ${plan && st === 'declined' ? `<p class="note">${esc(t('stDeclined'))}</p>` : ''}
      ${(!plan || st === 'accepted') ? `<button class="btn primary big" id="go">${ICONS.play}<span>${esc(t('startRoute'))}</span></button>` : ''}
      <div class="rr-btns" id="dirRow"><a class="btn ghost" id="dirG" target="_blank" rel="noopener" href="${esc((task.bike ? rideLink(task) : gTransit)(task.start_lat, task.start_lng))}">${ICONS.pin}${esc(t(task.bike ? rideTxt(task) : 'directions'))}</a><a class="btn ghost" id="dirA" target="_blank" rel="noopener" href="${esc(aTransit(task.start_lat, task.start_lng))}">${ICONS.map}${esc(t('appleMaps'))}</a></div>
    </div>`); setLoc('task/' + task.id);
  bindBack(() => { if(task._zone) return viewZones(tasks().find(x => x.id === task.id) || task._base);
    const g = st === 'open' ? openGroup(task.id) : null; return g && g.items.length > 1 ? viewOpenGroup(g) : workerTab('tasks'); });
  // a date after the order's deadline is allowed, but the admin has to approve it: say so while the dates are picked
  const lateCheck = (sel, note) => { const el = $(note); if(!el || !task.deadline) return; const dl = String(task.deadline).slice(0, 10);
    const late = [...document.querySelectorAll(sel)].map(i => i.value).filter(v => v && v > dl);
    el.hidden = !late.length; el.textContent = late.length ? t('lateWarn', { dl:fmtDay(dl) }) : ''; };
  document.querySelectorAll('[data-day]').forEach(i => i.addEventListener('change', () => lateCheck('[data-day]', '#lateNote'))); lateCheck('[data-day]', '#lateNote');
  document.querySelectorAll('[data-cday]').forEach(i => i.addEventListener('change', () => lateCheck('[data-cday]', '#lateNote2')));
  if(st === 'open'){ const p0 = document.querySelector('.sec-row'); if(p0) p0.insertAdjacentHTML('afterend', `<p class="small muted" style="margin:-4px 0 10px">${esc(t('planRoute', { n:plan.idx + 1 }))}</p>`); }
  const m = makeMap($('#tdMap'), [task.start_lat, task.start_lng], 14, { dragging:true });
  const base = drawTaskBase(m, task), { b } = base; fit(m, b, 16);
  if(task._zone) (task._base.others || []).filter(o => o.place && o.place === plan.place && o.path && o.path.length > 1).forEach(o => L.polyline(Planner.pathRuns(o.path), { color:'#64748B', weight:3, opacity:.45, dashArray:'4 6', interactive:false }).addTo(m));   // the colleague's part of the same place, faded
  if(!task._zone && plan && st !== 'open') colleagueToggle(m, task, () => (W.route && W.route.task && W.route.task.id === task.id && W.prev ? [W.prev] : []), '#tdMap');
  document.querySelectorAll('[data-sa]').forEach(a => { const [la, ln] = a.dataset.sa.split(',').map(Number); startAddress(la, ln).then(v => { a.textContent = v || `${la.toFixed(5)}, ${ln.toFixed(5)}`; }); });   // start address (24.12.2026)
  if($('#go')) $('#go').onclick = () => beginRoute(task);
  commitNote(rpc, W.token, $('#cmNote'));
  if($('#tdHelp')) $('#tdHelp').onclick = () => viewHelp(plan.id, () => viewTaskDetail(task));
  if($('#tdBig')) $('#tdBig').onclick = () => bigRouteMap(task, null);
  document.querySelectorAll('[data-dbig]').forEach(r => { r.onclick = () => bigRouteMap(task, +r.dataset.dbig); r.onkeydown = e => { if(e.key === 'Enter') bigRouteMap(task, +r.dataset.dbig); }; });
  if(plan && plan.path && plan.path.length > 1 && st !== 'declined'){   // what of the route is already walked (by anybody) and what is still open
    showTaskProgress(m, task, base, $('#tdLegend'), (tr, prev) => {
      if(!prev) return;
      const multi = plan.days && plan.days.length > 1, rest = restOf(plan, tr), restMin = rest.min, restM = rest.m, dp = rest.days.map(x => x.pct);
      const row = $('#tdRest'); if(row && dp.some(x => x > 0)){ row.hidden = false; row.querySelector('b').textContent = restMin > 1 ? '≈ ' + fmtDist(restM) : t('restNone'); }
      if(!multi || st !== 'accepted') return;
      const pc = dayProgress(plan, tr); pc.forEach((p, k) => { const el = $('#dp' + k); if(el) el.innerHTML = p >= 95 ? statusPill('ok', t('stDone')) : p ? '· ' + p + '%' : ''; });
      const next = pc.findIndex(p => p < 95), go = $('#go');
      if(next >= 0 && plan.days[next]){ const q = plan.path[plan.days[next].i0]; if(q){ const g = $('#dirG'), a = $('#dirA'); if(g) g.href = (task.bike ? rideLink(task) : gTransit)(q[0], q[1]); if(a) a.href = aTransit(q[0], q[1]); } } if(go && next >= 0) go.querySelector('span').textContent = t(pc[next] >= 3 ? 'contDayN' : 'startDayN', { n:next + 1 });
    });
  }
  if($('#cnPlan')) $('#cnPlan').onclick = async () => { if(await cancelDialog(rpc, W.token, plan.id, [...dayList(plan)].sort()[0])){ await loadMe(); workerTab('tasks'); } };
  if($('#chgDates')) $('#chgDates').onclick = () => { $('#chgBox').hidden = !$('#chgBox').hidden; };
  if($('#chgSave')) $('#chgSave').onclick = async () => {
    const dates = [...document.querySelectorAll('[data-cday]')].map(i => i.value).filter(Boolean);
    if(dates.length < need || new Set(dates).size !== dates.length){ $('#chgErr').textContent = t('e_date_required'); return; }
    $('#chgSave').disabled = true;
    try{ await rpc('respond_plan', { p_token:W.token, p_plan_id:plan.id, p_accept:true, p_dates:dates.sort() }); await loadMe(); toast(t('saved')); reopenTask(task); }
    catch(e){ $('#chgErr').textContent = errText(e); $('#chgSave').disabled = false; }
  };
  if($('#acc')) $('#acc').onclick = async () => {
    const dates = [...document.querySelectorAll('[data-day]')].map(i => i.value).filter(Boolean);
    if(dates.length < need || new Set(dates).size !== dates.length){ $('#accErr').textContent = t('e_date_required'); return; }
    if(!await commitDialog(rpc, W.token)) return;
    $('#acc').disabled = true;
    try{ await rpc('respond_plan', { p_token:W.token, p_plan_id:plan.id, p_accept:true, p_dates:dates.sort() }); await loadMe(); toast(t('stAccepted')); reopenTask(task); }
    catch(e){ $('#accErr').textContent = errText(e); $('#acc').disabled = false; }
  };
  if($('#claim')) $('#claim').onclick = async () => {
    const dates = [...document.querySelectorAll('[data-day]')].map(i => i.value).filter(Boolean);
    if(dates.length < need || new Set(dates).size !== dates.length){ $('#accErr').textContent = t('e_date_required'); return; }
    if(!await commitDialog(rpc, W.token)) return;
    $('#claim').disabled = true;
    try{
      await rpc('claim_plan', { p_token:W.token, p_plan_id:plan.id, p_dates:dates.sort() }); await loadMe(); toast(t('claimed'));
      const mine = tasks().find(x => x.id === task.id); if(mine) viewTaskDetail(mine); else workerTab('tasks');
    }catch(e){
      $('#accErr').textContent = errText(e); $('#claim').disabled = false;
      if(/plan_taken|plan_not_found/.test(e.message || '')){ $('#claim').disabled = true; loadMe().catch(() => {}); }   // gone: the list is refreshed for the way back
    }
  };
  if($('#dec')) $('#dec').onclick = async () => {
    if(!await confirmBox(t('declineQ'), t('declineText'), t('decline'), true)) return;
    try{ await rpc('respond_plan', { p_token:W.token, p_plan_id:plan.id, p_accept:false, p_dates:[] }); await loadMe(); workerTab('tasks'); }catch(e){ $('#accErr').textContent = errText(e); }
  };
}

/* ================= help: frequent questions, report a problem with a route ================= */
// planId: the route the report is about is chosen already (from the order page / while walking); back: where "back" leads
async function viewHelp(planId, back){
  const plans = tasks().flatMap(tk => (multiZone(tk) ? tk.plans : tk.plan ? [tk.plan] : []).filter(p => p.status !== 'declined').map(p => ({ id:p.id, label:[tk.title, multiZone(tk) ? p.place : ''].filter(Boolean).join(' · ') })));
  const live = W.route && !W.route.endedAt && W.route.task && W.route.task.plan ? W.route.task.plan.id : null, pre = planId || live || (plans.length === 1 ? plans[0].id : '');
  const faq = faqFor(I.lang);
  shell(UI.tab || 'tasks', `${topbar(t('needHelp'), true)}
    <div class="pad help">
      <h2 class="sec" style="margin-top:4px">${esc(t('introSec'))}</h2>
      <button class="btn ghost" id="hpVideo" style="margin-bottom:6px">${ICONS.play}${esc(t('introBtn'))}</button>
      <h2 class="sec">${esc(t('helpFaq'))}</h2>
      <div class="faq">${faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div>
      <h2 class="sec" id="hpForm">${esc(t('helpProblem'))}</h2>
      <p class="small muted" style="margin-top:-6px">${esc(t('helpProblemSub'))}</p>
      <div class="card" style="display:block">
        <label class="f" for="hpPlan" style="margin-top:0">${esc(t('helpWhich'))}</label>
        <select class="in" id="hpPlan"><option value="">${esc(t('helpNoRoute'))}</option>${plans.map(p => `<option value="${p.id}" ${p.id === pre ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
        <label class="f">${esc(t('helpReason'))}</label>
        <div class="reasons" role="radiogroup">${REASONS.map(r => `<button type="button" class="chip" role="radio" aria-checked="false" data-r="${r}">${esc(t('hr_' + r))}</button>`).join('')}</div>
        ${amountFieldHtml()}
        <label class="f" for="hpText">${esc(t('helpText'))}</label>
        <textarea class="in" id="hpText" rows="3" maxlength="1000" placeholder="${esc(t('helpTextPh'))}"></textarea>
        <button class="btn primary" id="hpSend" style="margin-top:12px">${esc(t('helpSend'))}</button><div class="err" id="hpErr" role="alert"></div>
      </div>
      <h2 class="sec">${esc(t('helpMine'))}</h2>
      <div id="hpMine"><p class="small muted">…</p></div>
    </div>`); setLoc('help');
  bindBack(back || (() => workerTab('tasks')));
  $('#hpVideo').onclick = () => introVideo();
  let reason = '';
  const amt = bindAmount();   // optional "about how many" (only for no mailboxes / flyers)
  document.querySelectorAll('.reasons .chip[data-r]').forEach(b => b.onclick = () => { reason = b.dataset.r; document.querySelectorAll('.reasons .chip[data-r]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); $('#hpErr').textContent = ''; amt.show(reason); });
  if(planId) setTimeout(() => { const el = $('#hpForm'); if(el) el.scrollIntoView({ block:'start' }); }, 50);
  const mine = async () => {
    const box = $('#hpMine'); if(!box) return;
    try{
      const list = await rpc('my_help', { p_token:W.token }); if(!$('#hpMine')) return;
      box.innerHTML = (list || []).length ? list.map(h => `<div class="notif ${h.status === 'open' ? 'new' : ''}"><b>${esc(t('hr_' + h.reason) === 'hr_' + h.reason ? h.reason : t('hr_' + h.reason))}</b> ${statusPill(h.status === 'open' ? 'warn' : 'ok', t(h.status === 'open' ? 'helpOpen' : 'helpDone'))}
        <span class="muted small" style="display:block">${esc([h.title, new Date(h.created_at).toLocaleString(I.lang, { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' })].filter(Boolean).join(' · '))}</span>
        ${h.body ? `<p style="margin:6px 0 0">${esc(h.body)}</p>` : ''}${h.answer ? `<p class="help-answer"><b>${esc(t('helpAnswer'))}:</b> ${esc(h.answer)}</p>` : ''}</div>`).join('') : `<p class="small muted">${esc(t('helpNone'))}</p>`;
    }catch{ box.innerHTML = `<p class="small muted">${esc(t('helpNone'))}</p>`; }
  };
  mine();
  $('#hpSend').onclick = async () => {
    const text = $('#hpText').value.trim();
    if(!reason){ $('#hpErr').textContent = t('helpPickReason'); return; }
    if(reason === 'other' && text.length < 5){ $('#hpErr').textContent = t('helpWriteText'); return; }
    const extra = amt.read(reason); if(extra.error){ $('#hpErr').textContent = extra.error; $('#hpAmt').focus(); return; }
    const me = W.route && !W.route.endedAt && W.track.length ? W.track[W.track.length - 1] : null;
    $('#hpSend').disabled = true; $('#hpErr').textContent = '';
    try{
      await sendHelp(rpc, { p_token:W.token, p_plan_id:$('#hpPlan').value || null, p_reason:reason, p_text:text, p_lat:me ? me[0] : null, p_lng:me ? me[1] : null }, extra, reason);
      let rep = null; if(REPLACE_REASONS.includes(reason)){ try{ rep = await replaceAfterReport($('#hpPlan').value || null, reason, me); }catch{ rep = null; } }
      if(rep && rep.n) toast(t('repOk', { n:rep.n, mb:fmtN(rep.mb) })); else
      toast(t('helpSent')); $('#hpText').value = ''; reason = ''; document.querySelectorAll('.reasons .chip').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-checked', false); }); amt.reset(); mine();
    }catch(e){ $('#hpErr').textContent = errText(e); }
    if($('#hpSend')) $('#hpSend').disabled = false;
  };
}

/* ================= replacement streets ================= */
// A piece reported as closed / without mailboxes / without access during the shift: it is marked as reported (orange, counts as
// handled for the guidance, the admin decides later) and the nearest reserve streets with about as many mailboxes are put into
// today's route, so the flyers are not left over. Needs signal (the report itself does too). → { n, mb } or null (no piece here)
const REPLACE_REASONS = ['closed', 'nobox', 'private'];
const REPLACE_ON = false;   // 05.12.2026: switched off (also on the server) – a reported piece is only marked, nothing is added to the route
async function replaceAfterReport(planId, reason, me){
  const pl = W.route && !W.route.endedAt && W.route.task && W.route.task.plan;
  if(!pl || !me || (planId && planId !== pl.id) || !pl.path || pl.path.length < 2) return null;
  ensureTracker(); if(!W.tracker) return null;
  const nav = makeNav(pl), day = W.route.dayIdx || 0;
  const pc = pieceAt(W.tracker.samples, i => W.tracker.isDone(i), i => nav.dayAt(nav.posOf[i]) === day, me[0], me[1]);
  if(!pc) return null;
  const need = piecesBoxes(pl.boxes, pc.pts);
  let res = [], take = [];
  if(REPLACE_ON && need > 0){ try{ res = await rpc('plan_reserve', { p_token:W.token, p_plan_id:pl.id }) || []; }catch{ res = []; } take = pickReserve(res, pc.pts, need, [me[0], me[1]]); }
  const nd = take.length ? insertDetour(pl, day, take.map(i => res[i].p)) : null;
  const out = await rpc('replace_piece', { p_token:W.token, p_plan_id:pl.id, p_pts:pc.pts, p_reason:reason, p_take:take, p_path:nd ? nd.path : null, p_days:nd ? nd.days : null, p_steps:nd && pl.steps && pl.steps.length ? nd.steps : null });
  (pl.skipped = pl.skipped || []).push({ pts:pc.pts, why:reason, rep:true, by:(W.me && W.me.name) || '' });
  let mb = 0;
  if(nd){
    const add = take.map(i => { const p = res[i].p, m = p[Math.floor(p.length / 2)]; mb += res[i].mb || 0; return [m[0], m[1], res[i].mb || 1]; });
    Object.assign(pl, { path:nd.path, days:nd.days, steps:pl.steps && pl.steps.length ? nd.steps : pl.steps, boxes:[...(pl.boxes || []), ...add], mailboxes:(pl.mailboxes || 0) + mb });
  }
  const fresh = allPlans().find(p => p.id === pl.id);
  if(fresh && fresh !== pl) Object.assign(fresh, { skipped:pl.skipped, path:pl.path, days:pl.days, steps:pl.steps, boxes:pl.boxes, mailboxes:pl.mailboxes });
  W.tracker = null; W.counter = null; await saveRoute(); ensureTracker();
  loadMe().catch(() => {});
  return { n:take.length, mb:(out && out.mb) || mb };
}

/* ================= joined orders: all zones ================= */
const ZONE_COLORS = ['#2563EB', '#EA580C', '#16A34A', '#9333EA', '#DC2626', '#0891B2', '#CA8A04', '#DB2777', '#4F46E5', '#65A30D', '#0D9488', '#B45309'];
const zoneOrders = {};   // task id -> plan ids in the order the person wants (kept on the phone)
function zonesOrdered(tk){
  const ps = tk.plans.slice(), saved = zoneOrders[tk.id];
  const first = p => dayList(p)[0] || '9999';
  ps.sort((a, b) => first(a) < first(b) ? -1 : first(a) > first(b) ? 1 : a.idx - b.idx);
  if(saved){ const pos = id => { const i = saved.indexOf(id); return i < 0 ? 1e6 : i; }; ps.sort((a, b) => pos(a.id) - pos(b.id)); }
  return ps;
}
// the zone to go on with: the accepted one with the nearest working day from today on, else the first accepted one in the own order
function nextZone(tk){
  const today = new Date().toISOString().slice(0, 10), ps = zonesOrdered(tk).filter(p => p.status === 'accepted');
  const up = ps.filter(p => dayList(p).some(d => d >= today)).sort((a, b) => (dayList(a).find(d => d >= today) < dayList(b).find(d => d >= today) ? -1 : 1));
  const p = up[0] || ps[0]; return p ? zoneTask(tk, p) : null;
}
// one free order with several routes: all of them on one map, the person picks one and takes it
function viewOpenGroup(g){
  const tk = g.task, ps = g.items, col = k => ZONE_COLORS[k % ZONE_COLORS.length];
  const mb = ps.reduce((s, x) => s + (x.plan.mailboxes || 0), 0), len = ps.reduce((s, x) => s + (x.plan.length_m || 0), 0);
  shell('tasks', `${topbar(t('openTask'), true)}
    <div class="pad">
      <div class="sec-row" style="margin-top:4px"><h2>${esc(tk.title)}</h2>${statusPill('info', t('stOpen'))}</div>
      <p class="small muted" style="margin:-4px 0 10px">${esc([fmtDay(tk.work_date), [tk.district, tk.city_name].filter(Boolean).join(', ')].filter(x => x && x !== '—').join(' · '))}${g.near ? ' · ' + esc(t('openNear', { km:fmtN(Math.round(g.near.d / 1000)), c:g.near.name || '' })) : ''}</p>
      <div class="kpis"><div class="kpi k-info"><b>${ps.length}</b><span>${esc(t('openRoutesFree'))}</span></div><div class="kpi"><b>${esc(fmtN(mb))}</b><span>${esc(t('mailboxes'))}</span></div><div class="kpi"><b>${esc(fmtDist(len))}</b><span>${esc(t('routeLen'))}</span></div></div>
      <p class="small muted" style="margin-top:-4px">${esc(t('openPickHint'))}</p>
      <div class="mapbox zones-map" id="ogMap"></div>
      <div class="zone-list">${ps.map((x, k) => `<div class="zone-row">
        <span class="zn" style="background:${col(k)}">${x.plan.idx + 1}</span>
        <button class="zr-main" data-pick="${k}"><b>${esc(t('planRoute', { n:x.plan.idx + 1 }))}${x.plan.place ? ' · ' + esc(x.plan.place) : ''}</b>
          <span class="zr-meta">${esc(fmtDist(x.plan.length_m))} · ${ICONS.mail}${esc(fmtN(x.plan.mailboxes || 0))}${x.plan.days && x.plan.days.length > 1 ? ' · ' + esc(t('openDaysN', { n:x.plan.days.length })) : ''}</span></button>
        ${ICONS.chevron}</div>`).join('')}</div>
    </div>`); setLoc('open/' + tk.id);
  bindBack(() => workerTab('tasks'));
  const pick = k => viewTaskDetail(ps[k]);
  document.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => pick(+b.dataset.pick));
  const m = makeMap($('#ogMap'), [tk.start_lat, tk.start_lng], 12, { dragging:true }), b = L.latLngBounds([]);
  // one route in focus: the others fade, the chosen one comes to the front
  const lines = [], hl = k => lines.forEach((x, j) => { if(!x) return; const on = k == null || j === k; x[0].setStyle({ opacity:on ? .9 : .15 }); x[1].setStyle({ opacity:on ? 1 : .25 }); if(k === j){ x[0].bringToFront(); x[1].bringToFront(); } });
  document.querySelectorAll('[data-pick]').forEach(r => { const k = +r.dataset.pick; r.onmouseenter = () => hl(k); r.onmouseleave = () => hl(null); r.onfocus = () => hl(k); r.onblur = () => hl(null); });
  ps.forEach((x, k) => {
    const p = x.plan; if(!p.path || p.path.length < 2) return;
    const runs = runsOf(p, p.path), edge = L.polyline(runs, { color:'#fff', weight:8, opacity:.9, lineJoin:'round', lineCap:'round', interactive:false }).addTo(m);
    const l = L.polyline(runs, { color:col(k), weight:5, opacity:1, lineJoin:'round', lineCap:'round' }).addTo(m); b.extend(l.getBounds()); lines[k] = [edge, l];
    l.bindTooltip(esc(t('planRoute', { n:p.idx + 1 })), { sticky:true }); l.on('click', () => pick(k)); l.on('mouseover', () => hl(k)); l.on('mouseout', () => hl(null));
    L.marker(l.getBounds().getCenter(), { icon:L.divIcon({ className:'zone-pin', html:`<span style="background:${col(k)}">${p.idx + 1}</span>`, iconSize:[26, 26], iconAnchor:[13, 13] }), keyboard:false }).on('click', () => pick(k)).addTo(m);
  });
  if(tk.start_lat != null) L.marker([tk.start_lat, tk.start_lng], { icon:dot('pin-start', 24) }).addTo(m);
  if(b.isValid()) fit(m, b, 30);
}
async function viewZones(task){
  if(!(task.id in zoneOrders)){ try{ zoneOrders[task.id] = await store.get('zo:' + task.id) || null; }catch{ zoneOrders[task.id] = null; } }
  const ps = zonesOrdered(task), sum = zoneSum(task), others = task.others || [], hrs = task.work_hours || 7;
  const today = new Date().toISOString().slice(0, 10), tomorrow = (() => { const x = new Date(); x.setDate(x.getDate() + 1); return x.toISOString().slice(0, 10); })();
  const nOffered = ps.filter(p => p.status === 'offered').length, col = k => ZONE_COLORS[k % ZONE_COLORS.length];
  shell('tasks', `${topbar(t('zonesTitle'), true)}
    <div class="pad">
      <div class="sec-row" style="margin-top:4px"><h2>${esc(task.title)}</h2>${statusPill(stClass(sum) || 'info', stLabel(sum))}</div>
      <div class="kpis"><div class="kpi k-info"><b>${ps.length}</b><span>${esc(t('zonesMine'))}</span></div><div class="kpi"><b>${esc(fmtN(sum.mailboxes))}</b><span>${esc(t('mailboxes'))}</span></div><div class="kpi"><b>${esc(fmtDist(sum.length_m))}</b><span>${esc(t('routeLen'))}</span></div></div>
      <p class="small muted" style="margin-top:-4px">${esc(t('zonesHint'))}</p>
      <div class="mapbox zones-map" id="zMap"></div>
      <div class="zones-legend small">${others.length ? `<span><i class="zl-line"></i>${esc(t('zonesMine'))}</span><span><i class="zl-other"></i>${esc(t('zonesOther'))}${[...new Set(others.map(o => o.who).filter(Boolean))].length ? ': ' + esc([...new Set(others.map(o => o.who).filter(Boolean))].join(', ')) : ''}</span>` : ''}</div>
      <button class="btn ghost small" id="zBig" style="margin-top:4px">${ICONS.expand}${esc(t('zonesBig'))}</button>
      <div class="zone-list">${ps.map((p, k) => `<div class="zone-row">
        <span class="zn" style="background:${col(k)}">${k + 1}</span>
        <button class="zr-main" data-open="${p.id}"><b>${esc(p.place || t('planRoute', { n:p.idx + 1 }))}</b>
          <span class="zr-meta">${esc(fmtDist(p.length_m))} · ${ICONS.mail}${esc(fmtN(p.mailboxes || 0))}</span>
          <span class="zr-st">${statusPill(stClass(p) || 'info', stLabel(p))}${dayList(p).length ? ` <span class="muted">${esc(dayList(p).map(fmtDay).join(', '))}</span>` : ''} <i id="zp${p.id}"></i></span></button>
        <div class="zr-mv"><button class="icon-btn" data-up="${k}" aria-label="${esc(t('zoneUp'))}" ${k ? '' : 'disabled'}>↑</button><button class="icon-btn" data-down="${k}" aria-label="${esc(t('zoneDown'))}" ${k < ps.length - 1 ? '' : 'disabled'}>↓</button></div>
      </div>`).join('')}</div>
      ${nOffered ? `<h2 class="sec">${esc(t('zonesAll'))}</h2><p class="small muted" style="margin-top:-6px">${esc(t('zonesAllHint', { h:String(hrs).replace('.', ',') }))}</p>
        <div class="dates"><label><span>${esc(t('zonesFrom'))}</span><input class="in" type="date" id="zFrom" min="${today}" value="${String(task.work_date || '').slice(0, 10) >= today ? String(task.work_date).slice(0, 10) : tomorrow}"></label></div>
        ${task.deadline ? `<p class="small muted" style="margin:6px 0 0">${esc(t('deadlineW'))}: ${esc(fmtDay(task.deadline))} · ${esc(t('lateHint'))}</p>` : ''}<button class="btn primary" id="zAcc">${esc(t('zonesAll'))}</button><div class="err" id="zErr"></div>` : ''}
    </div>`); setLoc('task/' + task.id);
  bindBack(() => workerTab('tasks'));
  const open = id => { const p = task.plans.find(q => q.id === id); if(p) viewTaskDetail(zoneTask(task, p)); };
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
  const move = async (k, d) => { const ids = ps.map(p => p.id); [ids[k], ids[k + d]] = [ids[k + d], ids[k]]; zoneOrders[task.id] = ids; try{ await store.set('zo:' + task.id, ids); }catch{} const y = scrollY; await viewZones(task); scrollTo(0, y); };
  document.querySelectorAll('[data-up]').forEach(b => b.onclick = () => move(+b.dataset.up, -1));
  document.querySelectorAll('[data-down]').forEach(b => b.onclick = () => move(+b.dataset.down, 1));
  // the map: the colleagues' routes faded below, the own zones in their colour with the number of the own order
  const m = makeMap($('#zMap'), [task.start_lat, task.start_lng], 12, { dragging:true }), b = L.latLngBounds([]);
  others.forEach(o => { if(o.path && o.path.length > 1){ const l = L.polyline(Planner.pathRuns(o.path), { color:'#64748B', weight:3, opacity:.45, dashArray:'4 6', lineJoin:'round' }).addTo(m); l.bindTooltip(esc([o.who, o.place].filter(Boolean).join(' · ')), { sticky:true }); b.extend(l.getBounds()); } });
  ps.forEach((p, k) => {
    if(!p.path || p.path.length < 2) return;
    const l = L.polyline(Planner.pathRuns(p.path), { color:col(k), weight:4, opacity:.9, lineJoin:'round' }).addTo(m); b.extend(l.getBounds());
    l.bindTooltip(esc((k + 1) + ' · ' + (p.place || '')), { sticky:true }); l.on('click', () => open(p.id));
    const c = l.getBounds().getCenter();
    L.marker(c, { icon:L.divIcon({ className:'zone-pin', html:`<span style="background:${col(k)}">${k + 1}</span>`, iconSize:[26, 26], iconAnchor:[13, 13] }), keyboard:false }).on('click', () => open(p.id)).addTo(m);
  });
  if(b.isValid()) fit(m, b, 30);
  $('#zBig').onclick = () => openMapView({
    title:task.title, lines:[t('zonesN', { n:ps.length })],
    stats:[[t('routeLen'), fmtDist(sum.length_m)], [t('mailboxes'), fmtN(sum.mailboxes || 0)]],
    legend:ps.map((p, k) => ({ color:col(k), label:(k + 1) + ' · ' + (p.place || ''), sub:fmtDist(p.length_m) + ' · ' + fmtN(p.mailboxes || 0) })),
    layers:[...(others.length ? [{ key:'oth', label:t('zonesOther'), add:g => others.forEach(o => o.path && o.path.length > 1 && L.polyline(Planner.pathRuns(o.path), { color:'#64748B', weight:3, opacity:.5, dashArray:'4 6' }).addTo(g)) }] : []),
      ...ps.map((p, k) => ({ key:'z' + k, label:(k + 1) + ' · ' + (p.place || ''), add:g => { if(p.path && p.path.length > 1){ L.polyline(Planner.pathRuns(p.path), { color:'#fff', weight:8, opacity:.9 }).addTo(g); L.polyline(Planner.pathRuns(p.path), { color:col(k), weight:5, opacity:.95 }).addTo(g); } } }))],
    back:() => viewZones(tasks().find(x => x.id === task.id) || task),
  });
  // how far every accepted zone is already walked (by anybody), one after the other
  (async () => { for(const p of ps){ if(p.status !== 'accepted' || !p.path || p.path.length < 2) continue; try{
    const prev = await rpc('plan_progress', { p_token:W.token, p_plan_id:p.id }); const el = document.getElementById('zp' + p.id); if(!el) return;
    const tr = addSkips(Planner.makeTracker(p.path), p); tr.addTrack(prev || []); const pc = tr.pct(); if(pc) el.innerHTML = pc >= 95 ? statusPill('ok', t('stDone')) : '· ' + pc + '%';
  }catch{} } })();
  // accept all waiting zones at once: the days follow the own order, filled up to the working hours of a day
  if($('#zAcc')) $('#zAcc').onclick = async () => {
    const from = $('#zFrom').value; if(!from){ $('#zErr').textContent = t('e_date_required'); return; }
    if(!await commitDialog(rpc, W.token)) return;
    const cap = hrs * 60, add = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    let day = 0, used = 0; const todo = [];
    for(const p of ps){
      if(p.status !== 'offered') continue;
      const mins = p.minutes || 0, nd = p.days && p.days.length > 1 ? p.days.length : Math.max(1, Math.ceil(mins / 60 / hrs));
      if(used > 0 && (nd > 1 || used + mins > cap * 1.1)){ day++; used = 0; }
      todo.push([p, Array.from({ length:nd }, (_, i) => add(from, day + i))]);
      if(nd > 1){ day += nd; used = 0; } else used += mins;
    }
    $('#zAcc').disabled = true; $('#zErr').textContent = '';
    let ok = 0;
    for(const [p, dates] of todo){ try{ await rpc('respond_plan', { p_token:W.token, p_plan_id:p.id, p_accept:true, p_dates:dates }); ok++; }catch(e){ $('#zErr').textContent = errText(e); } }
    await loadMe(); if(ok) toast(t('zonesAccepted', { n:ok }));
    viewZones(tasks().find(x => x.id === task.id) || task);
  };
}

// the planned route on the whole screen; with several working days every day is a layer (dayIdx: only that day shown)
function bigRouteMap(task, dayIdx){
  const pl = task.plan, days = pl.days && pl.days.length > 1 ? pl.days : null, dates = dayList(pl);
  const layers = days ? days.map((d, k) => ({ key:'d' + k, label:t('dayN', { n:k + 1 }) + (d.place ? ' · ' + d.place : ''), on:dayIdx == null || dayIdx === k,
      add:g => { L.polyline(cutRemoved(Planner.pathRuns(pl.path.slice(d.i0, d.i1 + 1)), pl), { color:'#fff', weight:9, opacity:.9, lineJoin:'round' }).addTo(g); L.polyline(cutRemoved(Planner.pathRuns(pl.path.slice(d.i0, d.i1 + 1)), pl), { color:DAY_COLORS[k % DAY_COLORS.length], weight:5, opacity:.95, lineJoin:'round' }).addTo(g); } }))
    : [{ key:'route', label:t('route'), add:g => L.polyline(cutRemoved(Planner.pathRuns(pl.path), pl), { color:pl.color || '#2563EB', weight:5, opacity:.9, lineJoin:'round' }).addTo(g) }];
  if(task.zone_polygon) layers.unshift({ key:'zone', label:t('area'), on:false, add:g => L.polygon(task.zone_polygon, { color:css('--brand'), weight:2, fillOpacity:.05, interactive:false }).addTo(g) });
  layers.push({ key:'start', add:g => L.marker([task.start_lat, task.start_lng], { icon:dot('pin-start', 26) }).addTo(g) });
  const sel = days && dayIdx != null ? days[dayIdx] : null;
  openMapView({
    title:task.title + (sel ? ' · ' + t('dayN', { n:dayIdx + 1 }) : ''),
    lines:[[task.district, task.city_name].filter(Boolean).join(', '), sel && dates[dayIdx] ? fmtDay(dates[dayIdx]) : taskDates(task)],
    stats:sel ? [[t('routeLen'), fmtDist(sel.length_m)], [t('mailboxes'), fmtN(sel.mailboxes || 0)]]
      : [[t('routeLen'), fmtDist(pl.length_m)], [t('mailboxes'), fmtN(pl.mailboxes || 0)]],
    legend:days ? days.map((d, k) => ({ color:DAY_COLORS[k % DAY_COLORS.length], label:t('dayN', { n:k + 1 }) + (d.place ? ' · ' + d.place : '') + (dates[k] ? ' · ' + fmtDay(dates[k]) : ''), sub:fmtDist(d.length_m) + ' · ' + fmtN(d.mailboxes || 0) })) : [],
    layers,
    back:() => viewTaskDetail(task),
  });
}

function viewMap(){
  if(W.route && !W.route.endedAt) return viewTracking();
  const acc = tasks().find(x => (multiZone(x) ? x.plans : x.plan ? [x.plan] : []).some(p => p.status === 'accepted'));
  const task = (W.focus && tasks().some(x => x.id === W.focus.id) ? W.focus : null) || (acc && multiZone(acc) ? nextZone(acc) : acc) || tasks().find(x => !x.plan) || null;
  shell('map', `<div id="fullMap" class="fullmap"></div>
    <div class="float-card">${task ? `
      <div class="fc-head"><div><b>${esc(task.title)}</b><span>${esc([fmtDay(task.work_date), planInfo(task)].join(' · '))}</span></div></div>
      <div id="mapLegend"></div>
      <button class="btn primary big" id="go">${ICONS.play}${esc(t('startRoute'))}</button>` : `
      <p class="muted" style="margin:0 0 10px">${esc(t('noActive'))}</p><button class="btn ghost" id="toTasks">${ICONS.flag}${esc(t('openTasks'))}</button>`}
    </div>`, { map:true });
  const m = makeMap($('#fullMap'), task ? [task.start_lat, task.start_lng] : null, 14, { turn:true });
  if(task){ const base = drawTaskBase(m, task); fit(m, base.b, 40); showTaskProgress(m, task, base, $('#mapLegend')); $('#go').onclick = () => beginRoute(task); }
  else { $('#toTasks').onclick = () => workerTab('tasks'); if(navigator.geolocation) navigator.geolocation.getCurrentPosition(p => { try{ m.setView([p.coords.latitude, p.coords.longitude], 15); L.marker([p.coords.latitude, p.coords.longitude], { icon:dot('me-dot', 20) }).addTo(m); }catch{} }, () => {}); }
}

// "Routen der Kollegen" (02.12.2026): a button on the map; on: the colleagues' routes of this order, refreshed every minute
function colleagueToggle(m, task, tracks, under){
  const g = L.layerGroup(); let on = false, timer = null;
  const label = (p, pc) => t('colRouteOf', { n:p.who || t('colleague'), p:pc });
  const paint = async fresh => { const list = await loadColleagues(W.token, task.id, fresh); if(!on) return; drawColleagues(g, list, tracks().filter(x => x && x.length), label);
    if(!list.length){ toast(t('colNone')); set(false); } };
  const btn = document.createElement('button'); btn.type = 'button';
  const set = v => { on = v; btn.classList.toggle('on', v); btn.setAttribute('aria-pressed', v ? 'true' : 'false');
    if(v){ g.addTo(m); paint(false); timer = setInterval(() => { if(!document.body.contains(btn)){ clearInterval(timer); return; } paint(true); }, 60e3); } else { g.remove(); clearInterval(timer); } };
  btn.onclick = () => set(!on);
  if(under){ btn.className = 'btn ghost small col-btn'; btn.innerHTML = `${ICONS.users}<span>${esc(t('colRoutes'))}</span>`; const el = $(under); if(el) el.after(btn); }
  else { btn.className = 'icon-btn map-btn map-btn3'; btn.setAttribute('aria-label', t('colRoutes')); btn.title = t('colRoutes'); btn.innerHTML = ICONS.users; $('#fullMap').parentNode.appendChild(btn); }
  // only when there is a colleague in this order at all
  loadColleagues(W.token, task.id).then(list => { if(!list.length) btn.remove(); });
}

// Colleagues on the map (14.12.2026, Asad): where the other workers of the same order are right now – a dot with the first
// letter in their route colour and the first name; updated every 30 s while this map is open. Only running shifts, only the
// last point (server: team_positions).
function teamDots(m, task){
  const layer = L.layerGroup().addTo(m); let timer = null, busy = false;
  const ago = s => s < 90 ? t('teamNow') : t('teamAgo', { n:Math.round(s / 60) });
  const paint = list => { layer.clearLayers();
    for(const c of list || []){ if(!Number.isFinite(+c.lat)) continue; const col = /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color : '#7C3AED', who = c.who || '?';
      L.marker([+c.lat, +c.lng], { interactive:true, keyboard:false, zIndexOffset:900, icon:L.divIcon({ className:'', iconSize:[30, 30], iconAnchor:[15, 15],
        html:`<div class="team-dot${c.paused || c.age_s > 300 ? ' old' : ''}" style="--tc:${col}">${esc(who.slice(0, 1).toUpperCase())}</div>` }) })
        .bindTooltip(esc(who) + ' · ' + esc(c.paused ? t('teamPause') : ago(+c.age_s || 0)), { direction:'top', offset:[0, -14], permanent:false }).addTo(layer); } };
  const load = async () => { if(!document.body.contains(m.getContainer())){ clearInterval(timer); return; } if(busy || document.hidden) return; busy = true;
    try{ paint(await rpc('team_positions', { p_token:W.token, p_task_id:task.id })); }catch{} finally{ busy = false; } };
  load(); timer = setInterval(load, 30000);
}

function viewTracking(){
  const task = routeTask(); ensureTracker();
  const hasPlan = !!W.tracker, paused = !!W.route.paused, quota = task && !task.no_quota && task.quota_m30;
  shell('map', `<div id="fullMap" class="fullmap"></div>
    <button class="icon-btn map-btn" id="recenter" aria-label="center">${ICONS.locate}</button>
    ${hasPlan ? `<button class="icon-btn map-btn map-btn2" id="lgBtn" aria-label="${esc(t('lgTitle'))}">?</button><div class="lg-pop" id="lgPop" hidden><b>${esc(t('lgTitle'))}</b><div id="lgBody"></div></div>` : ''}
    ${hasPlan ? `<div class="nav" id="nav"><div class="nav-ic" id="navIc"></div><div class="nav-tx"><b id="navMain"></b><span id="navSub"></span><button class="nav-skip" id="navHelp">${esc(t('navProblem'))}</button></div><a class="nav-ext" id="navExt" target="_blank" rel="noopener" aria-label="${esc(t('navExt'))}">${ICONS.map}</a></div>
      <div class="nav-transit" id="navTr" hidden><button type="button" class="nav-tr-x" id="navTrX" aria-label="${esc(t('close'))}" title="${esc(t('close'))}">✕</button><b id="navTrT"></b><div class="rr-btns"><a class="btn primary small" id="navTrG" target="_blank" rel="noopener">${esc(t('busTrain'))}</a><a class="btn ghost small" id="navTrA" target="_blank" rel="noopener">${esc(t('appleMaps'))}</a></div><a class="link small" id="navTrW" target="_blank" rel="noopener">${esc(t('onFoot'))}</a></div>` : ''}
    <div class="float-card ${W.mapFull ? 'mini' : ''}">
      <div class="fc-row">${paused ? `<span class="rec paused">${esc(t('pauseRunning'))}</span><b id="sPause">0:00</b>` : `<span class="rec">${esc(t('recording'))}</span><span class="gps" id="gps" role="status"></span>`}
        <button class="fc-size" id="fcSize" aria-label="${esc(t(W.mapFull ? 'mapSmall' : 'mapBig'))}">${W.mapFull ? ICONS.expand : ICONS.shrink}<span>${esc(t(W.mapFull ? 'mapSmall' : 'mapBig'))}</span></button></div>
      ${task ? `<div class="fc-title">${esc(task.title)}${W.route.dayIdx != null && task.plan && (task.plan.days || []).length > 1 ? ' · ' + esc(t('dayN', { n:W.route.dayIdx + 1 })) : ''}</div>` : ''}
      <div class="stats"><div><span>${esc(t('netTime'))} · ${esc(t('today'))}</span><b id="sT">0:00</b></div><div><span>${esc(t('dist'))} · ${esc(t('today'))}</span><b id="sD">0 m</b></div>${W.counter ? `<div><span>${esc(t('flyersEst'))}</span><b id="sF">0</b></div>` : hasPlan ? `<div><span>${esc(t('progress'))}</span><b id="sP">0%</b></div>` : ''}</div>
      ${hasPlan ? `<div class="bar"><i id="sBar"></i></div>${W.counter ? `<p class="small muted" style="margin:6px 0 0" id="sFl"></p>` : ''}` : ''}
      ${quota && !paused ? `<div class="quota" id="quota"><i></i><span id="quotaTxt"></span></div>` : ''}
      ${hasPlan && !paused ? `<p class="small muted" style="margin:6px 0 10px">${esc(t('followLine'))}</p>` : paused && W.route.autoPaused ? `<p class="small muted" style="margin:6px 0 10px">${esc(t('autoPauseHint'))}</p>` : '<div style="height:8px"></div>'}
      ${!paused ? `<button class="btn primary" id="nextDay" hidden></button>` : ''}
      ${paused ? whyHtml(W.route) : ''}
      ${paused ? `<button class="btn primary" id="resume">${esc(t('resumeBtn'))}</button>` : `<button class="btn ghost" id="pause">${esc(t('pause'))}</button>`}
      <button class="btn danger" id="stop">${esc(t('stop'))}</button>
      ${W.sim ? `<button class="btn ghost" id="demo">${esc(t('demoStop'))}</button>` : ''}
      <div class="sync" id="sync"></div>
      <button class="link help-link" id="trHelp">${esc(t('needHelp'))}</button>
    </div>`, { map:true });
  if(!paused) keepAwake(true);
  document.querySelectorAll('[data-why]').forEach(b => b.onclick = async () => {
    const r = W.route; if(!r || !r.paused || r.pauseWhy === b.dataset.why) return;
    r.pauseWhy = b.dataset.why; (r.ops = r.ops || []).push({ k:'why', t:r.pausedAt, why:r.pauseWhy });
    document.querySelectorAll('[data-why]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    await saveRoute(); flush();
  });
  const last = W.track[W.track.length - 1];
  const m = makeMap($('#fullMap'), last ? [last[0], last[1]] : task ? [task.start_lat, task.start_lng] : null, 16, { turn:true });
  // navigation along the planned line: which working day we are on, and the next turn
  if(task && task.id && !task._zone) colleagueToggle(m, task, () => [W.prev || [], W.track], null);
  if(task && task.id && !task._zone) teamDots(m, task);
  const plan = task && task.plan, nav = hasPlan && plan && plan.path && plan.path.length > 1 ? makeNav(plan) : null;
  if(nav){ nav.setDoneCheck(i => W.tracker.isDone(i)); nav.setPosFromSample(W.tracker.nextIndex()); if(W.route.dayIdx == null){ W.route.dayIdx = nav.dayAt(); saveRoute(); }
    // this session's day is finished (≥ 95 %, e.g. the admin closed the rest): go on with the next unfinished day
    if(nav.days.length > 1){ const pc = dayProgress(plan, W.tracker); if(pc[W.route.dayIdx] >= 95){ const k = pc.findIndex(p => p < 95); if(k >= 0 && k !== W.route.dayIdx){ W.route.dayIdx = k; saveRoute(); } } } nav.setDay(W.route.dayIdx); if(last) nav.locate(last[0], last[1], true); }
  const dayIdx = nav ? W.route.dayIdx : null;
  // guidance: the plan of the day, or – after the walker took their own way – the rest of the day in a new order
  let guide = nav, gDay = dayIdx, rerouted = false, lastRR = 0, rerouteToast = false, back = 0, rrGen = 0;
  // The street is not walked to its end: the walker came up to an open piece that lies straight ahead on the same street,
  // turned around and walks away from it. Then the guidance first leads to the end of that street (no new point to go to
  // before that) – until the piece is walked, handed in as not needed, or the walker is more than 150 m away.
  let miss = null, missOn = null;
  const checkMiss = (lat, lng) => {
    if(!W.tracker || !nav){ missOn = null; return; }
    const c = openStraight(W.tracker.samples, i => W.tracker.isDone(i), i => nav.dayAt(nav.posOf[i]) === (dayIdx || 0), lat, lng);
    if(!c || c.d > 150){ miss = null; missOn = null; return; }
    if(!miss || miss.key !== c.key){ miss = { key:c.key, minD:c.d }; missOn = null; }
    miss.minD = Math.min(miss.minD, c.d);
    if(missOn){ missOn = c; return; }
    const h = heading(); if(h == null || miss.minD > 25 || c.d < miss.minD + 12) return;
    if(Math.sin(h * Math.PI / 180) * c.dir[0] + Math.cos(h * Math.PI / 180) * c.dir[1] < -0.5){ missOn = c; try{ navigator.vibrate && navigator.vibrate([200, 100, 200]); }catch{} }
  };
  const reroute = (lat, lng) => {
    if(!nav || Date.now() - lastRR < 6000) return false;
    lastRR = Date.now();
    let np = null; try{ np = rerouteDay(plan, dayIdx, i => W.tracker.isDone(i), [lat, lng], heading()); }catch{}
    if(!np || np.length < 2) return false;
    guide = makeNav({ path:np, steps:stepsFromPath(np), days:[{ i0:0, i1:np.length - 1 }] }); gDay = 0; rerouted = true;
    guide.locate(lat, lng); rrGen++; if(!rerouteToast){ rerouteToast = true; toast(t('rerouted')); }
    return true;
  };
  // is the walker on an open street of this day (they do it in their own order)?
  const onOpenStreet = (lat, lng) => {
    if(!W.tracker) return false;
    for(let i = 0; i < W.tracker.samples.length; i++){
      if(W.tracker.isDone(i) || nav.dayAt(nav.posOf[i]) !== (dayIdx || 0)) continue;
      const q = W.tracker.samples[i]; if(Math.abs(q[0] - lat) < 0.0005 && hav(lat, lng, q[0], q[1]) <= 35) return true;
    }
    return false;
  };
  let base = null; if(task){ base = drawTaskBase(m, task, dayIdx, !!nav); if(!last) fit(m, base.b, 40); }
  const doneLayer = L.layerGroup().addTo(m);
  // the next ~400 m of the route bright and thick, the rest of the day faded: the walker sees where to go now
  const aheadLayer = L.layerGroup().addTo(m), aheadCol = (plan && plan.color) || '#2563EB';
  const drawAhead = () => {
    if(!guide) return; aheadLayer.clearLayers();
    if(missOn) return;   // first the street the walker is on to its end – no new point to go to before that
    const pts = guide.ahead(gDay, AHEAD_M); if(pts.length < 2) return;
    L.polyline(pts, { color:'#fff', weight:11, opacity:.9, lineJoin:'round', lineCap:'round', interactive:false }).addTo(aheadLayer);
    L.polyline(pts, { color:aheadCol, weight:7, opacity:1, lineJoin:'round', lineCap:'round', interactive:false }).addTo(aheadLayer);
    arrowsAlong(aheadLayer, pts, 55, '#fff');
    L.marker(pts[pts.length - 1], { icon:dot('ahead-dot', 12), interactive:false }).addTo(aheadLayer);
  };
  const trackLine = L.polyline(W.track.map(p => [p[0], p[1]]), { color:css('--route'), weight:2, opacity:.45, interactive:false }).addTo(m);
  // the walker no longer drops a piece of the route alone ("not needed"): a problem is reported to the admin, who decides
  if($('#navHelp')) $('#navHelp').onclick = e => { e.preventDefault(); viewHelp(plan ? plan.id : null, () => workerTab('map')); };
  if($('#trHelp')) $('#trHelp').onclick = () => viewHelp(plan ? plan.id : null, () => workerTab('map'));
  if($('#lgBtn')){
    const pop = $('#lgPop'), show = on => { pop.hidden = !on; if(on){ const nv = $('#nav'), bt = $('#lgBtn').getBoundingClientRect().bottom; pop.style.top = Math.round(Math.max(bt, nv ? nv.getBoundingClientRect().bottom : 0) + 8) + 'px'; } };
    $('#lgBtn').onclick = () => show(pop.hidden); pop.onclick = () => show(false);
    store.get('lgSeen').then(v => { if(!v && $('#lgPop')){ show(true); store.set('lgSeen', 1); setTimeout(() => { if($('#lgPop')) show(false); }, 12000); } }).catch(() => {});
  }
  let meMarker = null; view.follow = true;
  m.on('dragstart', () => { view.follow = false; });
  $('#recenter').onclick = () => { view.follow = true; const l = W.track[W.track.length - 1]; if(l) followTo([l[0], l[1]], 17, true); };
  const cpLayer = L.layerGroup().addTo(m), cpHl = L.layerGroup().addTo(m), cpState = {};
  let piecesAt = 0, piecesPct = -1, pieces = null;
  const drawDone = () => {
    if(!W.tracker) return;
    // the route in its colours (done · today · left out); only painted again when something was walked, at most every 2.5 s
    const sig = W.tracker.doneCount ? W.tracker.doneCount() : W.tracker.pct();
    if(base && plan && plan.path && sig !== piecesPct && Date.now() - piecesAt > 2500){ piecesPct = sig; piecesAt = Date.now(); pieces = base.redraw(W.tracker, dayIdx || 0); const lb = $('#lgBody'); if(lb && pieces) lb.innerHTML = legendHtml(pieces, nav && nav.days.length > 1); }
    // checkpoints of today's day in their order: done ones small, the next one big; a tap shows the route of the checkpoint
    if(plan && plan.path) drawCps(cpLayer, plan, W.tracker, dayIdx || 0, (c, n) => { view.follow = false; showCp(m, cpHl, c, n, false); }, cpState);
    const p = W.tracker.pct(), sp = $('#sP'); if(sp) sp.textContent = p + '%'; const bar = $('#sBar'); if(bar) bar.style.width = p + '%';
    checkDayEnd();
  };
  // the day is nearly done (≥ 90 %): "finish day N · start day N+1" – the open rest of the day is handed in as not needed
  // (the admin sees it grey), and this session goes on with the next day right away
  const dayShare = () => {
    const cnt = nav.days.map(() => [0, 0]);
    for(let i = 0; i < W.tracker.samples.length; i++){ const k = nav.dayAt(nav.posOf[i]); cnt[k][1]++; if(W.tracker.isDone(i)) cnt[k][0]++; }
    return cnt.map(([d, n]) => n ? Math.round(100 * d / n) : 100);
  };
  let nextK = -1;
  const checkDayEnd = () => {
    const b = $('#nextDay'); if(!b || !nav || !W.tracker || nav.days.length < 2) return;
    const pc = dayShare(), cur = dayIdx || 0; nextK = pc[cur] >= 90 ? pc.findIndex((p, k) => k !== cur && p < 95) : -1;
    b.hidden = nextK < 0; if(nextK >= 0) b.textContent = t('dayEndBtn', { n:cur + 1, m:nextK + 1 });
  };
  if($('#nextDay')) $('#nextDay').onclick = async () => {
    if(nextK < 0) return; const cur = dayIdx || 0, k = nextK, S = W.tracker.samples;
    const pc = dayShare();
    const why = await reasonBox(t('dayEndQ', { n:cur + 1 }), t('dayEndText', { n:cur + 1, p:100 - pc[cur], m:k + 1 }), t('dayEndYes', { m:k + 1 }), WHY_CHOICES()); if(why == null) return;
    // open pieces of the finished day, each a run of neighbouring samples
    const runs = []; let run = null;
    for(let i = 0; i < S.length; i++){
      const open = !W.tracker.isDone(i) && nav.dayAt(nav.posOf[i]) === cur;
      if(open && run && hav(S[i - 1][0], S[i - 1][1], S[i][0], S[i][1]) <= 20 && run.length < 400) run.push(S[i]);
      else if(open){ run = [S[i]]; runs.push(run); }
      else run = null;
    }
    for(const r of runs.filter(r => r.length > 1).slice(0, 60)){
      const pts = r.map(q => [+q[0].toFixed(6), +q[1].toFixed(6)]);
      try{ await rpc('skip_part', { p_token:W.token, p_plan_id:plan.id, p_pts:pts, p_why:why }); (plan.skipped = plan.skipped || []).push({ pts, why }); }catch{}
    }
    W.route.dayIdx = k; await saveRoute(); W.tracker = null; toast(t('dayEndDone', { m:k + 1 })); viewTracking();
  };
  const stats = () => {
    if(!W.route) return;
    // the whole day: earlier sessions of today (server) + the running one
    const td = (W.me && W.me.today) || {}, sT = $('#sT'); if(sT) sT.textContent = fmtTime(workMs() + (td.s || 0) * 1000); const sD = $('#sD'); if(sD) sD.textContent = fmtDist(W.route.distance + (td.m || 0));
    if(W.counter){ const f = $('#sF'); if(f) f.textContent = fmtN(W.counter.count()); const fl = $('#sFl'); if(fl) fl.textContent = t('flyersOf', { a:fmtN(W.counter.count()), b:fmtN(W.counter.total) }); }
    const sp = $('#sPause'); if(sp && W.route.paused) sp.textContent = fmtTime(Date.now() - W.route.pausedAt);
    const q = $('#quota'); if(q && quota){
      const wm = workMs() / 60000, got = pace30(), need = quota * Math.min(30, wm) / 30;
      q.className = 'quota ' + (wm < 5 ? '' : got >= need * .95 ? '' : got >= need * .7 ? 'warn' : 'bad');
      $('#quotaTxt').textContent = t('quotaLine', { a:fmtN(got), b:fmtN(quota) });
      // under 60 % of the quota (after 15 minutes of work): a warning that stays until it is read, at most every 20 minutes (02.12.2026)
      const lastFix = W.track.length ? W.track[W.track.length - 1][2] : 0;   // no GPS for 3 minutes: no warning (it would be the phone, not the walker)
      if(wm >= 15 && got < need * .6 && !W.route.paused && !W.sim && Date.now() - lastFix < 3 * 60e3 && Date.now() - (W.route.slowWarned || 0) > 20 * 60e3){
        W.route.slowWarned = Date.now(); saveRoute();
        const mo = warnBox(t('slowT'), t('slowQ', { p:Math.round(100 * got / Math.max(1, need)) }), t('slowOk'));
        const b = document.createElement('button'); b.className = 'btn ghost'; b.textContent = t('slowWhy');
        b.onclick = () => { mo.remove(); viewHelp(plan ? plan.id : null, () => workerTab('map')); }; mo.querySelector('[data-ok]').after(b);
      }
    }
  };
  let lastDraw = 0, lastOff = 0, approachTo = null;
  const approachLayer = L.layerGroup().addTo(m);
  const drawApproach = () => {
    approachLayer.clearLayers(); const me = W.track[W.track.length - 1];
    if(!approachTo || !me) return;
    L.polyline([[me[0], me[1]], approachTo], { color:'#7C3AED', weight:4, opacity:.9, dashArray:'2 9', lineCap:'round', interactive:false }).addTo(approachLayer);
    L.circleMarker(approachTo, { radius:9, color:'#fff', weight:3, fillColor:'#7C3AED', fillOpacity:1, interactive:false }).addTo(approachLayer);
  };
  const ARROW = { start:0, S:0, SL:-45, SR:45, L:-90, R:90, U:180 };
  // day not finished yet? (< 90 % walked): the nearest open piece of this day and what share is open
  const leftOfDay = () => {
    if(!W.tracker || !nav) return null;
    const me = W.track[W.track.length - 1]; if(!me) return null;
    let open = 0, all = 0, best = null;
    for(let i = 0; i < W.tracker.samples.length; i++){
      if(nav.dayAt(nav.posOf[i]) !== (dayIdx || 0)) continue; all++;
      if(W.tracker.isDone(i)) continue; open++;
      const q = W.tracker.samples[i], d = hav(me[0], me[1], q[0], q[1]); if(!best || d < best.d) best = { d, at:q };
    }
    return all && open / all > 0.1 && best ? { ...best, pct:Math.round(100 * open / all) } : null;
  };
  const updateNav = () => {
    if(!guide || !$('#nav')) return;
    const n = guide.next(gDay), s = n.step[1], multi = nav.days.length > 1;
    let main, sub = '', icon, left = null; approachTo = null;
    if(missOn){
      const me = W.track[W.track.length - 1]; approachTo = [missOn.far[0], missOn.far[1]];
      main = t('navFinish', { d:fmtDist(me ? hav(me[0], me[1], approachTo[0], approachTo[1]) : missOn.len) }); sub = t('navFinishSub'); icon = ICONS.pin;
    }
    else if(lastOff > 60){
      // away from the route (e.g. the route begins a few streets from the start point): lead the walker to the place where
      // the route goes on, with a dashed line on the map and the walking directions behind the map button
      const j = Math.min(guide.path.length - 1, Math.max(0, Math.round(guide.pos))), tgt = guide.path[j], me = W.track[W.track.length - 1];
      const day = guide.days[gDay || 0], atStart = !rerouted && (!day || guide.pos - day.i0 < 1.5);
      approachTo = tgt;
      main = t(atStart ? 'navToStart' : 'navBack', { d:fmtDist(me ? hav(me[0], me[1], tgt[0], tgt[1]) : lastOff) }); sub = t('navToSub');
      icon = ICONS.pin;
    }
    else if(n.lastOfDay && (left = leftOfDay())){
      // the end of the day's line is reached, but streets of this day are still open: lead to the nearest one
      approachTo = left.at; main = t('navLeft', { n:left.pct, d:fmtDist(left.d) }); sub = t('navToSub'); icon = ICONS.pin;
    }
    else if(n.lastOfDay){ main = t('navIn', { d:fmtDist(n.dist) }) + ' · ' + (multi && dayIdx < nav.days.length - 1 ? t('dayDone', { n:dayIdx + 1 }) : t('navEnd')); icon = ICONS.flag; if(n.dist < 25) main = multi && dayIdx < nav.days.length - 1 ? t('dayDone', { n:dayIdx + 1 }) : t('navEnd'); }
    else {
      const nm = n.step[2]; main = t('navIn', { d:fmtDist(n.dist) }) + ' · ' + t('nav' + s); sub = nm ? t('navOnto', { name:nm }) : '';
      icon = `<svg viewBox="0 0 24 24" style="transform:rotate(${ARROW[s] || 0}deg)"><path d="M12 3v16M6 9l6-6 6 6"/></svg>`;
      if(n.then) sub += (sub ? ' · ' : '') + t('navThen', { s:t('nav' + n.then.step[1]) + ' (' + fmtDist(Math.max(0, n.then.dist - n.dist)) + ')' });
    }
    $('#navIc').innerHTML = icon; $('#navMain').textContent = main; $('#navSub').textContent = sub;
    const at = approachTo || n.at || guide.path[guide.path.length - 1]; $('#navExt').href = 'https://www.google.com/maps/dir/?api=1&destination=' + at[0] + ',' + at[1] + '&travelmode=walking';
    const me2 = W.track[W.track.length - 1], far = approachTo && me2 ? hav(me2[0], me2[1], approachTo[0], approachTo[1]) : 0, tr = $('#navTr');
    const bike = !!(W.route && W.route.task && W.route.task.bike), lim = bike ? BIKE_M : TRANSIT_M;
    // 14.12.2026: the hint can be closed (✕) – it stays away for 30 minutes on this route
    if(tr){ tr.hidden = far < lim || (W.trOff && W.trOff.id === (W.route && W.route.id) && Date.now() < W.trOff.until); if(!tr.hidden){ $('#navTrT').textContent = t(bike ? 'farBike' : 'farAway', { d:fmtDist(far) }); $('#navTrG').href = bike ? rideLink(W.route.task)(at[0], at[1]) : gTransit(at[0], at[1]); $('#navTrG').textContent = t(bike ? rideTxt(W.route.task) : 'busTrain'); $('#navTrA').href = bike ? gTransit(at[0], at[1]) : aTransit(at[0], at[1]); $('#navTrA').textContent = t(bike ? 'busTrain' : 'appleMaps'); $('#navTrW').href = 'https://www.google.com/maps/dir/?api=1&destination=' + at[0] + ',' + at[1] + '&travelmode=walking'; } }
  };
  // the walker's dot stays in the free part of the map (between the turn banner and the card), not hidden behind the card
  const followTo = (ll, zoom, animate) => {
    const box = m.getContainer().getBoundingClientRect(), nv = $('#nav'), fc = document.querySelector('.float-card');
    const top = nv ? nv.getBoundingClientRect().bottom - box.top : 0, bottom = fc ? fc.getBoundingClientRect().top - box.top : box.height;
    const z = zoom || m.getZoom(), shift = bottom > top + 80 ? box.height / 2 - (top + bottom) / 2 : 0;
    // map turned (12.12.2026): "down on the screen" is turned too – the shift goes along the screen, not along north
    const br = (m.getBearing ? m.getBearing() : 0) * Math.PI / 180;
    const c = m.unproject(m.project(ll, z).add([shift * Math.sin(br), shift * Math.cos(br)]), z);
    if(zoom) m.setView(c, z, { animate:!!animate }); else m.panTo(c, { animate:animate !== false });
  };
  // the walker: an arrow pointing where they are going (from the last ~10 m of the track), a dot while standing
  let lastHead = null;
  const heading = () => {
    const n = W.track.length; if(n < 2) return null; const b = W.track[n - 1];
    for(let i = n - 2; i >= 0 && i >= n - 30; i--){ const a = W.track[i]; if(b[2] - a[2] > 60000) break; const d = hav(a[0], a[1], b[0], b[1]); if(d >= 10) return Math.atan2((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI; }
    return null;
  };
  const meIcon = h => h == null ? dot('me-dot', 20) : L.divIcon({ className:'', iconSize:[34, 34], iconAnchor:[17, 17],
    html:`<div class="me-arrow" style="transform:rotate(${Math.round(h)}deg)"><svg viewBox="0 0 24 24" width="34" height="34"><path d="M12 2.5 19.5 20 12 16 4.5 20z"/></svg></div>` });
  view.me = (lat, lng) => {
    const h = heading(), key = h == null ? 'dot' : Math.round(h / 5);
    if(!meMarker) meMarker = L.marker([lat, lng], { icon:meIcon(h), zIndexOffset:1000, rotateWithView:true }).addTo(m); else meMarker.setLatLng([lat, lng]);
    if(key !== lastHead){ lastHead = key; meMarker.setIcon(meIcon(h)); }
  };
  view.update = (lat, lng) => {
    trackLine.addLatLng([lat, lng]); view.me(lat, lng);
    if(nav){
      checkMiss(lat, lng);
      // metres along the line, inside a segment too (08.12.2026): with whole points only, stepping over a corner where a 130 m
      // segment ends counted as 130 m back or ahead – the app re-routed for "walking back" / "jump ahead" while the walker followed the line
      const mAt = q => guide.mAt(q), before = mAt(guide.pos);
      lastOff = guide.locate(lat, lng).off;
      // own way: off the guided line but on an open street of the day, a jump far ahead along the line (the walker does a later
      // part first), or the end of the line reached while streets of the day are still open
      const n = guide.next(gDay), moved = mAt(guide.pos) - before, jumped = moved > 250;
      back = lastOff <= 30 ? Math.max(0, back - moved) : back;   // walking the line against its direction adds up
      if(missOn){ /* first the end of this street */ }
      else if((lastOff > 30 && onOpenStreet(lat, lng)) || jumped || back > 60 || (n.lastOfDay && leftOfDay())){ if(reroute(lat, lng)){ back = 0; lastOff = guide.locate(lat, lng).off; } }
      updateNav(); drawAhead(); drawApproach(); sendTarget();
    }
    if(view.follow) followTo([lat, lng], m.getZoom() < 16 ? 17 : null);   // first fix after the start: close up
    if(Date.now() - lastDraw > 800){ lastDraw = Date.now(); drawDone(); stats(); }
    updateSync();
  };
  // the admin sees where the guidance leads: the point ahead on the walker's map (or the way back to the route).
  // It is sent when reached, when the guidance changed (new order, skipped piece) or went somewhere else – not with every fix.
  let tgt = null, tgtGen = -1;
  const sendTarget = () => {
    if(!guide || !W.route || W.route.paused || !W.token) return;
    const me = W.track[W.track.length - 1]; if(!me) return;
    const pts = guide.ahead(gDay, AHEAD_M), cand = approachTo || (pts.length > 1 ? pts[pts.length - 1] : null); if(!cand) return;
    if(tgt && tgtGen === rrGen && hav(me[0], me[1], tgt[0], tgt[1]) > 40 && hav(cand[0], cand[1], tgt[0], tgt[1]) < 700) return;
    if(tgt && hav(cand[0], cand[1], tgt[0], tgt[1]) < 25) return;
    tgt = [+cand[0].toFixed(6), +cand[1].toFixed(6)]; tgtGen = rrGen;
    rpc('set_nav_target', { p_token:W.token, p_lat:tgt[0], p_lng:tgt[1] }).catch(() => { tgt = null; });
  };
  view.refreshDemo = () => { const b = $('#demo'); if(b) b.textContent = W.sim ? t('demoStop') : t('demoWalk'); };
  if(last){ view.me(last[0], last[1]); followTo([last[0], last[1]], 17); }
  if(nav && last) lastOff = guide.locate(last[0], last[1]).off;
  updateNav(); drawAhead(); drawApproach(); drawDone(); sendTarget(); stats(); renderGps(); every(1000, () => { stats(); renderGps(); updateSync(); }); updateSync();
  // big map: the card shrinks to one line (time, distance, flyers); a tap brings everything back
  $('#fcSize').onclick = () => {
    W.mapFull = !W.mapFull; const fc = document.querySelector('.float-card'), b = $('#fcSize');
    fc.classList.toggle('mini', W.mapFull);
    b.innerHTML = (W.mapFull ? ICONS.expand : ICONS.shrink) + `<span>${esc(t(W.mapFull ? 'mapSmall' : 'mapBig'))}</span>`; b.setAttribute('aria-label', t(W.mapFull ? 'mapSmall' : 'mapBig'));
    const l = W.track[W.track.length - 1]; view.follow = true; if(l) followTo([l[0], l[1]], null, true);
  };
  $('#stop').onclick = finishRoute;
  if($('#pause')) $('#pause').onclick = pauseRoute;
  if($('#resume')) $('#resume').onclick = resumeRoute;
  if(!NATIVE && $('#demo')) $('#demo').onclick = startDemoWalk;
}

const isHandover = me => /^\+490000/.test((me && me.phone) || '');   // account created by an admin and handed over with a login link
function viewProfile(){
  const me = W.me || {};
  const hand = isHandover(me), nameVal = hand && /^Neuer Verteiler/.test(me.name || '') ? '' : me.name;
  // a picked city is saved right away (20.12.2026: people picked a city, did not press "Speichern" and the red note stayed)
  const cp = cityPicker(me.cities || [], async list => {
    const wb = $('#pCityWarn'); if(wb) wb.classList.toggle('hidden', !!list.length); if($('#pErr')) $('#pErr').textContent = '';
    if(!list.length || hand || !W.token) return;
    const nm = ($('#pName') && $('#pName').value.trim()) || (W.me && W.me.name) || '';
    if(nm.length < 2) return;
    try{ await rpc('update_worker_profile', { p_token:W.token, p_name:nm, p_cities:list }); if(W.me){ W.me.cities = list.slice(); await store.set('me', W.me); } toast(t('saved')); }catch(e){ if($('#pErr')) $('#pErr').textContent = errText(e); }
  });
  shell('people', `${topbar(t('tabProfile'))}
    <div class="pad">
      <div class="person-row big">${avatar(me.name)}<div><b>${esc(me.name || '')}</b><span>${esc(/^\+490000/.test(me.phone || '') ? t('noPhoneYet') : (me.phone || ''))}</span>${me.company && me.company.name && !/^\[/.test(me.company.name) ? `<span>${esc(t('myFirm'))}: ${esc(me.company.name)}</span>` : ''}</div></div>
      ${hand ? `<div class="hint">${esc(t('handoverHint'))}</div>` : ''}
      ${!hand && !(me.cities || []).length ? `<div class="warnbox" id="pCityWarn">${esc(t('cityNeeded'))}</div>` : ''}
      <button class="card acc acc-info task-card" id="pWork" style="margin-top:14px"><div class="tc-main"><b>${esc(t('myWork'))}</b><div class="tc-meta"><i>${ICONS.calendar}${esc(t('myWorkSub'))}</i></div></div>${ICONS.chevron}</button>
      <button class="btn ghost" id="pHelp" style="margin-top:10px">${ICONS.chat}${esc(t('needHelp'))}</button>
      <div class="card" style="display:block;margin-top:16px">
        <label class="f" for="pName" style="margin-top:0">${esc(t('name'))}</label><input class="in" id="pName" value="${esc(nameVal)}" autocomplete="name">
        <button class="btn ghost small hidden" id="pWa" style="margin:0 0 10px">${ICONS.chat}${esc(t('waConfirm'))}</button>
        ${hand ? `<label class="f" for="pPhone">${esc(t('handoverPhone'))}</label><input class="in" id="pPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+49 170 1234567">` : ''}
        <label class="f">${esc(t('cities'))}</label>${cp.html}
        <button class="btn primary" id="pSave" style="margin-top:16px">${esc(t('save'))}</button><div class="err" id="pErr" role="alert"></div>
      </div>
      <h2 class="sec">${esc(t('settings'))}</h2>
      <div class="card" style="display:block">${themeSwitch(W.theme)}${langSwitch(I.lang, true)}
        <label class="check"><input type="checkbox" id="pOffers" ${me.offers_ok ? 'checked' : ''}><span>${esc(t('offersOptIn'))}<br><small class="muted">${esc(t('offersOptInSub'))}</small></span></label></div>
      ${W.canAdmin ? `<button class="btn ghost" id="pAdmin">${ICONS.users}${esc(t('switchToAdmin'))}</button>` : ''}
      <h2 class="sec">${esc(t('account'))}</h2>
      <button class="btn ghost" id="pOut">${esc(t('logout'))}</button>
      <button class="btn ghost danger-text" id="pDel">${esc(t('delAcc'))}</button>
      ${legalLinks()}
    </div>`);
  cp.bind(); bindLegal(viewProfile);
  $('#pHelp').onclick = () => viewHelp(null, () => workerTab('people'));
  $('#pWork').onclick = () => viewMyWork(W, () => workerTab('people'));
  $('#pOffers').onchange = async e => { const on = e.target.checked; try{ await rpc('set_offers', { p_token:W.token, p_on:on }); if(W.me) W.me.offers_ok = on; await store.set('me', W.me); toast(t('saved')); }catch(err){ e.target.checked = !on; toast(errText(err)); } };
  store.get('theme').then(v => { W.theme = v; document.querySelectorAll('[data-theme-set]').forEach(b => { const on = b.dataset.themeSet === (v || 'system'); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); });
  sb.rpc('wa_enabled').then(({ data }) => { const b = $('#pWa'); if(data && b){ b.classList.remove('hidden'); b.onclick = async () => { const r = await waVerify(W.token, () => workerTab('people')); if(r && r.state === 'phone'){ await loadMe(); toast(t('waPhoneOk', { p:r.phone })); workerTab('people'); } }; } }).catch(() => {});
  $('#pSave').onclick = async () => {
    if($('#pName').value.trim().length < 2){ $('#pErr').textContent = t('e_name_required'); return; }
    let ph = null; if($('#pPhone')){ ph = deMobile($('#pPhone').value); if(!ph){ $('#pErr').textContent = t('badPhone'); return; } }
    if(!(await cp.resolve()).length){ $('#pErr').textContent = t('e_city_required'); return; }
    $('#pSave').disabled = true; $('#pSave').classList.add('loading'); $('#pErr').textContent = '';
    try{ if(ph && ph !== (W.me && W.me.phone)) await rpc('set_worker_phone', { p_token:W.token, p_phone:ph }); await rpc('update_worker_profile', { p_token:W.token, p_name:$('#pName').value, p_cities:cp.get() });
      if(W.me){ W.me.cities = cp.get().slice(); W.me.name = $('#pName').value.trim() || W.me.name; await store.set('me', W.me); }   // saved: the warning goes even if the reload below is slow
      await loadMe(); toast(t('saved')); viewProfile(); return; }
    catch(e){ $('#pErr').textContent = errText(e); }
    $('#pSave').disabled = false; $('#pSave').classList.remove('loading');
  };
  if($('#pAdmin')) $('#pAdmin').onclick = () => W.hooks.switchRole && W.hooks.switchRole('admin');
  $('#pOut').onclick = async () => { if(await confirmBox(t('logout'), t('logoutQ'), t('logout'))) forceLogout(); };
  $('#pDel').onclick = async () => { if(!await confirmBox(t('delAcc'), t('delAccQ'), t('delAccYes'), true)) return; try{ await rpc('delete_my_account', { p_token:W.token }); await forceLogout(); }catch(e){ $('#pErr').textContent = errText(e); } };
}

/* ================= login result (phone verified in auth.js) ================= */
export async function acceptToken(token){ W.token = token; await store.set('token', token); await store.set('role', 'worker'); await loadMe(); W.canAdmin = !!(await store.get('canAdmin')); W.hooks.loggedIn && W.hooks.loggedIn(); }

/* ================= boot ================= */
// points the phone recorded but the server may not have (05.12.2026: a pause from another tab made the server drop 2 hours):
// once per running route the whole recorded track is offered again – the server keeps only times it does not have yet
const BF_V = 1;
async function backfillTrack(){
  const r = W.route; if(!r || !r.id || r.endedAt || r.backfilled === BF_V || !W.token) return;
  const pts = (W.track || []).filter(p => p && p[2] >= r.startedAt).map(p => ({ t:new Date(p[2]).toISOString(), lat:+(+p[0]).toFixed(6), lng:+(+p[1]).toFixed(6), acc:null }));
  try{ for(let i = 0; i < pts.length; i += 800) await rpc('backfill_points', { p_token:W.token, p_route_id:r.id, p_points:pts.slice(i, i + 800) });
    if(W.route === r){ r.backfilled = BF_V; await saveRoute(); } }catch{}
}
export async function bootWorker(){
  W.token = await store.get('token'); W.me = await store.get('me'); setLegalFirm(W.me && W.me.company); W.canAdmin = !!(await store.get('canAdmin'));
  W.route = await store.get('route'); W.queue = await store.get('queue') || []; W.track = await store.get('track') || [];
  if(!W.token) return false;
  UI.role = 'worker'; UI.onTab = workerTab;
  if(W.route && !W.route.endedAt){
    const pid = W.route.planId; if(pid && !W.prev){ try{ W.prev = await rpc('plan_progress', { p_token:W.token, p_plan_id:pid }); }catch{} }
    workerTab('map'); if(!W.route.paused || W.route.autoPaused) startWatching(); flush(); loadMe(); setTimeout(backfillTrack, 8000); return true;
  }
  const [lk, lid] = getLoc().split('/');   // after a reload: the screen the worker was on
  workerTab(lk === 'map' || lk === 'people' ? lk : 'tasks'); flush(); await loadMe();
  if(isHandover(W.me) || !((W.me && W.me.cities) || []).length) workerTab('people');   // first fill in name, number and cities (at least one city: the free orders near it come first)
  else if(lk === 'open' && lid){ const g = openGroup(lid); if(g) viewOpenGroup(g); else workerTab('tasks'); }
  else if(lk === 'task' && lid){ const tk = tasks().find(x => x.id === lid); if(tk) viewTaskDetail(tk); else workerTab('tasks'); }
  else if(UI.tab === 'tasks' && !document.querySelector('.topbar #tbBack')) workerTab('tasks');
  return true;
}
// poll for new assignments while the app is open (real push notifications need the Apple/Google push setup)
const unreadN = () => ((W.me && W.me.inbox) || []).filter(n => !n.read).length;
setInterval(async () => {
  if(UI.role !== 'worker' || !W.token || (W.route && !W.route.endedAt) || document.hidden) return;
  const before = unreadN(); await loadMe();
  if(unreadN() > before){ toast(t('newNotif')); if(UI.tab === 'tasks' && !document.querySelector('#tbBack')) workerTab('tasks'); }
}, 60000);
App.addListener('appStateChange', ({ isActive }) => { if(isActive && UI.role === 'worker'){ flush(); if(UI.tab === 'tasks' && !document.querySelector('#tbBack')) loadMe().then(() => workerTab('tasks')); } });
