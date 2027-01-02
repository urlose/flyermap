// Suggested pace for planning, from the latest finished shifts of the company (see recommend() in tempo.js). Read once every 10 minutes.
import { sb } from './core.js';
import { recommend } from './tempo.js';
let at = 0, last = null;
export async function loadPace(){
  if(last && Date.now() - at < 6e5) return last;
  try{
    const { data, error } = await sb.from('shift_stats').select('work_day,work_s,walk_s,walk_m,fast_s,fast_m,drive_s,boxes').order('work_day', { ascending:false }).limit(600);
    if(error || !data) return last || {};
    last = recommend(data); at = Date.now();
  }catch{ return last || {}; }
  return last;
}
