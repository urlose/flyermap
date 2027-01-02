// Role "Koordinator" in the admin panel (database side: supabase/2026-11-17_coordinator_role.sql).
// A coordinator sees everything of the firm, answers help reports, puts distributors on free routes and invites
// distributors with a personal link. Every other write is refused by the database; the panel hides those controls.
import { T, t } from './i18n.js';
import './i18n_en.js';   // creates T.en; must run before the lines below add to it
import { sb, esc } from './core.js';

Object.assign(T.de, {
  roleLead:'Teamleiter', leadRoleHint:'Teamleiter: sieht alles. Ein Auftrag wird seiner, sobald er dort einen Verteiler einteilt – dann kann er dort Verteiler einteilen, Termine nach der Frist bestätigen, Checkpoints schließen, eine Schicht auf Pause beenden und Hilfe-Meldungen beantworten. Alles wird protokolliert. Anlegen, Löschen und Routen ändern kann er nicht.',
  makeRole:'Rolle', leadOf:'Teamleiter: {n}', leadNone:'Kein Teamleiter', leadOrders:'Aufträge: {list}', leadMine:'Dein Auftrag', leadOther:'Dieser Auftrag gehört Teamleiter {n}.',
  leadNotYours:'Das ist nicht dein Auftrag – teile zuerst einen Verteiler ein.', leadRunning:'Auf dieser Route läuft gerade eine Schicht.', leadLogTitle:'Protokoll Teamleiter', leadLogEmpty:'Noch keine Einträge.',
  leadRemove:'Teamleiter entfernen', endPaused:'Schicht beenden (seit Pause)', endPausedQ:'Die Schicht von {n} endet um {t} – zu Beginn der Pause. Nur nutzen, wenn die Person wirklich fertig ist. Tippt sie nach kurzer Pause auf „Weiter“, läuft die Schicht weiter.', unassign:'— Route freigeben —',
  la_assign:'eingeteilt', la_unassign:'Route freigegeben', la_late_ok:'Termine bestätigt', la_late_no:'Termine zurückgegeben', la_end_paused:'Schicht beendet (Pause)', la_cp_close:'Checkpoint geschlossen', la_cp_open:'Checkpoint geöffnet', la_help:'Hilfe beantwortet',
  roleAdmin:'Admin', roleCoord:'Koordinator', invRole:'Rolle', invName:'Name', invNameHint:'Wird bei Verteilern angezeigt, die über den persönlichen Link kommen.',
  coordRoleHint:'Koordinator: sieht alles, beantwortet Hilfe-Meldungen, teilt Verteiler freien Routen zu und lädt mit eigenem Link ein. Ändert sonst nichts.',
  myLinkTitle:'Dein persönlicher Einladungslink', myLinkHint:'Wer sich über diesen Link registriert, kommt in die Firma und wird dir zugeordnet.',
  myLinkMsg:'Hallo! Melde dich über diesen Link als Verteiler an: {link}', referredBy:'Geworben von {n}',
  coordFreeOnly:'Als Koordinator kannst du nur freie oder abgelehnte Routen vergeben.', adminsTitle:'Admins und Koordinatoren',
  makeCoord:'Zum Koordinator machen', makeAdmin:'Zum Admin machen', lastAdmin:'Mindestens ein Admin muss bleiben.', youLbl:'du',
});
Object.assign(T.ru, {
  roleLead:'Бригадир', leadRoleHint:'Бригадир: видит всё. Заказ становится его, как только он назначит туда работника. В своих заказах он назначает работников, подтверждает даты после срока, закрывает чекпоинты, закрывает смену на паузе и отвечает на обращения. Всё записывается в журнал. Создавать, удалять и менять маршруты не может.',
  makeRole:'Роль', leadOf:'Бригадир: {n}', leadNone:'Без бригадира', leadOrders:'Заказы: {list}', leadMine:'Твой заказ', leadOther:'Этот заказ ведёт бригадир {n}.',
  leadNotYours:'Это не твой заказ – сначала назначь в него работника.', leadRunning:'На этом маршруте сейчас идёт смена.', leadLogTitle:'Журнал бригадира', leadLogEmpty:'Пока записей нет.',
  leadRemove:'Снять бригадира', endPaused:'Закрыть смену (с начала паузы)', endPausedQ:'Смена {n} закончится в {t} – в начале паузы. Используй, только если человек действительно закончил. Если после короткой паузы он нажмёт «Продолжить», смена пойдёт дальше.', unassign:'— освободить маршрут —',
  la_assign:'назначил(а)', la_unassign:'освободил(а) маршрут', la_late_ok:'подтвердил(а) даты', la_late_no:'вернул(а) даты', la_end_paused:'закрыл(а) смену на паузе', la_cp_close:'закрыл(а) чекпоинт', la_cp_open:'открыл(а) чекпоинт', la_help:'ответил(а) на обращение',
  roleAdmin:'Админ', roleCoord:'Координатор', invRole:'Роль', invName:'Имя', invNameHint:'Показывается у работников, пришедших по личной ссылке.',
  coordRoleHint:'Координатор: видит всё, отвечает на обращения, назначает работников на свободные маршруты и приглашает по своей ссылке. Больше ничего не меняет.',
  myLinkTitle:'Твоя личная ссылка-приглашение', myLinkHint:'Кто зарегистрируется по этой ссылке, попадёт в фирму, и будет видно, что его пригласил ты.',
  myLinkMsg:'Привет! Зарегистрируйся раздатчиком по этой ссылке: {link}', referredBy:'Пригласил(а): {n}',
  coordFreeOnly:'Координатор может назначать только свободные или отклонённые маршруты.', adminsTitle:'Админы и координаторы',
  makeCoord:'Сделать координатором', makeAdmin:'Сделать админом', lastAdmin:'Должен остаться хотя бы один админ.', youLbl:'ты',
});
Object.assign(T.en, {
  roleLead:'Team lead', leadRoleHint:'Team lead: sees everything. An order becomes theirs as soon as they put a distributor on it – there they assign distributors, approve dates after the deadline, close checkpoints, end a shift left on pause and answer help reports. Everything is logged. No creating, deleting or changing routes.',
  makeRole:'Role', leadOf:'Team lead: {n}', leadNone:'No team lead', leadOrders:'Orders: {list}', leadMine:'Your order', leadOther:'This order belongs to team lead {n}.',
  leadNotYours:'Not your order – put a distributor on it first.', leadRunning:'A shift is running on this route.', leadLogTitle:'Team lead log', leadLogEmpty:'No entries yet.',
  leadRemove:'Remove team lead', endPaused:'End shift (from the pause)', endPausedQ:'{n}\'s shift ends at {t} – when the pause began. Only use this when the person has really finished. If they tap “Continue” after a short break, the shift goes on.', unassign:'— free the route —',
  la_assign:'assigned', la_unassign:'freed the route', la_late_ok:'approved dates', la_late_no:'sent dates back', la_end_paused:'ended a paused shift', la_cp_close:'closed a checkpoint', la_cp_open:'opened a checkpoint', la_help:'answered a help report',
  roleAdmin:'Admin', roleCoord:'Coordinator', invRole:'Role', invName:'Name', invNameHint:'Shown with distributors who join through the personal link.',
  coordRoleHint:'Coordinator: sees everything, answers help reports, puts distributors on free routes and invites with an own link. Changes nothing else.',
  myLinkTitle:'Your personal invitation link', myLinkHint:'Whoever registers through this link joins the firm and is shown as invited by you.',
  myLinkMsg:'Hi! Register as a distributor through this link: {link}', referredBy:'Invited by {n}',
  coordFreeOnly:'As a coordinator you can only give out free or declined routes.', adminsTitle:'Admins and coordinators',
  makeCoord:'Make coordinator', makeAdmin:'Make admin', lastAdmin:'At least one admin has to stay.', youLbl:'you',
});

// controls that change something (the database refuses them for coordinators anyway), and the distributors'
// login links (a login link signs in as that distributor: acting for him, not watching)
const HIDE = ['#tNew', '#create', '#fab', '#tEdit', '#tEdit2', '#tCancel', '#tDel', '#tDone', '#tFlEdit', '#tInv', '#tDemo', '#tWork',
  '#wsave', '#wdel', '#wNewLink', '#fcEdit', '#fcNew', '#fcAvv', '#ctSave', '#ctStd', '#botCard', '#invBox .card:not(#myRefCard)', '#linkBox',
  '[data-color]', '[data-reday]', '[data-merge]', '[data-swap]', '[data-wk]', '[data-lateok]', '[data-lateno]', '[data-dates]',
  '[data-waive]', '[data-ver]', '[data-cpclose]', '[data-cpopen]', '[data-cprm]', '[data-cppiece]', '[data-cprestore]', '#wCityEdit', '[data-rok]', '[data-rback]', '[data-endp]'];
// a team lead (01.12.2026) acts in his orders through checked functions: these controls stay for him
const LEAD_OK = new Set(['[data-lateok]', '[data-lateno]', '[data-cpclose]', '[data-cpopen]', '[data-swap]', '[data-endp]']);
let ROLE = 'admin';
export const isCoord = () => ROLE === 'coordinator' || ROLE === 'lead';   // read-only panel (a lead acts only through his functions)
export const isLead = () => ROLE === 'lead';
export const roleNow = () => ROLE;
export function applyRole(role){
  ROLE = role === 'coordinator' || role === 'lead' ? role : 'admin';
  document.body.classList.toggle('role-coord', isCoord());
  document.body.classList.toggle('role-lead', isLead());
  let s = document.getElementById('roleCss');
  if(!s){ s = document.createElement('style'); s.id = 'roleCss'; document.head.appendChild(s); }
  s.textContent = HIDE.filter(x => !(isLead() && LEAD_OK.has(x))).map(x => 'body.role-coord ' + x).join(',') + '{display:none!important}';
}
const ROLES = ['admin', 'coordinator', 'lead'], roleLbl = r => t(r === 'coordinator' ? 'roleCoord' : r === 'lead' ? 'roleLead' : 'roleAdmin');

// admins of the firm with name and role (names for "invited by"); empty before the database part is installed
export async function loadAdmins(){
  const r = await sb.from('admins').select('user_id,display_name,phone,email,role,created_at').order('created_at');
  return r.error ? [] : (r.data || []);
}
export const adminLabel = a => (a && (a.display_name || a.phone || a.email)) || '—';
export const adminName = (admins, uid) => adminLabel((admins || []).find(a => a.user_id === uid));

// distributors with the referrer; falls back to the old column list before the database part is installed
export async function selectWorkers(cols){
  const r = await sb.from('workers').select(cols + ',referred_by').order('name');
  return r.error && /referred_by/.test(r.error.message || '') ? sb.from('workers').select(cols).order('name') : r;
}

export function refLinkCardHtml(){
  return `<div class="card" style="display:block;margin:0 0 4px" id="myRefCard"><b>${esc(t('myLinkTitle'))}</b><p class="small muted" style="margin:4px 0 8px">${esc(t('myLinkHint'))}</p>
    <div class="code-row"><input class="in small" readonly id="myRefLink" value="…" style="flex:1;min-width:0"><button class="btn ghost small" id="myRefCp">${esc(t('copy'))}</button></div>
    <a class="btn ghost small" id="myRefWa" style="margin-top:8px" target="_blank" rel="noopener" href="#">WhatsApp</a></div>`;
}
export async function bindRefLink(appLink, toast){
  const { data, error } = await sb.rpc('my_ref_code');
  const box = document.getElementById('myRefCard'); if(!box) return;
  if(error || !data){ box.remove(); return; }
  const link = appLink + '?neu=' + data;
  document.getElementById('myRefLink').value = link;
  document.getElementById('myRefWa').href = 'https://wa.me/?text=' + encodeURIComponent(t('myLinkMsg', { link }));
  document.getElementById('myRefCp').onclick = async () => { try{ await navigator.clipboard.writeText(link); toast(t('copied')); }catch{ document.getElementById('myRefLink').select(); } };
}

// invitation: role and name
export const inviteRoleHtml = () => `<label class="f" for="invRole">${esc(t('invRole'))}</label>
  <select class="in" id="invRole">${ROLES.map(r => `<option value="${r}">${esc(roleLbl(r))}</option>`).join('')}</select>
  <p class="small muted" id="invRoleHint" hidden></p>
  <label class="f" for="invName">${esc(t('invName'))}</label><input class="in" id="invName" maxlength="60"><p class="small muted">${esc(t('invNameHint'))}</p>`;
export function bindInviteRole(mo){
  const s = mo.querySelector('#invRole'), h = mo.querySelector('#invRoleHint'); if(!s || !h) return;
  s.onchange = () => { h.hidden = s.value === 'admin'; h.textContent = s.value === 'lead' ? t('leadRoleHint') : s.value === 'coordinator' ? t('coordRoleHint') : ''; };
}
export const inviteRoleValues = mo => ({ role:(mo.querySelector('#invRole') || {}).value || 'admin', display_name:((mo.querySelector('#invName') || {}).value || '').trim().slice(0, 60) || null });

// settings: list with role switch (full admins only); a team lead with his orders
export function adminsCardHtml(admins, me, tasks){
  if(isCoord() || !(admins || []).some(a => a.role)) return '';
  return `<h2 class="sec">${esc(t('adminsTitle'))}</h2><div class="card" style="display:block" id="adminsCard">${admins.map(a => {
    const mine = a.role === 'lead' ? (tasks || []).filter(x => x.lead_id === a.user_id) : [];
    return `<div class="person-row" style="padding:6px 0;flex-wrap:wrap"><div style="min-width:0;flex:1"><b>${esc(adminLabel(a))}${a.user_id === me ? ' · ' + esc(t('youLbl')) : ''}</b><span>${esc(roleLbl(a.role))}</span>
      ${a.role === 'lead' ? `<span class="small muted">${mine.length ? mine.map(x => `<button class="link small" data-leadtask="${esc(x.id)}">${esc(x.title)}</button>`).join(' · ') : esc(t('leadOrders', { list:'—' }))}</span>` : ''}</div>
      ${a.user_id === me ? '' : `<select class="in small" data-role="${esc(a.user_id)}" aria-label="${esc(t('makeRole'))}" style="width:auto;margin-left:auto">${ROLES.map(r => `<option value="${r}" ${r === (a.role || 'admin') ? 'selected' : ''}>${esc(roleLbl(r))}</option>`).join('')}</select>`}</div>`; }).join('')}</div>`;
}
export function bindAdminsCard(done, toast, errText, openTask){
  document.querySelectorAll('select[data-role]').forEach(b => b.onchange = async () => {
    b.disabled = true;
    const { error } = await sb.rpc('set_admin_role', { p_user:b.dataset.role, p_role:b.value });
    if(error){ b.disabled = false; toast(/last_admin/.test(error.message || '') ? t('lastAdmin') : errText(error)); return; }
    toast(t('saved')); done();
  });
  if(openTask) document.querySelectorAll('[data-leadtask]').forEach(b => b.onclick = () => openTask(b.dataset.leadtask));
}

// a lead's function failed: the reason in words
export const leadErr = (error, errText) => { const m = (error && error.message) || ''; return /not_your_task/.test(m) ? t('leadNotYours') : /other_lead/.test(m) ? t('leadOther', { n:'' }).replace(/\s+\./, '.') : /plan_running/.test(m) ? t('leadRunning') : errText(error); };

// the log of the team leads of an order (admins and leads read it)
export async function leadLogHtml(taskId, admins, fmtDT){
  const { data, error } = await sb.from('lead_log').select('*').eq('task_id', taskId).order('at', { ascending:false }).limit(60);
  if(error) return '';
  const row = x => { const i = x.info || {}, what = t('la_' + x.action), det = [i.plan ? 'Route ' + i.plan : '', i.cp ? 'CP ' + i.cp : '', i.worker || '', i.prev && i.prev !== i.worker ? '(' + i.prev + ' →)' : '', i.answer ? '„' + String(i.answer).slice(0, 80) + '“' : ''].filter(Boolean).join(' · ');
    return `<div class="log-row"><span class="small muted">${esc(fmtDT(x.at))}</span> <b>${esc(adminName(admins, x.user_id))}</b> ${esc(what)}${det ? ' · ' + esc(det) : ''}</div>`; };
  return `<h2 class="sec">${esc(t('leadLogTitle'))}</h2><div class="card" style="display:block" id="leadLog">${(data || []).length ? data.map(row).join('') : `<p class="small muted" style="margin:0">${esc(t('leadLogEmpty'))}</p>`}</div>`;
}
