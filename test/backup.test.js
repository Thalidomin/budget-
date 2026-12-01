import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, validateBackup } from '../src/backup.js';

const data = { accounts: [{ id: 'a' }], categories: [], plans: [], operations: [], rules: [], meta: [] };
test('roundtrip', () => {
  const b = JSON.parse(JSON.stringify(buildBackup(data, new Date('2026-12-01T10:00:00Z'))));
  assert.equal(b.app, 'budget');
  assert.equal(b.version, 1);
  const v = validateBackup(b);
  assert.ok(v.ok);
  assert.deepEqual(v.data, data);
});
test('rejects foreign or broken files', () => {
  assert.equal(validateBackup({ app: 'autre' }).ok, false);
  assert.equal(validateBackup({ app: 'budget', version: 1, data: { ...data, operations: 'x' } }).ok, false);
  assert.equal(validateBackup(null).ok, false);
  assert.equal(validateBackup({ app: 'budget', version: 99, data }).ok, false);
});
