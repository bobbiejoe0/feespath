// FeesPath UI. Vanilla JS, no build step. All calculation lives in calc.js.
import {
  buildPlan, estimateRepayment, compareScenarios, matchScholarships,
  nelfundApplies, encodePlan, decodePlan, num,
} from './calc.js';
import { initUs } from './gradbuddy.js';

const $ = (sel, root = document) => root.querySelector(sel);
const fmt = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });
const money = (n) => fmt.format(Math.round(n || 0));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => (/^https:\/\//i.test(String(u || '')) ? esc(u) : '#');
const STORE_KEY = 'feespath.plan.v1';

const STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta',
  'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
  'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];

const SERIES = [
  { key: 'family', label: 'Family', cls: 'var(--s-family)' },
  { key: 'savings', label: 'Savings', cls: 'var(--s-savings)' },
  { key: 'partTime', label: 'Part-time work', cls: 'var(--s-part)' },
  { key: 'nelfund', label: 'NELFUND loan', cls: 'var(--s-nelfund)' },
  { key: 'scholarship', label: 'Scholarship', cls: 'var(--s-sch)' },
];

const EXAMPLE = {
  schoolType: 'federal', years: 4, annualFees: 150000, annualLiving: 450000, feeGrowthPct: 10,
  familyPerYear: 250000, savings: 120000, partTimeMonthly: 15000, scholarshipPerYear: 0,
  useNelfund: false, nelfundCoversFees: true, nelfundUpkeepMonthly: 20000,
  courseArea: 'engineering', state: '', yearOfStudy: 1, monthlySalary: 150000,
};

let facts = null;
let scholarships = [];
let lastPlan = null;
let built = false;

// ---------- form state ----------
const form = $('#form');

function readForm() {
  const f = new FormData(form);
  const o = Object.fromEntries(f.entries());
  o.useNelfund = form.elements.useNelfund.checked;
  o.nelfundCoversFees = form.elements.nelfundCoversFees.checked;
  return o;
}

function writeForm(o) {
  for (const [k, v] of Object.entries(o || {})) {
    const el = form.elements[k];
    if (!el) continue;
    if (el instanceof RadioNodeList) { for (const r of el) r.checked = r.value === v; continue; }
    if (el.type === 'checkbox') el.checked = Boolean(v);
    else el.value = typeof v === 'number' && ['annualFees', 'annualLiving', 'familyPerYear', 'savings', 'partTimeMonthly', 'scholarshipPerYear', 'nelfundUpkeepMonthly', 'monthlySalary'].includes(k)
      ? v.toLocaleString('en-NG') : v;
  }
  syncSchoolType();
}

function syncSchoolType() {
  const t = form.elements.schoolType.value;
  const pub = nelfundApplies(t);
  const fs = $('#nelfund-fields');
  fs.disabled = !pub;
  $('#schooltype-hint').textContent = pub
    ? 'Public institution: NELFUND student loans are open to Nigerian students at public tertiary institutions.'
    : 'Private university: NELFUND loans are for public institutions, so FeesPath leaves the loan out of your plan.';
}

// ---------- rendering ----------
function tiles(items) {
  return `<div class="tiles">${items.map((t) => `<div class="tile ${t.cls || ''}"><b>${esc(t.v)}</b><span>${esc(t.k)}</span></div>`).join('')}</div>`;
}

function renderPlan(p) {
  const t = p.totals;
  const gapFree = t.gap === 0;
  const first = p.semesters.find((s) => s.gap > 0);
  const verdict = !(t.cost > 0)
    ? `<p class="verdict">Enter your <strong>fees per session</strong> and <strong>living costs</strong> above, then build your plan to see where the money runs out.</p>`
    : gapFree
    ? `<p class="verdict">Your sources cover the whole course. You finish with about <strong>${money(t.savingsLeft)}</strong> still saved.</p>`
    : `<p class="verdict bad">The money runs out in <strong>Year ${first.year}, Semester ${first.semester}</strong>. Over the whole course you are short by <strong>${money(t.gap)}</strong>. See <a href="#compare">Compare</a> for what closes it.</p>`;
  const rows = p.semesters.map((s) => `<tr>
      <td>Y${s.year} S${s.semester}</td><td>${money(s.cost)}</td><td>${money(s.scholarship)}</td>
      <td>${money(s.nelfundFees + s.nelfundUpkeep)}</td><td>${money(s.family)}</td><td>${money(s.partTime)}</td>
      <td>${money(s.savingsUsed)}</td><td class="${s.gap ? 'gap' : ''}">${s.gap ? money(s.gap) : '—'}</td><td>${money(s.savingsLeft)}</td></tr>`).join('');
  $('#plan-out').innerHTML = `
    ${tiles([
      { k: 'Total cost of course', v: money(t.cost) },
      { k: 'Covered', v: money(t.cost - t.gap), cls: 'good' },
      { k: 'Funding gap', v: money(t.gap), cls: t.gap ? 'bad' : 'good' },
      { k: p.nelfundUsed ? 'NELFUND borrowed' : 'Savings left at the end', v: money(p.nelfundUsed ? t.nelfund : t.savingsLeft) },
    ])}
    ${verdict}
    <div class="tablewrap" tabindex="0" role="region" aria-label="Semester by semester plan">
      <table>
        <caption class="sr-only">Semester by semester funding plan in Naira</caption>
        <thead><tr><th scope="col">Semester</th><th scope="col">Cost</th><th scope="col">Scholarship</th><th scope="col">NELFUND</th><th scope="col">Family</th><th scope="col">Part-time</th><th scope="col">From savings</th><th scope="col">Gap</th><th scope="col">Savings left</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td>Total</td><td>${money(t.cost)}</td><td>${money(t.scholarship)}</td><td>${money(t.nelfund)}</td><td>${money(t.family)}</td><td>${money(t.partTime)}</td><td>${money(t.savingsUsed)}</td><td class="${t.gap ? 'gap' : ''}">${t.gap ? money(t.gap) : '—'}</td><td>${money(t.savingsLeft)}</td></tr></tfoot>
      </table>
    </div>
    <p class="hint">How it is worked out: each session's costs are split over 2 semesters and grow by your yearly fee increase. Money is used in this order: scholarship, NELFUND, family, part-time work, then savings. Spare family or work money is added to savings. Part-time income counts 6 months per semester.</p>`;
}

function renderNelfund(p, raw) {
  const n = facts?.nelfund;
  if (!n) { $('#nelfund-out').innerHTML = '<p class="empty">Loading NELFUND facts…</p>'; return; }
  const pub = nelfundApplies(p.inputs.schoolType);
  const factList = n.covers.map((c) => `<li class="fact">${esc(c.text)} <a href="${safeUrl(c.url)}" rel="noopener" target="_blank">source</a></li>`).join('');
  const check = n.checklist.map((c, i) => `<li><input type="checkbox" id="nf-${i}" aria-describedby="nf-${i}-n"><label for="nf-${i}">${esc(c.text)}<small id="nf-${i}-n">${esc(c.note || '')}</small></label></li>`).join('');
  const terms = n.repaymentTerms.map((c) => `<li class="fact">${esc(c.text)} <a href="${safeUrl(c.url)}" rel="noopener" target="_blank">source</a></li>`).join('');

  let estimate = '';
  if (pub) {
    const principal = p.nelfundUsed ? p.totals.nelfund : 0;
    const salary = num(raw.monthlySalary);
    if (!p.nelfundUsed) {
      estimate = `<p class="hint">Tick <em>Include a NELFUND loan in my plan</em> above to see how much you would borrow and an estimate of repayment.</p>`;
    } else if (!salary) {
      estimate = `<p class="hint">You would borrow about <strong>${money(principal)}</strong>. Enter an expected first salary above to estimate repayment.</p>`;
    } else {
      const r = estimateRepayment({ principal, monthlySalary: salary, salaryGrowthPct: 5 });
      estimate = `
        ${tiles([
          { k: 'Borrowed over the course', v: money(r.principal) },
          { k: 'First monthly deduction', v: money(r.firstPayment) },
          { k: 'Time to repay (estimate)', v: r.years != null ? `${r.years} years` : 'over 40 years' },
          { k: 'Starts after graduating', v: `~${r.startsAfterGradMonths / 12} years` },
        ])}
        <p class="hint"><strong>Assumptions:</strong> no interest (NELFUND's FAQ says zero interest, but the Act mentions "all charges"); the maximum 10% of a ${money(salary)} monthly salary deducted; salary rises 5% a year; NYSC takes 1 year and repayment starts 2 years after it. Real deductions depend on your actual income and NELFUND's rules at the time.</p>`;
    }
  }
  $('#nelfund-out').innerHTML = `
    ${pub ? '' : '<p class="verdict bad">You chose a private university. NELFUND loans are for students of public institutions, so look at scholarships, savings and work instead.</p>'}
    <p>NELFUND (Nigerian Education Loan Fund) runs the Federal Government student loan. Apply only on the official portal and never pay anyone to apply for you.</p>
    <p><a class="btn primary" href="${safeUrl(n.applyUrl)}" rel="noopener" target="_blank">Apply on the official portal</a> <a class="btn" href="${safeUrl(n.faqUrl)}" rel="noopener" target="_blank">Official FAQ</a></p>
    <h3>What it covers</h3><ul>${factList}</ul>
    <h3>Eligibility and application checklist</h3>
    <p class="hint">Tick what you already have. This list is a guide; the portal's own requirements win.</p>
    <ul class="checklist">${check}</ul>
    <h3>Repayment terms (Act and NELFUND FAQ)</h3><ul>${terms}</ul>
    <div class="estimate"><h3>Your repayment estimate <span class="pill warn">ESTIMATE</span></h3>${pub ? estimate : '<p class="hint">Not applicable to private universities.</p>'}</div>`;
}

function renderScholarships(raw) {
  if (!scholarships.length) { $('#sch-out').innerHTML = '<p class="empty">Loading scholarships…</p>'; return; }
  const m = matchScholarships(scholarships, { courseArea: raw.courseArea, state: raw.state, schoolType: raw.schoolType, yearOfStudy: raw.yearOfStudy });
  const label = { yes: 'Looks like a match', maybe: 'Check state rules', no: 'Probably not for you' };
  const counts = m.reduce((a, s) => ((a[s.match] = (a[s.match] || 0) + 1), a), {});
  const card = (s) => `
      <article class="sch ${s.match}">
        <span class="pill ${s.match}">${label[s.match]}${s.reasons.length ? `: ${esc(s.reasons.join(', '))}` : ''}</span>
        <h3>${esc(s.name)}</h3>
        <p>${esc(s.who)}</p>
        ${s.amount ? `<p><strong>Award:</strong> ${esc(s.amount)}</p>` : ''}
        <p><strong>Status:</strong> ${esc(s.status)}</p>
        <p><a href="${safeUrl(s.url)}" rel="noopener" target="_blank">Official page</a></p>
        <p class="meta">Last verified ${esc(s.lastVerified)}${s.note ? ` · ${esc(s.note)}` : ''}</p>
      </article>`;
  const likely = m.filter((s) => s.match !== 'no');
  const others = m.filter((s) => s.match === 'no');
  $('#sch-out').innerHTML = `
    <p class="hint">${counts.yes || 0} likely, ${counts.maybe || 0} to check, ${counts.no || 0} probably not for your profile. Change course area, state or year of study above to update this list.</p>
    <div class="schlist">${likely.map(card).join('') || '<p class="empty">No likely matches for this profile. Check the others below; rules change every year.</p>'}</div>
    ${others.length ? `<details class="more"><summary>Show ${others.length} that probably do not fit</summary><div class="schlist">${others.map(card).join('')}</div></details>` : ''}`;
}

function renderCompare(raw) {
  const rows = compareScenarios(raw);
  const max = Math.max(...rows.map((r) => r.cost), 1);
  const legend = `<ul class="legend" aria-label="Legend">${SERIES.map((s) => `<li><span class="sw" style="background:${s.cls}"></span>${s.label}</li>`).join('')}<li><span class="sw gap"></span>Still missing</li></ul>`;
  const bars = rows.map((r) => {
    const segs = SERIES.filter((s) => r.parts[s.key] > 0).map((s) =>
      `<span tabindex="0" data-tip="${esc(`${s.label}: ${money(r.parts[s.key])}`)}" aria-label="${esc(`${s.label} ${money(r.parts[s.key])}`)}" style="width:${(r.parts[s.key] / max) * 100}%;background:${s.cls}"></span>`).join('');
    const gap = r.gap > 0 ? `<span class="seg-gap" tabindex="0" data-tip="${esc(`Still missing: ${money(r.gap)}`)}" aria-label="${esc(`Still missing ${money(r.gap)}`)}" style="width:${(r.gap / max) * 100}%"></span>` : '';
    return `<div class="bar-row">
      <div class="bar-label"><span>${esc(r.label)}${r.available ? '' : ' <span class="na">(not for private schools)</span>'}</span>
        ${r.gap > 0 ? `<span class="gapv">${money(r.gap)} short</span>` : '<span class="okv">Fully covered</span>'}</div>
      <div class="bar">${segs}${gap}</div></div>`;
  }).join('');
  const table = rows.map((r) => `<tr><td>${esc(r.label)}</td>${SERIES.map((s) => `<td>${money(r.parts[s.key])}</td>`).join('')}<td class="${r.gap ? 'gap' : ''}">${r.gap ? money(r.gap) : '—'}</td><td>${money(r.loan)}</td></tr>`).join('');
  const best = rows.find((r) => r.gap === 0);
  $('#compare-out').innerHTML = `
    ${legend}
    <div class="bars">${bars}</div>
    <p class="verdict ${best ? '' : 'bad'}">${best
      ? `You are fully covered once you add <strong>${esc(best.label.replace('+ ', ''))}</strong>${best.loan ? `, which means owing NELFUND about ${money(best.loan)} after school` : ''}.`
      : `Even with every source you entered, you are ${money(rows[rows.length - 1].gap)} short. Options: apply for more scholarships, ask about paying fees in instalments, raise part-time income, or choose a lower-cost school.`}</p>
    <details><summary>Show as a table</summary>
      <div class="tablewrap" tabindex="0" role="region" aria-label="Compare options table"><table>
        <thead><tr><th scope="col">Option</th>${SERIES.map((s) => `<th scope="col">${s.label}</th>`).join('')}<th scope="col">Still missing</th><th scope="col">Loan to repay</th></tr></thead>
        <tbody>${table}</tbody></table></div>
    </details>`;
}

function renderFeeExamples() {
  const box = $('#fee-examples');
  if (!facts?.feeExamples?.length) { box.innerHTML = '<p>No examples loaded.</p>'; return; }
  box.innerHTML = `<strong>Example published charges (check your own school's schedule):</strong>
    <ul>${facts.feeExamples.map((f) => `<li>${esc(f.school)} (${esc(f.type)}, ${esc(f.session)}): ${esc(f.amount)}. ${esc(f.covers || '')} <a href="${safeUrl(f.url)}" rel="noopener" target="_blank">source</a></li>`).join('')}</ul>`;
}

function renderSources() {
  if (!facts) return;
  const list = [...(facts.sources || [])];
  for (const s of scholarships) list.push({ title: s.name, url: s.url, checked: s.lastVerified });
  $('#sources-out').innerHTML = `<p class="hint">Facts last checked ${esc(facts.lastVerified)}. If something here is out of date, the official page is right.</p>
    <ol>${list.map((s) => `<li>${esc(s.title)}: <a href="${safeUrl(s.url)}" rel="noopener" target="_blank">${esc(s.url)}</a>${s.checked ? ` (checked ${esc(s.checked)})` : ''}</li>`).join('')}</ol>`;
}

function update() {
  const raw = readForm();
  lastPlan = buildPlan(raw);
  renderPlan(lastPlan);
  renderNelfund(lastPlan, raw);
  renderScholarships(raw);
  renderCompare(raw);
}

// ---------- tooltip for bars ----------
const tip = document.createElement('div');
tip.className = 'tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip');
document.body.appendChild(tip);
function showTip(e) {
  const t = e.target.closest('[data-tip]');
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.dataset.tip; tip.hidden = false;
  const r = t.getBoundingClientRect();
  const x = e.clientX ?? r.left + r.width / 2;
  const y = e.clientY ?? r.top;
  tip.style.left = `${Math.min(window.innerWidth - 250, Math.max(8, x + 10))}px`;
  tip.style.top = `${Math.max(8, y - 40)}px`;
}
$('#compare-out').addEventListener('pointermove', showTip);
$('#compare-out').addEventListener('pointerleave', () => { tip.hidden = true; });
$('#compare-out').addEventListener('focusin', showTip);
$('#compare-out').addEventListener('focusout', () => { tip.hidden = true; });

// ---------- plan text / share ----------
function planText() {
  if (!lastPlan) return '';
  const t = lastPlan.totals;
  const lines = [
    'My FeesPath plan (estimate, not financial advice)',
    `School type: ${lastPlan.inputs.schoolType}, ${lastPlan.inputs.years} years`,
    `Total cost: ${money(t.cost)}`,
    `Scholarship: ${money(t.scholarship)}`,
    `NELFUND: ${money(t.nelfund)}`,
    `Family: ${money(t.family)}`,
    `Part-time work: ${money(t.partTime)}`,
    `From savings: ${money(t.savingsUsed)}`,
    `Funding gap: ${money(t.gap)}${t.firstGapSemester ? ` (starts semester ${t.firstGapSemester})` : ''}`,
    '',
    'Semester by semester:',
    ...lastPlan.semesters.map((s) => `Y${s.year} S${s.semester}: cost ${money(s.cost)}, gap ${money(s.gap)}`),
    '',
    'Check all figures on official sites. NELFUND: https://nelf.gov.ng',
  ];
  return lines.join('\n');
}

const status = (msg) => { $('#share-status').textContent = msg; };
async function copy(text, okMsg) {
  try { await navigator.clipboard.writeText(text); status(okMsg); }
  catch { window.prompt('Copy this:', text); }
}

$('#save-plan').addEventListener('click', () => {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(readForm())); status('Saved on this device only.'); }
  catch { status('Could not save: your browser blocked storage.'); }
});
$('#forget-plan').addEventListener('click', () => {
  try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
  status('Saved plan removed from this device.');
});
$('#print-plan').addEventListener('click', () => { if (!built) { update(); built = true; } window.print(); });
$('#share-plan').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#p=${encodePlan(readForm())}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'My FeesPath plan', url }); status('Shared.'); return; } catch { /* fall back to copy */ }
  }
  copy(url, 'Share link copied. Anyone with it can see your numbers.');
});
$('#copy-text').addEventListener('click', () => { if (!built) { update(); built = true; } copy(planText(), 'Plan copied as text.'); });

// ---------- AI helper ----------
function demoAnswer(q) {
  const t = lastPlan?.totals;
  const parts = ['Demo mode: the AI helper is not switched on for this site, so here is general guidance based on your numbers.'];
  if (!t) parts.push('Build your plan first so the answer can use your numbers.');
  else if (t.gap > 0) {
    parts.push(`Your gap is ${money(t.gap)}, starting in semester ${t.firstGapSemester}.`);
    if (nelfundApplies(lastPlan.inputs.schoolType) && !lastPlan.nelfundUsed) parts.push('1. Check NELFUND: as a public-institution student you may be able to have your institutional charges paid directly to your school.');
    parts.push('2. Apply to every scholarship marked as a match, and note their application windows.');
    parts.push('3. Ask your school bursary whether fees can be paid in instalments.');
    parts.push('4. Even a small monthly part-time income adds up; see the Compare section.');
  } else parts.push('Your plan is covered. Keep a buffer in savings and re-check fees each session, as schools can review charges.');
  parts.push('Always confirm rules and amounts on official sites.');
  return parts.join('\n');
}

$('#ask-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = e.target.elements.q.value.trim();
  if (!q) return;
  if (!built) { update(); built = true; }
  const out = $('#ask-out');
  const btn = e.target.querySelector('button');
  btn.disabled = true; out.innerHTML = '<p class="hint">Thinking…</p>';
  const t = lastPlan.totals;
  const summary = {
    schoolType: lastPlan.inputs.schoolType, years: lastPlan.inputs.years, totalCost: t.cost, gap: t.gap,
    firstGapSemester: t.firstGapSemester, nelfund: t.nelfund, scholarship: t.scholarship, family: t.family,
    partTime: t.partTime, savingsUsed: t.savingsUsed,
  };
  let answer = null; let demo = false;
  try {
    const res = await fetch('api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q, summary }) });
    if (res.ok) { const j = await res.json(); answer = j.answer; demo = Boolean(j.demo); }
  } catch { /* offline or no function: fall back */ }
  if (!answer || demo) answer = demoAnswer(q);
  out.innerHTML = `<div class="answer"></div><p class="hint">AI answers can be wrong. Check official sources.</p>`;
  $('.answer', out).textContent = answer;
  btn.disabled = false;
});

// ---------- wiring ----------
function populateStates() {
  const sel = $('#state-select');
  sel.insertAdjacentHTML('beforeend', STATES.map((s) => `<option>${s}</option>`).join(''));
}

let timer;
form.addEventListener('input', () => {
  if (form.elements.schoolType) syncSchoolType();
  if (!built) return;
  clearTimeout(timer); timer = setTimeout(update, 200);
});
form.addEventListener('submit', (e) => {
  e.preventDefault(); built = true; update();
  $('#plan').scrollIntoView();
  $('#plan-title').focus({ preventScroll: true });
});
form.addEventListener('reset', () => {
  setTimeout(() => { built = false; syncSchoolType(); applyUpkeepDefault(true); $('#plan-out').innerHTML = '<p class="empty">Fill in your details and press <em>Build my plan</em>.</p>'; }, 0);
});
$('#load-example').addEventListener('click', () => {
  writeForm({ ...EXAMPLE, nelfundUpkeepMonthly: facts?.nelfund?.upkeepMonthly ?? EXAMPLE.nelfundUpkeepMonthly });
  built = true; update();
});
$('#show-fee-examples').addEventListener('click', (e) => {
  const box = $('#fee-examples');
  box.hidden = !box.hidden;
  e.target.setAttribute('aria-expanded', String(!box.hidden));
  if (!box.hidden) renderFeeExamples();
});
$('#plan-title').tabIndex = -1;

function applyUpkeepDefault(force) {
  const el = form.elements.nelfundUpkeepMonthly;
  const v = facts?.nelfund?.upkeepMonthly;
  if (v && (force || !el.value)) el.value = v.toLocaleString('en-NG');
  $('#upkeep-hint').innerHTML = facts?.nelfund?.upkeepNote
    ? `${esc(facts.nelfund.upkeepNote)} <a href="${safeUrl(facts.nelfund.upkeepUrl)}" rel="noopener" target="_blank">source</a>`
    : '';
}

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function init() {
  populateStates();
  syncSchoolType();
  // Restore: share link first, then saved plan.
  const m = location.hash.match(/#p=([A-Za-z0-9_-]+)/);
  let restored = m ? decodePlan(m[1]) : null;
  if (!restored) { try { restored = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch { restored = null; } }
  try {
    [facts, scholarships] = await Promise.all([loadJson('data/facts.json'), loadJson('data/scholarships.json')]);
  } catch (err) {
    console.error(err);
    $('#nelfund-out').innerHTML = '<p class="empty">Could not load the facts file. Check your connection and reload.</p>';
  }
  applyUpkeepDefault(false);
  renderSources();
  if (restored) { writeForm(restored); built = true; update(); }
  else { renderNelfund(buildPlan({}), {}); renderScholarships({ courseArea: 'any' }); }
  initUs();
}

init();
