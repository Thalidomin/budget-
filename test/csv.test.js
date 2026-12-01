import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeBytes, parseCsv, detectColumns, rowsToOperations } from '../src/csv.js';

const BP = `Date de comptabilisation;Libelle simplifie;Libelle operation;Reference;Informations complementaires;Type operation;Categorie;Sous categorie;Debit;Credit;Date operation;Date de valeur;Pointage operation
03/12/2026;CARREFOUR MARKET;CB CARREFOUR MARKET 02/12;REF1;;Carte bancaire;Alimentation;Supermarché;-45,20;;02/12/2026;03/12/2026;0
01/12/2026;SALAIRE ACME;VIR SEPA SALAIRE ACME;REF2;;Virement reçu;Revenus;Salaires;;2 450,00;01/12/2026;01/12/2026;0
;;;;;;;;;;;;
`;

test('BP format', () => {
  const rows = parseCsv(BP);
  const cols = detectColumns(rows[0]);
  assert.ok(cols);
  const ops = rowsToOperations(rows.slice(1), cols);
  assert.equal(ops.length, 2);
  assert.deepEqual(ops[0], { date: '2026-12-03', amount: -4520, label: 'CB CARREFOUR MARKET 02/12', bankCategory: 'Supermarché' });
  assert.equal(ops[1].amount, 245000);
});
test('positive debit treated as expense', () => {
  const rows = parseCsv('Date;Libellé;Débit;Crédit\n01/12/2026;X;12,00;\n');
  const ops = rowsToOperations(rows.slice(1), detectColumns(rows[0]));
  assert.equal(ops[0].amount, -1200);
});
test('accented header, single amount, any order', () => {
  const rows = parseCsv('Libellé;Montant;Date\n"PRLV; EDF";-60,00;04/12/2026\n');
  const cols = detectColumns(rows[0]);
  assert.ok(cols);
  const ops = rowsToOperations(rows.slice(1), cols);
  assert.equal(ops[0].label, 'PRLV; EDF');
  assert.equal(ops[0].amount, -6000);
});
test('unknown header', () => {
  assert.equal(detectColumns(['foo', 'bar']), null);
});
test('decodeBytes', () => {
  assert.equal(decodeBytes(new Uint8Array([0x63, 0x61, 0x66, 0xe9])), 'café');
  assert.equal(decodeBytes(new Uint8Array([0xef, 0xbb, 0xbf, 0x63, 0xc3, 0xa9])), 'cé');
});
test('comma separator', () => {
  const rows = parseCsv('Date,Label,Amount\n2026-12-01,"A, B",-3.5\n');
  assert.deepEqual(rows[1], ['2026-12-01', 'A, B', '-3.5']);
});
