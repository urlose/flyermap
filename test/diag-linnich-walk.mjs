// Linnich (14.12.2026): the walk from one piece / village to the next along real roads (car network: roads that also go
// between villages without a footpath). Input: the jumps of plans 2 and 3; output: diag-out/linnich-walk.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { carTileWays, carGraph, rideMatrix } from '../worker/src/carroute.js';
const S0 = [50.979014, 6.268058];
const J = {
  2: [[0,...S0,50.97778,6.271019],[3,50.97778,6.271019,50.977544,6.274478],[6,50.978372,6.274884,50.977235,6.27314],[14,50.979653,6.272789,50.98362,6.28106],[16,50.984225,6.281642,50.978011,6.268602],[19,50.978011,6.268602,50.972485,6.269546],[47,50.972708,6.270819,50.975065,6.268439],[54,50.975065,6.268439,50.977614,6.262916],[65,50.977614,6.262916,50.980975,6.268373],[68,50.980975,6.268373,50.982227,6.270994],[73,50.982227,6.270994,51.004929,6.24059],[224,51.004948,6.244124,51.002734,6.24859],[245,51.002734,6.24859,50.998368,6.25033],[307,50.999818,6.247276,50.997071,6.253349],[309,50.996494,6.253462,51.004929,6.24059],[315,51.006404,6.239706,51.006656,6.239552],[345,51.009803,6.235283,51.010293,6.231668],[380,51.013532,6.226,51.013664,6.225289],[387,51.013664,6.225289,51.010293,6.231668],[423,51.010596,6.228897,51.011186,6.227385],[436,51.011186,6.227385,51.004929,6.24059],[446,51.006404,6.239706,51.006656,6.239552],[698,51.001885,6.233232,50.959804,6.223257],[884,50.960701,6.220627,50.959133,6.221629],[912,50.960701,6.220627,50.960727,6.221089]],
  3: [[0,...S0,50.960321,6.263326],[7,50.958531,6.266461,50.960503,6.258095],[146,50.957187,6.256979,50.964141,6.275369],[151,50.963023,6.274755,50.963292,6.275928],[178,50.966334,6.277021,50.967164,6.273292],[208,50.966334,6.277021,50.967187,6.276263],[228,50.962546,6.273313,50.957376,6.287788],[304,50.955864,6.285298,50.955445,6.28498],[310,50.954416,6.284399,50.988556,6.308628],[312,50.988369,6.309503,50.987397,6.305827],[361,50.989833,6.312172,50.987901,6.316168],[375,50.98815,6.312541,50.986287,6.308093],[378,50.986287,6.308093,51.001455,6.280508]],
};
const all = Object.values(J).flat(), lat = all.flatMap(x => [x[1], x[3]]), lng = all.flatMap(x => [x[2], x[4]]);
const json = await carTileWays(Math.min(...lat) - .02, Math.min(...lng) - .03, Math.max(...lat) + .02, Math.max(...lng) + .03, undefined, 120000);
const dbg = { json:!!json, n:json ? json.elements.length : 0 };
try{ const { CAR_TILES, CAR_LAT, CAR_LNG } = await import('../worker/src/carroute.js'); const u = CAR_TILES + Math.floor(51 / CAR_LAT) + '_' + Math.floor(6.25 / CAR_LNG) + '.json.gz'; const r = await fetch(u); dbg.tile = u + ' ' + r.status; }catch(e){ dbg.err = String(e); }
const g = carGraph(json); dbg.nodes = g.pts.length; console.log(dbg);
const out = {};
for(const [plan, js] of Object.entries(J)){
  out[plan] = js.map(([i, a0, a1, b0, b1]) => { const r = rideMatrix(g, [[a0, a1], [b0, b1]], { shortWalk:true, alternateAccess:true })[0][1];
    console.log(plan, i, r.km, 'km', r.known ? '' : '(estimate)', r.geom.length, 'pts'); return { i, km:r.km, known:!!r.known, geom:r.geom.map(p => [+(+p[0]).toFixed(6), +(+p[1]).toFixed(6)]) }; });
}
mkdirSync('diag-out', { recursive:true }); writeFileSync('diag-out/linnich-walk.json', JSON.stringify({ dbg, ...out }));
