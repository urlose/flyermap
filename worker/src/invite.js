// Short invitation links (28.12.2026): https://urlose.github.io/flyermap/gibu instead of …/app/?neu=CODE.
// The page itself is admin/<name>/index.html (copied to the site); the long link keeps working.
const SITE = 'https://urlose.github.io/flyermap/';
export const SHORT = { JTGJ5FGS:'gibu' };   // firm code → name in the link
export const inviteLink = code => SHORT[code] ? SITE + SHORT[code] : SITE + 'app/?neu=' + code;
// what somebody pasted into "Ich habe einen Link oder Firmencode": long link, short link, its name or just the firm code
export function inviteCode(v){
  v = String(v || '').trim();
  const s = (v.match(/^(?:(?:https?:\/\/)?urlose\.github\.io\/flyermap\/)?([a-z]+)\/?$/i) || [])[1];
  const hit = s && Object.entries(SHORT).find(([, n]) => n === s.toLowerCase());
  if(hit) return hit[0];
  return (v.match(/[?&]neu=([A-Za-z0-9]+)/) || v.match(/^([A-Za-z0-9]{6,12})$/) || [])[1] || null;
}
