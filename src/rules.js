import { normalize } from './money.js';

const NOISE = new Set(['CB', 'PRLV', 'SEPA', 'VIR', 'VIREMENT', 'PRELEVEMENT', 'CARTE', 'FACTURE', 'INST', 'RECU', 'EMIS', 'PAIEMENT', 'RETRAIT', 'DAB']);

export function labelToPattern(label) {
  return normalize(label)
    .replace(/\bX\d+\b/g, ' ')
    .replace(/\b\d{1,2}[/.]\d{1,2}([/.]\d{2,4})?\b/g, ' ')
    .replace(/\d{3,}/g, ' ')
    .replace(/[^A-Z0-9 &'-]/g, ' ')
    .split(/\s+/).filter(w => w && !NOISE.has(w)).join(' ');
}

export function classify(label, rules, bankCategory, categories) {
  const L = normalize(label);
  let best = null;
  for (const r of rules) {
    const p = normalize(r.pattern);
    if (p && L.includes(p) && (!best || p.length > normalize(best.pattern).length)) best = r;
  }
  if (best) return best.categoryId;
  if (bankCategory) {
    const b = normalize(bankCategory);
    const c = categories.find(c => normalize(c.name) === b) || categories.find(c => (c.aliases || []).some(a => normalize(a) === b));
    if (c) return c.id;
  }
  return null;
}
