// The track upload of the worker app (27.12.2026): native request on Android with the normal one as a fallback, and a late track
// is shown to the server completely before the phone gives it up. Run: node test/track-upload.mjs
import { readFileSync } from 'node:fs'; import assert from 'node:assert';

const src = f => readFileSync(new URL('../worker/src/' + f, import.meta.url), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j).replace(/^export /gm, ''); };
assert(JSON.parse(readFileSync(new URL('../worker/capacitor.config.json', import.meta.url))).android.useLegacyBridge === true);

const rpcSrc = cut(src('core.js'), 'const TRACK_RPC', 'export const errText');
const mk = (platform, post, fetchFn) => new Function('Capacitor', 'CapacitorHttp', 'fetch', 'SB_URL', 'SB_KEY', 'ApiError', rpcSrc + '; return rpc;')({ getPlatform:() => platform }, { post }, fetchFn, 'https://x', 'k', Error);
const web = log => async () => { log.push('fetch'); return { ok:true, text:async () => '{"state":"ok"}' }; };
{ const log = []; const rpc = mk('android', async o => { log.push('native'); assert.deepEqual(o.data, { a:1 }); return { status:200, data:{ state:'ok' } }; }, web(log));
  assert.equal((await rpc('push_points2', { a:1 })).state, 'ok'); assert.deepEqual(log, ['native']);
  await rpc('worker_me2', {}); assert.deepEqual(log, ['native', 'fetch']); }
{ const rpc = mk('android', async () => ({ status:204, data:'' }), null); assert.equal(await rpc('resume_route', {}), null); }
{ const rpc = mk('android', async () => ({ status:400, data:'{"message":"invalid_token"}' }), null); await assert.rejects(rpc('push_points2', {}), /invalid_token/); }
{ const log = []; await mk('android', async () => { throw new Error('x'); }, web(log))('push_points2', {}); assert.deepEqual(log, ['fetch']); }
{ const log = []; await mk('ios', null, web(log))('push_points2', {}); await mk('web', null, web(log))('push_points2', {}); assert.equal(log.length, 2); }

const flushSrc = cut(src('worker.js'), 'export async function flush(){', 'setInterval(flush, 4000);');
const pt = i => ({ t:new Date(1e12 + i * 4000).toISOString() });
async function run(answer){
  const W = { token:'t', route:{ id:'r' }, queue:Array.from({ length:10 }, (_, i) => pt(i)) }, sent = []; let paused = 0;
  const rpc = async (fn, b) => { sent.push(b.p_points.length); if(sent.length === 1) for(let i = 10; i < 170; i++) W.queue.push(pt(i)); return answer(b.p_points.length); };
  await new Function('W', 'rpc', 'store', 'updateSync', 'routeAutoPaused', 'warnTogether', 'saveRoute', flushSrc + '; return flush();')(W, rpc, { set:async () => {} }, () => {}, async () => { paused++; W.queue = []; }, () => {}, async () => {});
  return { sent, paused, left:W.queue.length };
}
assert.deepEqual(await run(n => n > 50 ? { state:'ok' } : { state:'paused', paused_at:new Date().toISOString() }), { sent:[10, 170], paused:0, left:0 });
assert.deepEqual(await run(() => ({ state:'paused', paused_at:new Date().toISOString() })), { sent:[10, 170], paused:1, left:0 });
assert.deepEqual(await run(() => ({ state:'ok' })), { sent:[10, 160], paused:0, left:0 });
// the reason of a pause goes out after the pause; a refused reason is dropped, without signal it stays in the queue
async function ops(list, fail){
  const W = { token:'t', route:{ id:'r', ops:[...list] }, queue:[] }, calls = [];
  const rpc = async (fn, b) => { calls.push(fn + (b.p_reason ? ':' + b.p_reason : '')); if(fn === 'pause_reason' && fail) throw new Error(fail); };
  await new Function('W', 'rpc', 'store', 'updateSync', 'routeAutoPaused', 'warnTogether', 'saveRoute', 'forceLogout', 't', flushSrc + '; return flush();')(W, rpc, { set:async () => {} }, () => {}, async () => {}, () => {}, async () => {}, async () => {}, x => x);
  return { calls, left:W.route.ops.length };
}
const three = [{ k:'pause', t:1e12 }, { k:'why', t:1e12, why:'food' }, { k:'resume', t:1e12 + 6e5 }];
assert.deepEqual(await ops(three), { calls:['pause_route', 'pause_reason:food', 'resume_route'], left:0 });
assert.deepEqual(await ops(three, 'not found'), { calls:['pause_route', 'pause_reason:food', 'resume_route'], left:0 });
assert.deepEqual(await ops(three, 'net'), { calls:['pause_route', 'pause_reason:food'], left:2 });
// closed by an admin: the phone stops and tells the worker
{ const W = { token:'t', route:{ id:'r' }, queue:[pt(0)] }; let closed = 0;
  await new Function('W', 'rpc', 'store', 'updateSync', 'routeClosed', 'saveRoute', flushSrc + '; return flush();')(W, async () => ({ state:'closed', ended_at:'2027-01-02T12:02:41Z' }), { set:async () => {} }, () => {}, async at => { closed = at; }, async () => {});
  assert.equal(closed, Date.parse('2027-01-02T12:02:41Z')); }
console.log('track upload: ok');
