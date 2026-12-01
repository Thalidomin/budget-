import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, formatEuros, parseFrDate, monthOf, addMonths, daysBetween } from '../src/money.js';

test('parseAmount', () => {
  assert.equal(parseAmount('1 234,56'), 123456);
  assert.equal(parseAmount('-12,5'), -1250);
  assert.equal(parseAmount(' 1 000,00'), 100000);
  assert.equal(parseAmount('+3'), 300);
  assert.equal(parseAmount('12.34'), 1234);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount(undefined), null);
});
test('formatEuros', () => {
  assert.match(formatEuros(-123456), /^-1\s234,56\s€$/);
  assert.match(formatEuros(5), /^0,05\s€$/);
});
test('dates', () => {
  assert.equal(parseFrDate('05/12/2026'), '2026-12-05');
  assert.equal(parseFrDate('2026-12-05'), '2026-12-05');
  assert.equal(parseFrDate('5/1/26'), '2026-01-05');
  assert.equal(parseFrDate('32/01/2026'), null);
  assert.equal(parseFrDate(''), null);
  assert.equal(monthOf('2026-12-05'), '2026-12');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(daysBetween('2026-12-01', '2026-12-04'), 3);
  assert.equal(daysBetween('2026-12-04', '2026-12-01'), 3);
});
