import { t, I } from './i18n.js';
import './i18n2.js';
import './i18n3.js';
import './i18n4.js';
import './i18n5.js';
import './i18n_en.js';
import './i18n6.js';
import './i18n7.js';
import './i18n8.js';
import './i18n9.js';
import { store, NATIVE } from './core.js';
import { UI, applyTheme, initOffline, startVersionWatch } from './ui.js';
import { W, bootWorker, workerTab, acceptToken } from './worker.js';
import { adminHooks, loadAdmin } from './adminload.js';
import { viewLogin, switchRole, viewJoinLink } from './auth.js';
const BOOT_HASH = location.hash;   // the Supabase client removes the session from the address while starting

// language switch anywhere
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-lang]'); if(!b) return;
  I.lang = b.dataset.lang; document.documentElement.lang = I.lang; await store.set('lang', I.lang);
  if(UI.role === 'worker') workerTab(UI.tab || 'tasks');
  else if(UI.role === 'admin') (await loadAdmin()).adminTab(UI.tab || 'tasks');
  else viewLogin();
});

W.hooks.loggedIn = () => bootWorker();
W.hooks.loggedOut = viewLogin;
W.hooks.switchRole = switchRole;
adminHooks.loggedOut = viewLogin;
adminHooks.switchRole = switchRole;
// admin opens the worker view of a test worker without any SMS login (the admin session stays, so "switch to admin" works)
adminHooks.openWorkerToken = async token => { await store.set('canAdmin', true); await acceptToken(token); };

// light / dark / system theme anywhere (applied at once, no re-render needed)
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-theme-set]'); if(!b) return;
  const v = b.dataset.themeSet; applyTheme(v); await store.set('theme', v);
  b.parentElement.querySelectorAll('[data-theme-set]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
});
matchMedia('(prefers-color-scheme: dark)').addEventListener && matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async () => applyTheme(await store.get('theme')));

(async function boot(){
  // web app: works without signal after the first visit (the phone app has its files on board)
  if(!NATIVE && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js', { updateViaCache:'none' }).catch(() => {});
  applyTheme(await store.get('theme'));
  initOffline();
  startVersionWatch();
  I.lang = await store.get('lang') || 'de';          // German by default
  document.documentElement.lang = I.lang;
  // invitation link of a company: …/app/?firma=CODE → remembered for the registration
  try{ const c = new URL(location.href).searchParams.get('firma'); if(c){ await store.set('joinCode', c); history.replaceState(null, '', location.pathname); } }catch{}
  // login link of an account handed over by an admin: …/app/?konto=TOKEN
  let handed = null; try{ handed = new URL(location.href).searchParams.get('konto'); if(handed) history.replaceState(null, '', location.pathname); }catch{}
  if(handed && /^[0-9a-f-]{36}$/i.test(handed)){ await store.set('canAdmin', false); await acceptToken(handed); return; }
  // invitation link of a firm without SMS: …/app/?neu=CODE → the worker creates the own account
  let neu = null; try{ neu = new URL(location.href).searchParams.get('neu'); if(neu) history.replaceState(null, '', location.pathname); }catch{}
  if(neu && /^[A-Za-z0-9]{4,16}$/.test(neu)){ const role0 = await store.get('role'); if(!(await store.get('token')) || role0 === 'admin') return viewJoinLink(neu); }
  // link from a Supabase e-mail (invitation of an admin / team lead, password reset): the session comes in the address –
  // straight into the panel, then the person sets the own password (01.12.2026, before: the login form was shown)
  // also: signed in through such a link before, but the app never chose a role (no role stored yet)
  const authLink = /(^|[#&])(access_token|type)=/.test(BOOT_HASH) || (!(await store.get('role')) && (() => { try{ return !!localStorage.getItem('fm-admin-auth'); }catch{ return false; } })()), firstPw = /type=(invite|recovery)/.test(BOOT_HASH);
  if(authLink){ try{ const ad = await loadAdmin(); if(await ad.bootAdmin()){ if(BOOT_HASH.includes('access_token')) history.replaceState(null, '', location.pathname + '#tasks'); if(firstPw) ad.askPassword(true); return; } }catch{} }
  const role = await store.get('role');
  if(role === 'admin'){ let ok = false; try{ ok = await (await loadAdmin()).bootAdmin(); }catch{} if(ok) return; }
  if(role !== 'admin' && await bootWorker()) return;
  viewLogin();
})();
