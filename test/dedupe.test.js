import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planImport } from '../src/dedupe.js';

const imp = (o) => ({ account: 'a1', date: '2026-12-05', amount: -4520, label: 'CB CARREFOUR', ...o });

test('reimport same file gives nothing fresh', () => {
  const existing = [{ id: 'x', source: 'import', ...imp() }];
  const r = planImport([imp()], existing, 'a1');
  assert.equal(r.fresh.length, 0);
  assert.equal(r.duplicates.length, 1);
});
test('manual within 3 days merges', () => {
  const existing = [{ id: 'm', source: 'manual', account: 'a1', date: '2026-12-03', amount: -4520, label: '' }];
  const r = planImport([imp()], existing, 'a1');
  assert.equal(r.merges.length, 1);
  assert.equal(r.merges[0].existing.id, 'm');
});
test('manual 4 days apart is fresh', () => {
  const existing = [{ id: 'm', source: 'manual', account: 'a1', date: '2026-12-01', amount: -4520 }];
  assert.equal(planImport([imp()], existing, 'a1').fresh.length, 1);
});
test('one manual op merges only once', () => {
  const existing = [{ id: 'm', source: 'manual', account: 'a1', date: '2026-12-05', amount: -4520 }];
  const r = planImport([imp(), imp({ label: 'AUTRE' })], existing, 'a1');
  assert.equal(r.merges.length, 1);
  assert.equal(r.fresh.length, 1);
});
test('other account not matched', () => {
  const existing = [{ id: 'x', source: 'import', ...imp(), account: 'a2' }];
  assert.equal(planImport([imp()], existing, 'a1').fresh.length, 1);
});
test('two identical lines within the same file are both kept', () => {
  const r = planImport([imp(), imp()], [], 'a1');
  assert.equal(r.fresh.length, 2);
});
