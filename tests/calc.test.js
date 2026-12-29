import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  num, normaliseInputs, nelfundApplies, buildPlan, estimateRepayment,
  compareScenarios, matchScholarships, encodePlan, decodePlan,
} from '../js/calc.js';

test('num() cleans user input', () => {
  assert.equal(num('150,000'), 150000);
  assert.equal(num('₦ 20 000'), 20000);
  assert.equal(num(''), 0);
  assert.equal(num('abc'), 0);
  assert.equal(num(-5), 0);
  assert.equal(num(undefined), 0);
});

test('normaliseInputs clamps years and school type', () => {
  assert.equal(normaliseInputs({ years: 0 }).years, 4); // blank -> default 4
  assert.equal(normaliseInputs({ years: 12 }).years, 7);
  assert.equal(normaliseInputs({ schoolType: 'nonsense' }).schoolType, 'federal');
  assert.equal(normaliseInputs({}).nelfundCoversFees, true);
});

test('NELFUND only applies to public (federal/state) institutions', () => {
  assert.equal(nelfundApplies('federal'), true);
  assert.equal(nelfundApplies('state'), true);
  assert.equal(nelfundApplies('private'), false);
});

test('plan has two semesters per year and halves annual costs', () => {
  const p = buildPlan({ years: 4, annualFees: 200000, annualLiving: 400000 });
  assert.equal(p.semesters.length, 8);
  assert.equal(p.semesters[0].fees, 100000);
  assert.equal(p.semesters[0].living, 200000);
  assert.equal(p.totals.cost, 2400000);
  assert.equal(p.totals.gap, 2400000); // no funding at all
  assert.equal(p.totals.firstGapSemester, 1);
});

test('family + part-time fully cover cost and surplus goes to savings', () => {
  const p = buildPlan({ years: 1, annualFees: 100000, annualLiving: 100000, familyPerYear: 200000, partTimeMonthly: 10000 });
  assert.equal(p.totals.gap, 0);
  assert.equal(p.totals.family, 200000);
  assert.equal(p.totals.partTime, 0);
  assert.equal(p.totals.savingsLeft, 120000); // 2 semesters x 6 months x 10,000 unused
});

test('savings are drawn down only when needed and gap appears once exhausted', () => {
  const p = buildPlan({ years: 2, annualFees: 0, annualLiving: 200000, savings: 250000 });
  // 4 semesters x 100,000 = 400,000 cost; savings 250,000 -> gap 150,000
  assert.equal(p.totals.savingsUsed, 250000);
  assert.equal(p.totals.gap, 150000);
  assert.equal(p.semesters[2].gap, 50000);
  assert.equal(p.totals.firstGapSemester, 3);
});

test('NELFUND pays institutional charges and capped upkeep for public schools', () => {
  const p = buildPlan({
    schoolType: 'federal', years: 1, annualFees: 150000, annualLiving: 300000,
    useNelfund: true, nelfundUpkeepMonthly: 20000,
  });
  // fees fully covered: 150,000; upkeep 20,000 x 12 = 240,000 (living is 300,000)
  assert.equal(p.totals.nelfundFees, 150000);
  assert.equal(p.totals.nelfundUpkeep, 240000);
  assert.equal(p.totals.nelfund, 390000);
  assert.equal(p.totals.gap, 60000);
  assert.equal(p.nelfundUsed, true);
});

test('NELFUND is ignored for private universities even if toggled on', () => {
  const p = buildPlan({ schoolType: 'private', years: 1, annualFees: 1000000, useNelfund: true, nelfundUpkeepMonthly: 20000 });
  assert.equal(p.totals.nelfund, 0);
  assert.equal(p.nelfundUsed, false);
  assert.equal(p.totals.gap, 1000000);
});

test('scholarship is applied before NELFUND so the loan is smaller', () => {
  const p = buildPlan({ years: 1, annualFees: 200000, annualLiving: 0, scholarshipPerYear: 150000, useNelfund: true });
  assert.equal(p.totals.scholarship, 150000);
  assert.equal(p.totals.nelfundFees, 50000);
  assert.equal(p.totals.gap, 0);
});

test('fee growth compounds per academic year, not per semester', () => {
  const p = buildPlan({ years: 2, annualFees: 100000, feeGrowthPct: 10 });
  assert.equal(p.semesters[0].fees, 50000);
  assert.equal(p.semesters[1].fees, 50000);
  assert.equal(p.semesters[2].fees, 55000);
  assert.equal(p.totals.cost, 210000);
});

test('repayment estimate: 10% of salary, interest-free, starts 36 months after graduation', () => {
  const r = estimateRepayment({ principal: 600000, monthlySalary: 100000 });
  assert.equal(r.firstPayment, 10000);
  assert.equal(r.months, 60);
  assert.equal(r.years, 5);
  assert.equal(r.totalPaid, 600000); // no interest
  assert.equal(r.startsAfterGradMonths, 36);
  assert.equal(r.paidOff, true);
});

test('repayment estimate with salary growth is shorter', () => {
  const flat = estimateRepayment({ principal: 1200000, monthlySalary: 100000 });
  const grow = estimateRepayment({ principal: 1200000, monthlySalary: 100000, salaryGrowthPct: 10 });
  assert.ok(grow.months < flat.months);
  assert.equal(grow.totalPaid, 1200000);
});

test('repayment estimate handles zero salary and zero principal', () => {
  assert.equal(estimateRepayment({ principal: 500000, monthlySalary: 0 }).paidOff, false);
  assert.equal(estimateRepayment({ principal: 500000, monthlySalary: 0 }).months, null);
  assert.equal(estimateRepayment({ principal: 0, monthlySalary: 50000 }).months, 0);
});

test('compareScenarios: gap never grows as sources are added', () => {
  const rows = compareScenarios({
    schoolType: 'state', years: 4, annualFees: 250000, annualLiving: 500000,
    familyPerYear: 300000, savings: 200000, partTimeMonthly: 15000, scholarshipPerYear: 100000,
    nelfundUpkeepMonthly: 20000,
  });
  assert.equal(rows.length, 5);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].gap <= rows[i - 1].gap, `${rows[i].label} should not increase gap`);
  assert.ok(rows[3].loan > 0);
  rows.forEach((r) => assert.equal(r.covered + r.gap, r.cost));
});

test('compareScenarios marks NELFUND unavailable for private schools', () => {
  const rows = compareScenarios({ schoolType: 'private', annualFees: 1000000 });
  const n = rows.find((r) => r.id === 'nelfund');
  assert.equal(n.available, false);
  assert.equal(n.loan, 0);
});

test('matchScholarships filters by course, state and school type', () => {
  const list = [
    { id: 'a', eligibility: { courses: ['engineering', 'geosciences'], schoolTypes: ['federal', 'state'] } },
    { id: 'b', eligibility: { courses: ['any'], states: ['Lagos'] } },
    { id: 'c', eligibility: { courses: ['any'] } },
    { id: 'd', eligibility: { courses: ['any'], minYear: 2 } },
  ];
  const m = matchScholarships(list, { courseArea: 'medicine', state: 'Ondo', schoolType: 'private', yearOfStudy: 1 });
  const byId = Object.fromEntries(m.map((x) => [x.id, x]));
  assert.equal(byId.a.match, 'no');
  assert.deepEqual(byId.a.reasons, ['school type', 'course area']);
  assert.equal(byId.b.match, 'no');
  assert.equal(byId.c.match, 'yes');
  assert.equal(byId.d.match, 'no');
  assert.equal(m[0].id, 'c'); // matches sorted first
  const yr = matchScholarships([{ id: 'e', eligibility: { minYear: 3, maxYear: 3 } }], { yearOfStudy: 2 });
  assert.equal(yr[0].match, 'no');
  assert.deepEqual(yr[0].reasons, ['from year 3']);
  assert.equal(matchScholarships([{ id: 'f', eligibility: { minYear: 1, maxYear: 1 } }], { yearOfStudy: 2 })[0].reasons[0], 'year 1 only');
  const noState = matchScholarships(list, { courseArea: 'any' });
  assert.equal(noState.find((x) => x.id === 'b').match, 'maybe');
});

test('encodePlan/decodePlan round-trip, and junk decodes to null', () => {
  const obj = { schoolType: 'federal', annualFees: 123456, note: 'Ọ̀yọ́ ₦' };
  assert.deepEqual(decodePlan(encodePlan(obj)), obj);
  assert.equal(decodePlan('%%%not-base64'), null);
  assert.equal(decodePlan(encodePlan([1, 2])), null);
});
