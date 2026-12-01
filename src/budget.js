import { monthOf } from './money.js';

export function planFor(month, plans) {
  const exact = plans.find(p => p.month === month);
  if (exact) return exact;
  const prev = plans.filter(p => p.month < month).sort((a, b) => b.month.localeCompare(a.month))[0];
  return {
    month,
    amounts: { ...(prev?.amounts || {}) },
    dueDays: { ...(prev?.dueDays || {}) },
    copiedFrom: prev?.month || null,
  };
}

export function monthSummary(month, categories, plan, operations) {
  const byId = new Map(categories.map(c => [c.id, c]));
  const sums = new Map();
  const counts = new Map();
  let unclassifiedNet = 0;
  for (const op of operations) {
    if (monthOf(op.date) !== month) continue;
    const c = op.categoryId ? byId.get(op.categoryId) : null;
    if (c?.type === 'virement') continue;
    if (!c) { unclassifiedNet += op.amount; continue; }
    sums.set(c.id, (sums.get(c.id) || 0) + op.amount);
    counts.set(c.id, (counts.get(c.id) || 0) + 1);
  }
  const t = { incomePlanned: 0, incomeActual: 0, fixedPlanned: 0, fixedActual: 0, variablePlanned: 0, variableActual: 0, savingsPlanned: 0, savingsActual: 0, savablePlanned: 0, toLivePlanned: 0, savableForecast: 0, forecast: 0 };
  let savingsWorst = 0;
  const rows = [];
  for (const c of categories) {
    if (!['revenu', 'fixe', 'variable', 'epargne'].includes(c.type)) continue;
    const planned = plan?.amounts?.[c.id] || 0;
    const net = sums.get(c.id) || 0;
    const actual = c.type === 'revenu' ? net : -net;
    const row = { category: c, planned, actual, remaining: planned - actual, count: counts.get(c.id) || 0 };
    if (c.type === 'fixe') {
      row.status = row.count > 0 ? 'passé' : 'à venir';
      row.dueDay = plan?.dueDays?.[c.id] || null;
    }
    rows.push(row);
    const worst = Math.max(planned, actual);
    if (c.type === 'revenu') { t.incomePlanned += planned; t.incomeActual += actual; t.forecast += worst; }
    else if (c.type === 'epargne') { t.savingsPlanned += planned; t.savingsActual += actual; savingsWorst += worst; }
    else {
      t.forecast -= worst;
      if (c.type === 'fixe') { t.fixedPlanned += planned; t.fixedActual += actual; }
      else { t.variablePlanned += planned; t.variableActual += actual; }
    }
  }
  // « Possible de mettre de côté » = ce qui reste avant placement ; forecast = après placement.
  t.savablePlanned = t.incomePlanned - t.fixedPlanned - t.variablePlanned;
  t.toLivePlanned = t.savablePlanned - t.savingsPlanned;
  t.forecast += unclassifiedNet;
  t.savableForecast = t.forecast;
  t.forecast -= savingsWorst;
  return { rows, totals: t, unclassified: 0 - unclassifiedNet };
}
