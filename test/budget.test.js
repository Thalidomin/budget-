import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFor, monthSummary } from '../src/budget.js';
import { defaultCategories } from '../src/defaults.js';

const cats = [
  { id: 'salaire', name: 'Salaire', type: 'revenu' },
  { id: 'loyer', name: 'Loyer', type: 'fixe' },
  { id: 'assur', name: 'Assurances', type: 'fixe' },
  { id: 'courses', name: 'Courses', type: 'variable' },
  { id: 'loisirs', name: 'Loisirs', type: 'variable' },
  { id: 'virement', name: 'Virement interne', type: 'virement' },
];

test('defaults include virement', () => {
  assert.ok(defaultCategories().some(c => c.id === 'virement'));
});
test('planFor copies most recent earlier plan', () => {
  const plans = [{ month: '2026-09', amounts: { a: 1 }, dueDays: {} }, { month: '2026-10', amounts: { a: 2 }, dueDays: {} }, { month: '2027-01', amounts: { a: 9 }, dueDays: {} }];
  const p = planFor('2026-12', plans);
  assert.equal(p.month, '2026-12');
  assert.equal(p.amounts.a, 2);
  assert.deepEqual(planFor('2020-01', plans).amounts, {});
});
test('monthSummary', () => {
  const plan = { month: '2026-12', amounts: { salaire: 245000, loyer: 85000, courses: 40000, loisirs: 10000 }, dueDays: { assur: 10 } };
  const ops = [
    { date: '2026-12-01', amount: 245000, categoryId: 'salaire' },
    { date: '2026-12-05', amount: -85000, categoryId: 'loyer' },
    { date: '2026-12-06', amount: -31000, categoryId: 'courses' },
    { date: '2026-12-07', amount: -13000, categoryId: 'loisirs' },
    { date: '2026-12-08', amount: -50000, categoryId: 'virement' },
    { date: '2026-11-30', amount: -99999, categoryId: 'courses' },
  ];
  const s = monthSummary('2026-12', cats, plan, ops);
  assert.equal(s.totals.forecast, 107000);
  assert.equal(s.totals.toLivePlanned, 110000);
  const row = id => s.rows.find(r => r.category.id === id);
  assert.equal(row('courses').actual, 31000);
  assert.equal(row('courses').remaining, 9000);
  assert.equal(row('loisirs').remaining, -3000);
  assert.equal(row('loyer').status, 'passé');
  assert.equal(row('assur').status, 'à venir');
  assert.ok(!s.rows.some(r => r.category.id === 'virement'));
  assert.equal(s.unclassified, 0);
});
test('unclassified counts in forecast', () => {
  const s = monthSummary('2026-12', cats, { amounts: { salaire: 1000 }, dueDays: {} }, [{ date: '2026-12-02', amount: -300, categoryId: null }]);
  assert.equal(s.unclassified, 300);
  assert.equal(s.totals.forecast, 700);
});

test('placement: possible de mettre de côté', () => {
  const c2 = [...cats, { id: 'placement', name: 'Placement', type: 'epargne' }];
  const plan = { amounts: { salaire: 245000, loyer: 85000, courses: 40000, loisirs: 10000, placement: 50000 }, dueDays: {} };
  const ops = [
    { date: '2026-12-01', amount: 245000, categoryId: 'salaire' },
    { date: '2026-12-07', amount: -13000, categoryId: 'loisirs' },
    { date: '2026-12-09', amount: -30000, categoryId: 'placement' },
  ];
  const s = monthSummary('2026-12', c2, plan, ops);
  const t = s.totals;
  assert.equal(t.savablePlanned, 110000);          // 2450 - 850 - 400 - 100
  assert.equal(t.toLivePlanned, 60000);            // après placement prévu
  assert.equal(t.savingsPlanned, 50000);
  assert.equal(t.savingsActual, 30000);
  assert.equal(t.savableForecast, 107000);         // 2450 - 850 - 400 - 130
  assert.equal(t.forecast, 57000);                 // après placement (max 500, 300)
  assert.equal(s.rows.find(r => r.category.id === 'placement').remaining, 20000);
});
test('defaults include placement and Épargne maps to it', async () => {
  const { classify } = await import('../src/rules.js');
  const all = defaultCategories();
  assert.ok(all.some(c => c.id === 'placement' && c.type === 'epargne'));
  assert.equal(classify('VIR LIVRET A', [], 'Épargne', all), 'placement');
});
