// Optional US-college planner using the public GradBuddy Plan API (no key needed, CORS open).
// Docs: https://uat.gradbuddy.io/developers  Spec: https://plan.gradbuddy.io/openapi.yaml
// Nothing is sent until the student presses the button.

const API = 'https://plan.gradbuddy.io';
const PARTNER = 'feespath';
const US_STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN',
  'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'];

const $ = (s) => document.querySelector(s);
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function opt(value, label) {
  const o = document.createElement('option');
  o.value = value; o.textContent = label;
  return o;
}

async function getJson(url, init) {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || body.message || `GradBuddy returned ${res.status}`);
  return body;
}

export function initUs() {
  const stateSel = $('#us-state');
  const collegeSel = $('#us-college');
  const majorSel = $('#us-major');
  const out = $('#us-out');
  if (!stateSel) return;
  stateSel.replaceChildren(opt('', 'Choose a state'), ...US_STATES.map((s) => opt(s, s)));

  stateSel.addEventListener('change', async () => {
    collegeSel.disabled = true; majorSel.disabled = true;
    majorSel.replaceChildren(opt('', 'Pick a college first'));
    if (!stateSel.value) { collegeSel.replaceChildren(opt('', 'Pick a state first')); return; }
    collegeSel.replaceChildren(opt('', 'Loading colleges…'));
    try {
      const list = await getJson(`${API}/v1/colleges?state=${encodeURIComponent(stateSel.value)}`);
      const bach = list.filter((c) => (c.degrees || []).includes('bachelors')).sort((a, b) => a.name.localeCompare(b.name));
      collegeSel.replaceChildren(opt('', `Choose a college (${bach.length})`), ...bach.map((c) => opt(c.unit_id, `${c.name}, ${c.city}`)));
      collegeSel.disabled = false;
    } catch (e) {
      collegeSel.replaceChildren(opt('', 'Could not load colleges'));
      out.textContent = `GradBuddy is unreachable right now (${e.message}). Try again later.`;
    }
  });

  collegeSel.addEventListener('change', async () => {
    majorSel.disabled = true;
    if (!collegeSel.value) return;
    majorSel.replaceChildren(opt('', 'Loading majors…'));
    try {
      const j = await getJson(`${API}/v1/colleges/${encodeURIComponent(collegeSel.value)}/majors?degree_type=bachelors&view=families`);
      const majors = (j.majors || []).filter((m) => m.offering !== 'not_offered');
      majorSel.replaceChildren(opt('', 'Choose a major'), ...majors.map((m) => opt(m.name, m.name)));
      majorSel.disabled = false;
    } catch (e) {
      majorSel.replaceChildren(opt('', 'Could not load majors'));
    }
  });

  $('#us-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const income = Number(String(e.target.elements.familyIncome.value).replace(/[^0-9.]/g, ''));
    if (!stateSel.value || !collegeSel.value || !majorSel.value || !Number.isFinite(income)) {
      out.textContent = 'Choose a state, college and major, and enter family income.';
      return;
    }
    const btn = e.target.querySelector('button');
    btn.disabled = true; out.textContent = 'Asking GradBuddy… (a plan can take a few seconds)';
    try {
      const j = await getJson(`${API}/v1/plan`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          partner: PARTNER,
          person: { college: collegeSel.value, major: majorSel.value, degree_type: 'bachelors', state: stateSel.value, family_income: income },
        }),
      });
      renderUs(out, j);
    } catch (err) {
      out.textContent = `No plan: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });
}

function renderUs(out, j) {
  const ex = j.explanation || {};
  const costs = j.defaults?.costs;
  const aid = j.defaults?.aid;
  const wrap = document.createElement('div');
  wrap.className = 'us-result';
  const add = (tag, text, cls) => { const el = document.createElement(tag); el.textContent = text; if (cls) el.className = cls; wrap.appendChild(el); return el; };
  add('h3', ex.title || 'GradBuddy plan');
  if (ex.lead) add('p', ex.lead);
  (ex.details || []).forEach((d) => add('p', d, 'hint'));
  if (costs) add('p', `Estimated first-year cost at ${j.context?.college_name || 'this college'}: ${usd.format(costs.total)} (tuition ${usd.format(costs.tuition)}, housing and food ${usd.format(costs.room_and_board)}, other ${usd.format(costs.other_expenses)}).`);
  if (aid?.grants != null) add('p', `Estimated grants per year: ${usd.format(aid.grants)}.`);
  if (j.link?.url && /^https:\/\//.test(j.link.url)) {
    const p = add('p', '');
    const a = document.createElement('a');
    a.href = j.link.url; a.target = '_blank'; a.rel = 'noopener'; a.className = 'btn';
    a.textContent = 'Open the full plan on GradBuddy';
    p.appendChild(a);
  }
  add('p', 'Plan and estimates by the GradBuddy Plan API. US federal loans are for US citizens and eligible non-citizens.', 'hint');
  out.replaceChildren(wrap);
}
