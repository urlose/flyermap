// Verified solutions of the help assistant (AI phase B, 02.12.2026).
// The admin turns a closed report into a solution: the server removes personal data, the admin checks the cleaned text
// and approves it. Only full admins (the functions refuse a team lead / coordinator). Solutions are not used in answers
// yet (help_settings.use_solutions is off until phase C) – the screen says so.
import { t } from './i18n.js';
import { sb, esc } from './core.js';
import { ICONS, shell, setLoc, topbar, bindBack, modal, confirmBox, toast, statusPill, emptyState } from './ui.js';

const OUT = { taken:'ok', edited:'warn', rejected:'bad', no_draft:'', auto:'' };
const KINDS = ['link', 'email', 'id', 'iban', 'coords', 'phone', 'address', 'name'];

export async function loadOutcomes(ids){
  const m = new Map(); if(!ids.length) return m;
  try{ const { data } = await sb.from('help_request_outcomes').select('help_request_id,outcome,corrected').in('help_request_id', ids); (data || []).forEach(o => m.set(o.help_request_id, o)); }catch{}
  return m;
}
export async function loadSolutionRefs(ids){
  const m = new Map(); if(!ids.length) return m;
  try{ const { data } = await sb.from('help_solutions').select('id,source_request_id,status').in('source_request_id', ids).neq('status', 'archived'); (data || []).forEach(s => m.set(s.source_request_id, s)); }catch{}
  return m;
}
// a small mark on a closed report: what happened to Claude's draft
export function outcomeHtml(o){
  if(!o || o.outcome === 'auto') return '';
  return `<span class="pill ${OUT[o.outcome] || ''}" title="${esc(t('solOutHint'))}">${esc(t('solOut_' + o.outcome))}</span>`;
}
// button on a closed report with an answer; "saved" when a solution was already made from it
export function solutionBtnHtml(h, ref){
  if(h.status !== 'done' || !(h.answer || '').trim() || !(h.body || '').trim()) return '';
  if(ref) return `<span class="pill ${ref.status === 'approved' ? 'ok' : ''}">${esc(t(ref.status === 'approved' ? 'solApproved' : 'solDraft'))}</span>`;
  return `<button class="btn ghost small" data-sol="${h.id}">${ICONS.check}${esc(t('solSave'))}</button>`;
}
export function bindSolutionBtns(onDone){
  document.querySelectorAll('[data-sol]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const { data, error } = await sb.rpc('help_solution_propose', { p_request:b.dataset.sol });
    b.disabled = false;
    if(error){ toast(solErr(error)); return; }
    reviewSolution({ id:data.id, scenario:data.scenario, approved_answer:data.answer, redactions:data.removed || [], status:'draft' }, onDone);
  });
}
function solErr(e){
  const m = String(e && e.message || e || '');
  for(const k of ['not_admin', 'review_outdated', 'personal_data_found', 'text_required', 'draft_exists', 'not_draft']) if(m.includes(k)) return t('solErr_' + k);
  return m;
}
const removedTxt = r => (r || []).filter(k => KINDS.includes(k)).map(k => t('solRm_' + k)).join(', ');

// the review: the cleaned texts, editable; "approve" sends back exactly the texts shown (the server checks them again)
function reviewSolution(s, onDone){
  const mo = modal(`<h2>${esc(t('solReviewT'))}</h2>
    <p class="small muted">${esc(t('solReviewHint'))}</p>
    ${removedTxt(s.redactions) ? `<div class="note small">${esc(t('solRemoved', { k:removedTxt(s.redactions) }))}</div>` : ''}
    <label class="f" for="solSc">${esc(t('solScenario'))}</label><textarea class="in" id="solSc" rows="4" maxlength="2000"></textarea>
    <label class="f" for="solAn">${esc(t('solAnswer'))}</label><textarea class="in" id="solAn" rows="4" maxlength="2000"></textarea>
    <label class="check small" style="margin-top:10px"><input type="checkbox" id="solOk"> ${esc(t('solChecked'))}</label>
    <button class="btn primary" id="solApprove" style="margin-top:12px" disabled>${ICONS.check}${esc(t('solApprove'))}</button>
    <button class="btn ghost" id="solKeep">${esc(t('solKeepDraft'))}</button>
    <div class="err" id="solErr"></div>`);
  const sc = mo.querySelector('#solSc'), an = mo.querySelector('#solAn'), ok = mo.querySelector('#solOk'), ap = mo.querySelector('#solApprove'), er = mo.querySelector('#solErr');
  sc.value = s.scenario || ''; an.value = s.approved_answer || '';
  let shown = { sc:sc.value, an:an.value };
  ok.onchange = () => { ap.disabled = !ok.checked; };
  // edited texts are cleaned again on the server; the admin must see the result before approving
  const saveEdits = async () => {
    if(sc.value === shown.sc && an.value === shown.an) return true;
    const { data, error } = await sb.rpc('help_solution_update', { p_id:s.id, p_scenario:sc.value, p_answer:an.value });
    if(error){ er.textContent = solErr(error); return false; }
    const changed = data.scenario !== sc.value || data.answer !== an.value;
    sc.value = data.scenario; an.value = data.answer; shown = { sc:sc.value, an:an.value };
    if(changed){ ok.checked = false; ap.disabled = true; er.textContent = t('solCleanedAgain'); return false; }
    return true;
  };
  mo.querySelector('#solKeep').onclick = async () => { if(await saveEdits()){ mo.remove(); toast(t('saved')); onDone && onDone(); } };
  ap.onclick = async () => {
    ap.disabled = true; er.textContent = '';
    if(!(await saveEdits())){ return; }
    const { error } = await sb.rpc('help_solution_approve', { p_id:s.id, p_scenario_seen:sc.value, p_answer_seen:an.value });
    if(error){ er.textContent = solErr(error); ap.disabled = !ok.checked; return; }
    mo.remove(); toast(t('solApprovedToast')); onDone && onDone();
  };
}

// list of all solutions of the company
export async function viewSolutions(back){
  let list = [];
  try{ const { data } = await sb.from('help_solutions').select('*').order('updated_at', { ascending:false }).limit(200); list = data || []; }catch{}
  const groups = [['draft', t('solDrafts')], ['approved', t('solApprovedList')], ['archived', t('solArchived')]];
  const item = s => `<div class="help-item ${s.status === 'archived' ? 'done' : ''}">
      <div class="hi-head"><b>${esc(t('hr_' + s.category) === 'hr_' + s.category ? s.category : t('hr_' + s.category))}${s.version > 1 ? ` · v${s.version}` : ''}</b>${statusPill(s.status === 'approved' ? 'ok' : s.status === 'draft' ? 'warn' : '', t(s.status === 'approved' ? 'solApproved' : s.status === 'draft' ? 'solDraft' : 'solArchivedOne'))}</div>
      <p class="small" style="margin:8px 0 0"><b>${esc(t('solScenario'))}:</b> ${esc(s.scenario)}</p>
      <p class="help-answer"><b>${esc(t('solAnswer'))}:</b> ${esc(s.approved_answer)}</p>
      <div class="hi-acts">${s.status === 'draft' ? `<button class="btn primary small" data-rev="${s.id}">${ICONS.check}${esc(t('solCheck'))}</button>` : ''}
        ${s.status === 'approved' ? `<button class="btn ghost small" data-new="${s.id}">${ICONS.edit}${esc(t('solNewVersion'))}</button>` : ''}
        ${s.status !== 'archived' ? `<button class="btn ghost small" data-arch="${s.id}">${ICONS.close}${esc(t('solArchive'))}</button>` : ''}</div>
    </div>`;
  shell('tasks', `${topbar(t('solTitle'), true)}
    <div class="pad">
      <div class="note small">${esc(t('solNotUsed'))}</div>
      ${list.length ? groups.map(([k, label]) => { const g = list.filter(s => s.status === k); return g.length ? `<h2 class="sec">${esc(label)} (${g.length})</h2>${g.map(item).join('')}` : ''; }).join('') : emptyState(t('solNone'), 'inbox')}
    </div>`); setLoc('solutions');
  bindBack(back);
  const again = () => viewSolutions(back);
  document.querySelectorAll('[data-rev]').forEach(b => b.onclick = () => { const s = list.find(x => x.id === b.dataset.rev); if(s) reviewSolution(s, again); });
  document.querySelectorAll('[data-new]').forEach(b => b.onclick = async () => {
    b.disabled = true; const { data, error } = await sb.rpc('help_solution_revise', { p_id:b.dataset.new }); b.disabled = false;
    if(error){ toast(solErr(error)); return; }
    const { data:s } = await sb.from('help_solutions').select('*').eq('id', data).single(); if(s) reviewSolution(s, again); else again();
  });
  document.querySelectorAll('[data-arch]').forEach(b => b.onclick = async () => {
    if(!(await confirmBox(t('solArchive'), t('solArchiveQ'), t('solArchive'), true))) return;
    const { error } = await sb.rpc('help_solution_archive', { p_id:b.dataset.arch }); if(error){ toast(solErr(error)); return; } again();
  });
}
