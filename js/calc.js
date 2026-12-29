// FeesPath calculation engine.
// Pure functions only: no DOM, no network, no storage. Tested with `node --test`.
// All money values are whole Naira (NGN). Nothing here is financial advice.

export const SEMESTERS_PER_YEAR = 2;
export const MONTHS_PER_SEMESTER = 6;

/** Coerce user input to a finite, non-negative number (blank/invalid -> 0). */
export function num(value) {
  if (typeof value === 'string') value = value.replace(/[,\s₦]/g, '');
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Round to whole Naira. */
export const naira = (n) => Math.round(n);

/**
 * Normalise raw form values into a complete, safe input object.
 * Percent fields are entered as percentages (e.g. 10 for 10%).
 */
export function normaliseInputs(raw = {}) {
  const years = Math.min(7, Math.max(1, Math.round(num(raw.years) || 4)));
  const schoolType = ['federal', 'state', 'private'].includes(raw.schoolType) ? raw.schoolType : 'federal';
  return {
    schoolType,
    years,
    annualFees: num(raw.annualFees),            // institutional charges per session
    annualLiving: num(raw.annualLiving),        // rent, feeding, books, transport per session
    feeGrowthPct: Math.min(100, num(raw.feeGrowthPct)),
    familyPerYear: num(raw.familyPerYear),
    savings: num(raw.savings),
    partTimeMonthly: num(raw.partTimeMonthly),
    scholarshipPerYear: num(raw.scholarshipPerYear),
    useNelfund: Boolean(raw.useNelfund),
    nelfundUpkeepMonthly: num(raw.nelfundUpkeepMonthly),
    nelfundCoversFees: raw.nelfundCoversFees === undefined ? true : Boolean(raw.nelfundCoversFees),
  };
}

/**
 * Whether NELFUND can be part of the plan for this school type.
 * Under the Student Loans (Access to Higher Education) Act 2024 the loan is for
 * students of public tertiary institutions, so private-university students are excluded.
 */
export function nelfundApplies(schoolType) {
  return schoolType === 'federal' || schoolType === 'state';
}

/**
 * Build a semester-by-semester funding plan.
 *
 * Order each semester draws money in:
 *   1. scholarship  2. NELFUND (fees paid to school + upkeep)  3. family  4. part-time work
 *   5. savings (only to cover what is still missing)
 * Any surplus from family/part-time is added to savings and carried forward.
 *
 * @returns {{ semesters: Array, totals: object, inputs: object }}
 */
export function buildPlan(raw) {
  const inp = normaliseInputs(raw);
  const nelfundOn = inp.useNelfund && nelfundApplies(inp.schoolType);
  const count = inp.years * SEMESTERS_PER_YEAR;
  let savingsLeft = inp.savings;
  const semesters = [];
  const totals = {
    cost: 0, fees: 0, living: 0, scholarship: 0, nelfundFees: 0, nelfundUpkeep: 0, nelfund: 0,
    family: 0, partTime: 0, savingsUsed: 0, gap: 0, surplusSaved: 0,
  };

  for (let i = 0; i < count; i++) {
    const yearIndex = Math.floor(i / SEMESTERS_PER_YEAR);
    const growth = Math.pow(1 + inp.feeGrowthPct / 100, yearIndex);
    const fees = (inp.annualFees * growth) / SEMESTERS_PER_YEAR;
    const living = (inp.annualLiving * growth) / SEMESTERS_PER_YEAR;
    const cost = fees + living;

    let remainingFees = fees;
    let remainingLiving = living;

    // 1. Scholarship: applied to fees first, then living costs.
    const scholarshipIn = inp.scholarshipPerYear / SEMESTERS_PER_YEAR;
    let scholarshipUsed = Math.min(scholarshipIn, remainingFees + remainingLiving);
    const schToFees = Math.min(scholarshipUsed, remainingFees);
    remainingFees -= schToFees;
    remainingLiving -= scholarshipUsed - schToFees;

    // 2. NELFUND: institutional charges paid directly to the school, plus upkeep to the student.
    let nelfundFees = 0;
    let nelfundUpkeep = 0;
    if (nelfundOn) {
      if (inp.nelfundCoversFees) { nelfundFees = remainingFees; remainingFees = 0; }
      nelfundUpkeep = Math.min(inp.nelfundUpkeepMonthly * MONTHS_PER_SEMESTER, remainingLiving);
      remainingLiving -= nelfundUpkeep;
    }

    let need = remainingFees + remainingLiving;

    // 3 + 4. Family and part-time income for this semester.
    const familyIn = inp.familyPerYear / SEMESTERS_PER_YEAR;
    const partIn = inp.partTimeMonthly * MONTHS_PER_SEMESTER;
    const familyUsed = Math.min(familyIn, need); need -= familyUsed;
    const partUsed = Math.min(partIn, need); need -= partUsed;
    const surplus = (familyIn - familyUsed) + (partIn - partUsed);
    savingsLeft += surplus;

    // 5. Savings cover whatever is still missing.
    const savingsUsed = Math.min(savingsLeft, need);
    savingsLeft -= savingsUsed;
    need -= savingsUsed;

    const row = {
      index: i + 1,
      year: yearIndex + 1,
      semester: (i % SEMESTERS_PER_YEAR) + 1,
      fees: naira(fees),
      living: naira(living),
      cost: naira(cost),
      scholarship: naira(scholarshipUsed),
      nelfundFees: naira(nelfundFees),
      nelfundUpkeep: naira(nelfundUpkeep),
      family: naira(familyUsed),
      partTime: naira(partUsed),
      savingsUsed: naira(savingsUsed),
      surplusSaved: naira(surplus),
      gap: naira(need),
      savingsLeft: naira(savingsLeft),
    };
    semesters.push(row);

    totals.cost += cost; totals.fees += fees; totals.living += living;
    totals.scholarship += scholarshipUsed; totals.nelfundFees += nelfundFees; totals.nelfundUpkeep += nelfundUpkeep;
    totals.family += familyUsed; totals.partTime += partUsed; totals.savingsUsed += savingsUsed;
    totals.gap += need; totals.surplusSaved += surplus;
  }
  totals.nelfund = totals.nelfundFees + totals.nelfundUpkeep;
  for (const k of Object.keys(totals)) totals[k] = naira(totals[k]);
  totals.savingsLeft = naira(savingsLeft);
  totals.firstGapSemester = (semesters.find((s) => s.gap > 0) || {}).index || null;
  return { semesters, totals, inputs: inp, nelfundUsed: nelfundOn };
}

/**
 * Estimate NELFUND repayment. This is an ESTIMATE, not the Fund's own schedule.
 * Assumptions (stated in the UI):
 *  - No interest (NELFUND's FAQ says "Zero interest on the loan"; the 2024 Act itself
 *    refers to repaying "the loan and all charges", so check the official site).
 *  - Repayment starts 2 years after NYSC; NYSC is assumed to take 1 year,
 *    so first repayment is ~36 months after graduation.
 *  - Employed: 10% of monthly salary is deducted (NELFUND FAQ; the Act says "not exceeding 10%
 *    of gross income", so 10% is the maximum and gives the shortest repayment time).
 *  - Salary grows by `salaryGrowthPct` once a year.
 *
 * @param {{principal:number, monthlySalary:number, salaryGrowthPct?:number, sharePct?:number,
 *          nyscMonths?:number, graceMonths?:number, maxYears?:number}} o
 */
export function estimateRepayment(o) {
  const principal = num(o.principal);
  const salary0 = num(o.monthlySalary);
  const growth = num(o.salaryGrowthPct) / 100;
  const share = (o.sharePct === undefined ? 10 : num(o.sharePct)) / 100;
  const nyscMonths = o.nyscMonths === undefined ? 12 : num(o.nyscMonths);
  const graceMonths = o.graceMonths === undefined ? 24 : num(o.graceMonths);
  const maxMonths = (o.maxYears === undefined ? 40 : num(o.maxYears)) * 12;
  const startsAfterGradMonths = nyscMonths + graceMonths;

  if (principal === 0) {
    return { principal: 0, months: 0, years: 0, firstPayment: 0, totalPaid: 0, startsAfterGradMonths, paidOff: true, schedule: [] };
  }
  if (salary0 === 0 || share === 0) {
    return { principal, months: null, years: null, firstPayment: 0, totalPaid: 0, startsAfterGradMonths, paidOff: false, schedule: [] };
  }

  let balance = principal;
  let month = 0;
  let totalPaid = 0;
  const schedule = []; // yearly summary
  let yearPaid = 0;
  while (balance > 0.5 && month < maxMonths) {
    const salary = salary0 * Math.pow(1 + growth, Math.floor(month / 12));
    const pay = Math.min(balance, salary * share);
    balance -= pay; totalPaid += pay; yearPaid += pay; month++;
    if (month % 12 === 0 || balance <= 0.5) {
      schedule.push({ year: Math.ceil(month / 12), paid: naira(yearPaid), balance: naira(Math.max(0, balance)) });
      yearPaid = 0;
    }
  }
  return {
    principal: naira(principal),
    months: balance <= 0.5 ? month : null,
    years: balance <= 0.5 ? Math.round((month / 12) * 10) / 10 : null,
    firstPayment: naira(Math.min(principal, salary0 * share)),
    totalPaid: naira(totalPaid),
    startsAfterGradMonths,
    paidOff: balance <= 0.5,
    schedule,
  };
}

/** The five "compare options" scenarios: what happens to the gap as each source is added. */
export function compareScenarios(raw) {
  const base = normaliseInputs(raw);
  const off = { familyPerYear: 0, savings: 0, partTimeMonthly: 0, scholarshipPerYear: 0, useNelfund: false };
  const steps = [
    { id: 'family', label: 'Family only', on: { familyPerYear: base.familyPerYear } },
    { id: 'savings', label: '+ Savings', on: { savings: base.savings } },
    { id: 'partTime', label: '+ Part-time work', on: { partTimeMonthly: base.partTimeMonthly } },
    { id: 'nelfund', label: '+ NELFUND loan', on: { useNelfund: true } },
    { id: 'scholarship', label: '+ Scholarship', on: { scholarshipPerYear: base.scholarshipPerYear } },
  ];
  let acc = { ...base, ...off };
  return steps.map((s) => {
    acc = { ...acc, ...s.on };
    const { totals, nelfundUsed } = buildPlan(acc);
    return {
      id: s.id,
      label: s.label,
      available: s.id !== 'nelfund' || nelfundApplies(base.schoolType),
      cost: totals.cost,
      gap: totals.gap,
      covered: totals.cost - totals.gap,
      parts: {
        family: totals.family,
        savings: totals.savingsUsed,
        partTime: totals.partTime,
        nelfund: nelfundUsed ? totals.nelfund : 0,
        scholarship: totals.scholarship,
      },
      loan: nelfundUsed ? totals.nelfund : 0,
    };
  });
}

/**
 * Match scholarships from the sourced list against a student profile.
 * Every entry keeps its official link; we only filter, never invent eligibility.
 */
export function matchScholarships(list, profile = {}) {
  const course = (profile.courseArea || 'any').toLowerCase();
  const state = (profile.state || '').toLowerCase();
  const schoolType = profile.schoolType || 'federal';
  const year = num(profile.yearOfStudy) || 1;
  return list
    .map((s) => {
      const e = s.eligibility || {};
      const reasons = [];
      let ok = true;
      if (e.schoolTypes && !e.schoolTypes.includes(schoolType)) { ok = false; reasons.push('school type'); }
      if (e.courses && !e.courses.includes('any') && course !== 'any' && !e.courses.includes(course)) { ok = false; reasons.push('course area'); }
      if (e.states && e.states.length && state && !e.states.map((x) => x.toLowerCase()).includes(state)) { ok = false; reasons.push('state of origin'); }
      if (e.minYear && year < e.minYear) { ok = false; reasons.push(`from year ${e.minYear}`); }
      if (e.maxYear && year > e.maxYear) { ok = false; reasons.push(e.minYear === e.maxYear ? `year ${e.maxYear} only` : `up to year ${e.maxYear}`); }
      const unsure = !state && e.states && e.states.length > 0;
      return { ...s, match: ok ? (unsure ? 'maybe' : 'yes') : 'no', reasons };
    })
    .sort((a, b) => ({ yes: 0, maybe: 1, no: 2 }[a.match] - { yes: 0, maybe: 1, no: 2 }[b.match]));
}

/** Encode/decode a plan for a shareable URL fragment (stays client-side; no server sees it). */
export function encodePlan(obj) {
  const json = JSON.stringify(obj);
  const b64 = typeof btoa === 'function'
    ? btoa(unescape(encodeURIComponent(json)))
    : Buffer.from(json, 'utf8').toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePlan(str) {
  try {
    let b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const json = typeof atob === 'function'
      ? decodeURIComponent(escape(atob(b64)))
      : Buffer.from(b64, 'base64').toString('utf8');
    const obj = JSON.parse(json);
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : null;
  } catch {
    return null;
  }
}
