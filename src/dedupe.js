import { normalize, daysBetween } from './money.js';

export const importKey = (op) => `${op.account}|${op.date}|${op.amount}|${normalize(op.label)}`;

export function planImport(incoming, existing, accountId) {
  const keys = new Set(existing.filter(o => o.source === 'import').map(importKey));
  const manual = existing.filter(o => o.source === 'manual' && o.account === accountId && !o.mergedImportKey);
  const used = new Set();
  const fresh = [], duplicates = [], merges = [];
  for (const raw of incoming) {
    const op = { ...raw, account: accountId };
    if (keys.has(importKey(op))) { duplicates.push(op); continue; }
    const m = manual.find(e => !used.has(e.id) && e.amount === op.amount && daysBetween(e.date, op.date) <= 3);
    if (m) { used.add(m.id); merges.push({ incoming: op, existing: m }); continue; }
    fresh.push(op);
  }
  return { fresh, duplicates, merges };
}
