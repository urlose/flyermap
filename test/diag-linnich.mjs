// Linnich (11.12.2026): the walking plan follows the admin's village choice (Ederen taken out, Gevenich added by hand).
// Real map data – runs on GitHub Actions (diag-linnich workflow), writes diag-out/linnich.txt.
import { mkdirSync, writeFileSync } from 'node:fs';
const { createPlanService } = await import('../worker/src/plancore.js');
const start = [50.979014, 6.268058], out = [];
const log = (...a) => { const l = a.join(' '); out.push(l); console.log(l); };
const seg = (a, b) => 111320 * Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180));
const ederen = [50.9474, 6.2480], gevenich = [50.9815, 6.3133];
const near = (plan, c) => plan.routes.reduce((s, r) => s + (r.boxes || []).filter(b => seg(c, b) < 600).length, 0);
for(const [label, budget, side] of [
  ['walk, no choice', {}, []],
  ['walk, Ederen out + Gevenich added', { dropPlaces:[{ name:'Ederen', lat:ederen[0], lng:ederen[1] }] }, [{ name:'Gevenich', lat:gevenich[0], lng:gevenich[1], auto:false, flyers:300 }]],
  ['auto, Ederen out + Gevenich added', { mode:'auto', dropPlaces:[{ name:'Ederen', lat:ederen[0], lng:ederen[1] }] }, [{ name:'Gevenich', lat:gevenich[0], lng:gevenich[1], auto:false, flyers:300 }]],
]){
  const { plan } = await createPlanService(null).plan({ start, flyers:6531, n:2, days:2, hours:8, quota:2500, travel:'zones', split:'even', exact:true, must:[], zone:null, side, mainName:'Linnich',
    budget:{ strategy:'near-first', mode:'walk', tolerance:0, hours:32, driveMin:15, maxFlyers:null, listVillages:true, ...budget } }, () => {}, () => false);
  const b = plan.budget, v = (b.drive || b.walk || {}).villages || [];
  log('\n=====', label, '· mode', b.mode, '·', plan.mailboxes, 'flyers ·', Math.round(b.actual_minutes / 6) / 10, 'h');
  log('villages:', v.map(x => x.name + (x.planned != null ? ' ' + x.planned : '') + (x.min != null ? ' ' + x.min + "'" : '') + (x.noWalk ? ' [kein Fußweg]' : '')).join(', ') || '-');
  log('boxes near Ederen:', near(plan, ederen), '· near Gevenich:', near(plan, gevenich));
}
mkdirSync('diag-out', { recursive:true }); writeFileSync('diag-out/linnich.txt', out.join('\n') + '\n');
