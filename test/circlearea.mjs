import assert from 'node:assert/strict';
import Planner from '../admin/planner.js';
import { createPlanService } from '../worker/src/plancore.js';
import { budgetDays } from '../worker/src/budgetplan.js';
import { cellOf } from '../worker/src/zensus.js';
import { radiusKm, radiusFromPlans, circlePolygon, distanceM, insideCircle, clipDeliveryGraph, manualOutsideCircle } from '../worker/src/circlearea.js';
globalThis.fetch = async () => { throw new Error('No network in synthetic tests'); };
const start = [48.460716, 10.212487];
const point = metres => [start[0] + metres / 6371000 * 180 / Math.PI, start[1]];
assert.equal(radiusKm(null), null);
assert.equal(radiusFromPlans([{days:[{}]}]), null, 'Legacy orders stay unchanged');
for(const v of [0, -1, NaN, Infinity, 10.1, 'bad']) assert.throws(() => radiusKm(v));
for(const centre of [start, [0,0], [70,179.99]]){
  for(const p of circlePolygon(centre, 10)) assert.ok(Math.abs(distanceM(centre,p)-10000) < .001);
}
assert.ok(insideCircle(point(500),start,.5));
assert.ok(!insideCircle(point(500.1),start,.5));

// One street crosses the boundary. Clip buildings individually while retaining
// the original connecting road and its mailbox estimate proportionally.
const pts=[start,point(600)], edge={a:0,b:1,len:600,coords:pts,mb:10,boxes:[point(499).concat(3),point(501).concat(7)]};
const graph={pts,edges:[edge],adj:[[{e:0,to:1}],[{e:0,to:0}]],radius:1000,usable:10,mailboxes:10,street_m:600};
const before=JSON.stringify(graph), clipped=clipDeliveryGraph(graph,start,.5);
assert.equal(clipped.edges[0].mb,3);
assert.deepEqual(clipped.edges[0].boxes,[edge.boxes[0]]);
assert.equal(clipped.adj,graph.adj);
assert.equal(JSON.stringify(graph),before,'Cached graph must not be changed');
assert.equal(clipDeliveryGraph(graph,start,null),graph);
assert.equal(clipDeliveryGraph({...graph,edges:[{...edge,boxes:[]}]},start,.5).edges[0].mb,0,'No-location legacy estimates must not leak outside');

Planner.loadForFlyers=async()=>graph;
const args={start,flyers:1,n:1,days:3,hours:7,quota:2500,travel:'zones',split:'even',exact:true,mainName:'Main',budget:{hours:10,strategy:'near-first',tolerance:0,radiusKm:.5}};
const run=async extra=>(await createPlanService(null).plan({...args,...extra},()=>{},()=>false)).plan;
const base=await run({});
assert.equal(base.mailboxes,3);
assert.equal(base.zone.length,128);
assert.ok(base.routes.flatMap(r=>r.boxes).every(b=>insideCircle(b,start,.5)));
const saved=base.routes.map(r=>({days:budgetDays(r,base)}));
assert.equal(radiusFromPlans(JSON.parse(JSON.stringify(saved))),.5,'Radius survives actual row serialization');
const reopened=await run({budget:{...args.budget,radiusKm:radiusFromPlans(saved)}});
assert.equal(reopened.mailboxes,base.mailboxes);
const cachedService=createPlanService(null);
const cachedRun=async km=>(await cachedService.plan({...args,budget:{...args.budget,radiusKm:km}},()=>{},()=>false)).plan;
assert.equal((await cachedRun(.5)).mailboxes,3);
assert.equal((await cachedRun(.6)).mailboxes,10,'Increasing radius restores previously clipped buildings');
assert.equal((await cachedRun(.5)).mailboxes,3,'Shrinking radius clips cached maps again');
const legacy=await run({budget:{...args.budget,radiusKm:null}});
assert.equal(legacy.mailboxes,10,'Old mode still delivers outside a new circle');
assert.deepEqual(legacy.zone,[]);

// A town whose centre is outside is ignored only when auto:true. No fictitious
// travel time is needed for an automatically excluded place.
const outside={name:'Outside',lat:pts[1][0],lng:pts[1][1],flyers:10,auto:true};
const auto=await run({side:[outside]});
assert.equal(auto.mailboxes,3);
assert.equal(auto.budget.travel.moves,0);
assert.equal(auto.split.length,1);
const manual=await run({side:[{...outside,auto:false}],budget:{...args.budget,travelMin:30}});
assert.equal(manual.mailboxes,10,'Manual place is not clipped');
assert.ok(manual.budget.manualOutside);
assert.ok(manual.budget.actual_minutes <= 600);
assert.equal(manual.budget.travel.minutes,30);
assert.ok(manualOutsideCircle(start,.5,[{...outside,auto:false}]));
assert.ok(!manualOutsideCircle(start,.5,[outside]));
// An auto town with centre INSIDE still cannot add buildings outside the circle.
const inner=point(500);
const autoInner=await run({side:[{...outside,lat:inner[0],lng:inner[1]}],budget:{...args.budget,travelMin:30}});
assert.equal(autoInner.mailboxes,3);
assert.ok(autoInner.routes.flatMap(r=>r.boxes).every(b=>insideCircle(b,start,.5)));

// A hand-drawn area outside is an explicit exception, with a warning. A tiny
// rectangle encloses the entire fixture road without clipping its buildings.
const polygon=[[start[0]-.001,start[1]-.001],[pts[1][0]+.001,start[1]-.001],[pts[1][0]+.001,start[1]+.001],[start[0]-.001,start[1]+.001]];
const shape=await run({zone:polygon,budget:{...args.budget,travelMin:30}});
assert.equal(shape.mailboxes,10);
assert.ok(shape.budget.manualOutside);
assert.ok(manualOutsideCircle(start,.5,[],[],polygon));
assert.ok(!manualOutsideCircle(start,null,[],[],polygon));

// Exhausting the first map expands loading up to the requested circle rather
// than the historical 6 km ceiling; the output remains clipped.
const options=[];
Planner.loadForFlyers=async(s,f,o)=>{options.push(o);return {...graph,radius:options.length===1?1000:10000};};
const wider=await run({budget:{...args.budget,radiusKm:10}});
assert.equal(options.length,2);
assert.equal(options[1].zone.length,128);
assert.equal(wider.budget.radiusKm,10);
assert.equal(wider.mailboxes,10);
console.log('Circle regressions: boundary, manual exceptions, auto towns, budget, persistence and legacy compatibility OK');

// Smaller print run (18.11.2026): full plan 10 inside the circle, target 4 -> at most 4 planned, circle unchanged, report per place
const capped=await run({budget:{...args.budget,radiusKm:10,cap:{target:4,places:[]}}});
assert.ok(capped.mailboxes<=4 && capped.mailboxes>0,'planned total within the print run: '+capped.mailboxes);
assert.equal(capped.budget.radiusKm,10);
assert.equal(capped.budget.cap.full_planned,10);
assert.equal(capped.budget.cap.cut,true);
assert.equal(capped.budget.cap.places.reduce((a,x)=>a+x.planned,0),capped.mailboxes);
assert.ok(capped.budget.actual_minutes<=capped.budget.cap.full_minutes,'less working time');
const notCut=await run({budget:{...args.budget,radiusKm:10,cap:{target:50,places:[]}}});
assert.equal(notCut.mailboxes,10); assert.equal(notCut.budget.cap.cut,false);
console.log('Print run below the full plan OK');

// Smaller print run with a village (rule of 01.12.2026, flyercap.mjs): a place is taken whole – also when that goes up to 15 %
// over the print run –, cut only when a real part of it is left (>= 150 mailboxes and >= 30 %), otherwise left out completely.
const cellsAt=(...ms)=>ms.flatMap(m=>{ const [a,b]=cellOf(...point(m)); return [a,b]; });
const planned=c=>Object.fromEntries(c.budget.cap.places.map(x=>[x.id,x.planned]));
const reach=c=>Math.max(...c.routes.flatMap(r=>r.path.map(p=>distanceM(start,p))));
// main town (one house of `main`) at the start, a street without houses, the village street from 1 km on with [metre, mailboxes]
const line=(main,end,houses)=>{ const P=[start,point(100),point(1000),point(end)], sum=houses.reduce((a,h)=>a+h[1],0);
  return {pts:P,edges:[{a:0,b:1,len:100,coords:[P[0],P[1]],mb:main,boxes:[point(50).concat(main)]},
    {a:1,b:2,len:900,coords:[P[1],P[2]],mb:0,boxes:[]},
    {a:2,b:3,len:end-1000,coords:[P[2],P[3]],mb:sum,boxes:houses.map(([m,n])=>point(m).concat(n))}],
    adj:[[{e:0,to:1}],[{e:0,to:0},{e:1,to:2}],[{e:1,to:1},{e:2,to:3}],[{e:2,to:2}]],radius:3000,usable:main+sum,mailboxes:main+sum,street_m:end}; };
const place=(id,...ms)=>({id,lat:point(ms[0])[0],lng:start[1],cells:cellsAt(...ms)});
const capped2=(target,places)=>run({budget:{...args.budget,radiusKm:5,cap:{target,places}}});
{
  Planner.loadForFlyers=async()=>line(50,1100,[[1020,25],[1080,4]]);
  const places=[place('M',50),place('V',1020,1080)];
  assert.equal((await run({budget:{...args.budget,radiusKm:5}})).mailboxes,79,'full plan: 50 + 25 + 4');
  let c=await capped2(54,places);
  assert.deepEqual(planned(c),{M:50,V:0},'only 4 flyers left for a village of 29: no trip for one house');
  assert.ok(reach(c)<1000,'the route does not go to the village: '+reach(c));
  c=await capped2(70,places);
  assert.deepEqual(planned(c),{M:50,V:29},'9 over a print run of 70 (<= 15 %): the village whole');
  console.log('Village whole or not at all OK');
}
// The village is cut (160 left of 410): the house of 250 near the start does not fit and is skipped, the route still walks past
// it to the house of 160.
{
  Planner.loadForFlyers=async()=>line(1000,1100,[[1020,250],[1080,160]]);
  const c=await capped2(1160,[place('M',50),place('V',1020,1080)]);
  assert.deepEqual(planned(c),{M:1000,V:160});
  assert.ok(reach(c)>=1079,'the route reaches the second house: '+reach(c));
  assert.ok(c.routes.flatMap(r=>r.boxes).every(b=>b[2]!==250),'the house of 250 is not delivered');
  console.log('Connected street with the route past the skipped house OK');
}
// A small village kept whole at a long sparse street (4 mailboxes on 1,5 km), the village behind it is left out: the normal
// near-first filter skips such streets as isolated; in the print-run re-plan the kept house must still be delivered.
{
  Planner.loadForFlyers=async()=>line(50,2700,[[2480,4],[2680,25]]);
  const c=await capped2(54,[place('M',50),place('V',2480),place('W',2680)]);
  assert.deepEqual(planned(c),{M:50,V:4,W:0},'kept house on a sparse dead end delivered');
  assert.ok(reach(c)>=2470,'the route reaches it: '+reach(c));
  console.log('Sparse dead end in the print-run re-plan OK');
}
