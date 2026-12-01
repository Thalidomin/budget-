import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labelToPattern, classify } from '../src/rules.js';

test('labelToPattern', () => {
  assert.equal(labelToPattern('CB CARREFOUR MARKET 12/11 CARTE X1234'), 'CARREFOUR MARKET');
  assert.equal(labelToPattern('PRLV SEPA Free Mobile 2026123456'), 'FREE MOBILE');
  assert.equal(labelToPattern('VIR SEPA Loyer décembre'), 'LOYER DECEMBRE');
});
const cats = [{ id: 'courses', name: 'Courses' }, { id: 'resto', name: 'Restaurants' }];
test('classify by longest rule', () => {
  const rules = [{ pattern: 'CARREFOUR', categoryId: 'resto' }, { pattern: 'CARREFOUR MARKET', categoryId: 'courses' }];
  assert.equal(classify('CB Carrefour Market 12/11', rules, null, cats), 'courses');
});
test('classify falls back to bank category then null', () => {
  assert.equal(classify('XYZ', [], 'restaurants', cats), 'resto');
  assert.equal(classify('XYZ', [], 'Autre', cats), null);
});
test('classify via default aliases', async () => {
  const { defaultCategories } = await import('../src/defaults.js');
  const all = defaultCategories();
  assert.equal(classify('CB LECLERC', [], 'Hypermarché', all), 'courses');
  assert.equal(classify('PRLV AGENCE', [], 'Loyer', all), 'logement');
  assert.equal(classify('X', [], 'Cinéma', all), 'loisirs');
});
