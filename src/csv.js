import { parseAmount, parseFrDate, normalize } from './money.js';

export function decodeBytes(bytes) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { text = new TextDecoder('windows-1252').decode(bytes); }
  return text.replace(/^﻿/, '');
}

function detectSeparator(line) {
  let semi = 0, comma = 0, inQ = false;
  for (const ch of line) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch === ';') semi++;
    else if (!inQ && ch === ',') comma++;
  }
  return semi >= comma && semi > 0 ? ';' : (comma > 0 ? ',' : ';');
}

export function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const sep = detectSeparator(text.split(/\r?\n/, 1)[0] || '');
  const rows = [];
  let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === sep) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

const CANDIDATES = {
  date: ['DATE DE COMPTABILISATION', 'DATE OPERATION', 'DATE'],
  label: ['LIBELLE OPERATION', 'LIBELLE SIMPLIFIE', 'LIBELLE', 'LABEL'],
  amount: ['MONTANT', 'AMOUNT'],
  debit: ['DEBIT'],
  credit: ['CREDIT'],
  category: ['SOUS CATEGORIE', 'CATEGORIE'],
};

export function detectColumns(header) {
  const names = header.map(h => normalize(h).replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim());
  const cols = {};
  for (const [key, cands] of Object.entries(CANDIDATES)) {
    for (const c of cands) {
      const idx = names.indexOf(c);
      if (idx >= 0) { cols[key] = idx; break; }
    }
  }
  if (cols.date == null || cols.label == null) return null;
  if (cols.amount == null && cols.debit == null && cols.credit == null) return null;
  return cols;
}

export function rowsToOperations(rows, cols) {
  const out = [];
  for (const r of rows) {
    const date = parseFrDate(r[cols.date]);
    if (!date) continue;
    let amount = null;
    if (cols.amount != null) amount = parseAmount(r[cols.amount]);
    if (amount == null && cols.debit != null) {
      const d = parseAmount(r[cols.debit]);
      if (d != null && d !== 0) amount = -Math.abs(d);
    }
    if (amount == null && cols.credit != null) {
      const c = parseAmount(r[cols.credit]);
      if (c != null) amount = Math.abs(c);
    }
    if (amount == null) continue;
    out.push({
      date, amount,
      label: (r[cols.label] || '').trim(),
      bankCategory: cols.category != null ? (r[cols.category] || '').trim() || null : null,
    });
  }
  return out;
}
