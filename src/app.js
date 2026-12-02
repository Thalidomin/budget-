import * as db from './db.js';
import { formatEuros, parseAmount, todayIso, monthOf, addMonths, daysBetween } from './money.js';
import { decodeBytes, parseCsv, detectColumns, rowsToOperations } from './csv.js';
import { planImport } from './dedupe.js';
import { labelToPattern, classify } from './rules.js';
import { planFor, monthSummary } from './budget.js';
import { defaultCategories } from './defaults.js';
import { buildBackup, validateBackup } from './backup.js';

// ---------- utilitaires ----------
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const monthLabel = (m) => { const [y, mm] = m.split('-'); const s = `${MONTHS[+mm - 1]} ${y}`; return s[0].toUpperCase() + s.slice(1); };
const dayLabel = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
const euroInput = (cents) => cents ? (cents / 100).toFixed(2).replace('.', ',').replace(/,00$/, '') : '';
const TYPES = { revenu: 'Revenus', fixe: 'Charges fixes', variable: 'Dépenses variables', epargne: 'Placement', virement: 'Virements internes' };

// ---------- état ----------
const state = {
  accounts: [], categories: [], plans: [], operations: [], rules: [], meta: {},
  month: monthOf(todayIso()), tab: 'mois', filter: { cat: 'all', account: 'all' },
};

async function load() {
  for (const s of ['accounts', 'categories', 'plans', 'operations', 'rules']) state[s] = await db.getAll(s);
  state.categories.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  state.meta = Object.fromEntries((await db.getAll('meta')).map(m => [m.key, m.value]));
}

const keyOf = (store) => (store === 'plans' ? 'month' : 'id');
async function save(store, obj) {
  await db.put(store, obj);
  upsertLocal(store, obj);
}
function upsertLocal(store, obj) {
  const k = keyOf(store);
  const i = state[store].findIndex(x => x[k] === obj[k]);
  if (i >= 0) state[store][i] = obj; else state[store].push(obj);
}
async function saveMany(store, objs) {
  if (!objs.length) return;
  await db.putMany(store, objs);
  objs.forEach(o => upsertLocal(store, o));
}
async function remove(store, key) {
  await db.del(store, key);
  state[store] = state[store].filter(x => x[keyOf(store)] !== key);
}
async function setMeta(key, value) {
  await db.put('meta', { key, value });
  state.meta[key] = value;
}
const cat = (id) => state.categories.find(c => c.id === id);
const account = (id) => state.accounts.find(a => a.id === id);

function currentPlan() {
  const p = planFor(state.month, state.plans);
  if (p.copiedFrom) {
    const { copiedFrom, ...plan } = p;
    save('plans', plan);
    return plan;
  }
  return p;
}

// ---------- interface commune ----------
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 3200);
}

function openSheet(html, onMount) {
  const d = $('#sheet');
  d.innerHTML = `<div class="grabber"></div><div class="sheet-body">${html}</div>`;
  if (!d.open) d.showModal();
  onMount?.(d);
}
const closeSheet = () => $('#sheet').close();

const ICONS = {
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
};
const plusBtn = `<button class="nav-btn plus" data-action="new-op" aria-label="Ajouter une opération">${ICONS.plus}</button>`;

function navBar(title, withMonth = true) {
  const isCurrent = state.month === monthOf(todayIso());
  return `<header class="navbar">
    <div class="nav-actions">
      ${withMonth ? `<button class="nav-btn" data-action="month" data-delta="-1" aria-label="Mois précédent">${ICONS.left}</button>
      <button class="nav-btn" data-action="month" data-delta="1" aria-label="Mois suivant">${ICONS.right}</button>
      ${isCurrent ? '' : '<button class="nav-text" data-action="today">Aujourd\u2019hui</button>'}` : ''}
      <span class="spacer"></span>
      ${plusBtn}
    </div>
    <h1 class="large-title">${title}</h1>
  </header>`;
}
const monthNav = () => navBar(monthLabel(state.month));

function render() {
  document.querySelectorAll('.tabbar [data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  const view = $('#view');
  view.innerHTML = { mois: renderMois, operations: renderOperations, cadre: renderCadre, reglages: renderReglages }[state.tab]();
  if (state.tab === 'cadre') mountCadre();
}

// ---------- écran Mois ----------
function backupReminder() {
  if (!state.operations.length) return '';
  const last = state.meta.lastBackup;
  if (last && daysBetween(last, todayIso()) <= 30) return '';
  return `<div class="banner">
    <span>${last ? `Dernière sauvegarde le ${shortDate(last)}/${last.slice(0, 4)}.` : 'Aucune sauvegarde pour l’instant.'} Pensez à sauvegarder vos données.</span>
    <button class="btn small" data-action="export">Sauvegarder</button>
  </div>`;
}

function bar(actual, planned, kind) {
  const ratio = planned > 0 ? Math.min(actual / planned, 1) : (actual > 0 ? 1 : 0);
  const over = (kind === 'fixe' || kind === 'variable') && actual > planned;
  return `<div class="bar ${over ? 'over' : ''} ${kind}"><span style="width:${(ratio * 100).toFixed(1)}%"></span></div>`;
}

function rowHtml(r) {
  const c = r.category;
  let right;
  if (c.type === 'fixe') {
    right = r.status === 'passé'
      ? `<span class="badge ok">✓ passé</span>`
      : `<span class="badge">à venir${r.dueDay ? ` (le ${r.dueDay})` : ''}</span>`;
  } else if (c.type === 'epargne') {
    right = r.planned > 0 && r.actual >= r.planned ? `<span class="badge ok">✓ mis de côté</span>` : `<span class="muted">à placer ${formatEuros(Math.max(r.planned - r.actual, 0))}</span>`;
  } else if (c.type === 'revenu') {
    right = r.actual >= r.planned && r.planned > 0 ? `<span class="badge ok">✓ reçu</span>` : `<span class="muted">attendu ${formatEuros(Math.max(r.planned - r.actual, 0))}</span>`;
  } else {
    right = r.remaining >= 0 ? `<span class="muted">reste ${formatEuros(r.remaining)}</span>` : `<span class="neg">dépassé de ${formatEuros(-r.remaining)}</span>`;
  }
  return `<button class="row" data-action="show-cat" data-id="${esc(c.id)}">
    <span class="ico t-${c.type}">${esc(c.icon || '•')}</span>
    <span class="grow">
      <span class="line"><span class="name">${esc(c.name)}</span><span class="amounts">${formatEuros(r.actual)}</span></span>
      ${c.type === 'fixe' ? '' : bar(r.actual, r.planned, c.type)}
      <span class="line sub">${right}<span class="muted">sur ${formatEuros(r.planned)}</span></span>
    </span>
  </button>`;
}

function renderMois() {
  const plan = currentPlan();
  const s = monthSummary(state.month, state.categories, plan, state.operations);
  const t = s.totals;
  const hasPlan = Object.values(plan.amounts || {}).some(v => v > 0);
  const sections = ['revenu', 'fixe', 'variable', 'epargne'].map(type => {
    const rows = s.rows.filter(r => r.category.type === type && (r.planned > 0 || r.actual !== 0));
    if (!rows.length) return '';
    return `<h2 class="group-h">${TYPES[type]}</h2><section class="card">${rows.map(rowHtml).join('')}</section>`;
  }).join('');
  return `${monthNav()}
  ${backupReminder()}
  <section class="summary">
    <div><span class="label">Revenus</span><strong>${formatEuros(t.incomeActual)}</strong><span class="muted">/ ${formatEuros(t.incomePlanned)}</span></div>
    <div><span class="label">Dépensé</span><strong>${formatEuros(t.fixedActual + t.variableActual + Math.max(s.unclassified, 0))}</strong><span class="muted">/ ${formatEuros(t.fixedPlanned + t.variablePlanned)}</span></div>
    <div class="${t.savableForecast < 0 ? 'neg-bg' : 'pos-bg'}"><span class="label">Possible de mettre de côté</span><strong>${formatEuros(t.savableForecast)}</strong><span class="muted">prévu au cadre : ${formatEuros(t.savablePlanned)}</span></div>
    <div class="${t.forecast < 0 ? 'neg-bg' : ''}"><span class="label">Reste en fin de mois</span><strong>${t.forecast >= 0 ? '+' : ''}${formatEuros(t.forecast)}</strong><span class="muted">après placement${t.savingsPlanned || t.savingsActual ? ` (${formatEuros(Math.max(t.savingsPlanned, t.savingsActual))})` : ''}</span></div>
  </section>
  ${s.unclassified !== 0 ? `<button class="banner warn" data-action="show-unclassified">${formatEuros(Math.abs(s.unclassified))} d’opérations à classer →</button>` : ''}
  ${hasPlan ? '' : `<div class="empty"><p>Commencez par définir votre cadre : vos revenus, vos charges fixes et vos enveloppes du mois.</p><button class="btn" data-action="tab" data-tab="cadre">Définir mon cadre</button></div>`}
  ${sections}`;
}

// ---------- écran Opérations ----------
function renderOperations() {
  const f = state.filter;
  let ops = state.operations.filter(o => monthOf(o.date) === state.month);
  if (f.account !== 'all') ops = ops.filter(o => o.account === f.account);
  if (f.cat === 'none') ops = ops.filter(o => !o.categoryId || !cat(o.categoryId));
  else if (f.cat !== 'all') ops = ops.filter(o => o.categoryId === f.cat);
  ops.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const total = ops.reduce((s, o) => s + o.amount, 0);
  const groups = new Map();
  for (const o of ops) { if (!groups.has(o.date)) groups.set(o.date, []); groups.get(o.date).push(o); }
  const catOptions = state.categories.map(c => `<option value="${esc(c.id)}" ${f.cat === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('');
  const accOptions = state.accounts.length > 1
    ? `<select data-filter="account"><option value="all">Tous les comptes</option>${state.accounts.map(a => `<option value="${esc(a.id)}" ${f.account === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>` : '';
  const list = [...groups].map(([date, items]) => `<h3 class="day">${dayLabel(date)}</h3>
    <div class="card">${items.map(o => {
      const c = cat(o.categoryId);
      return `<button class="row op" data-action="edit-op" data-id="${esc(o.id)}">
        <span class="ico t-${c ? c.type : 'none'}">${c ? esc(c.icon) : '❓'}</span>
        <span class="grow"><span class="name">${esc(o.label || (c ? c.name : 'Sans libellé'))}</span>
        <span class="sub muted">${c ? esc(c.name) : '<span class="tag">à classer</span>'}${state.accounts.length > 1 ? ' · ' + esc(account(o.account)?.name || '') : ''}${o.source === 'import' ? ' · relevé' : ''}</span></span>
        <span class="amt ${o.amount < 0 ? '' : 'pos'}">${formatEuros(o.amount)}</span>
      </button>`;
    }).join('')}</div>`).join('');
  return `${monthNav()}
  <div class="filters">
    <select data-filter="cat"><option value="all">Tous les postes</option><option value="none" ${f.cat === 'none' ? 'selected' : ''}>❓ À classer</option>${catOptions}</select>
    ${accOptions}
  </div>
  <p class="muted center">${ops.length} opération${ops.length > 1 ? 's' : ''} · solde ${formatEuros(total)}</p>
  ${list || '<div class="empty"><p>Aucune opération ce mois-ci. Touchez + pour en ajouter, ou importez un relevé depuis Réglages.</p></div>'}`;
}

// ---------- saisie / modification d'une opération ----------
function usageCounts() {
  const m = new Map();
  for (const o of state.operations) if (o.categoryId) m.set(o.categoryId, (m.get(o.categoryId) || 0) + 1);
  return m;
}

function editOp(existing) {
  const isNew = !existing;
  const today = todayIso();
  const op = existing ? { ...existing } : {
    id: uid(), date: monthOf(today) === state.month ? today : state.month + '-01', amount: 0, label: '', note: '',
    account: state.meta.lastAccount && account(state.meta.lastAccount) ? state.meta.lastAccount : state.accounts[0].id,
    categoryId: null, source: 'manual', createdAt: Date.now(),
  };
  let sign = op.amount > 0 ? 'in' : 'out';
  let selected = op.categoryId;
  const usage = usageCounts();

  const grid = () => {
    const relevant = sign === 'out' ? ['variable', 'fixe', 'epargne'] : ['revenu'];
    const cats = [...state.categories].sort((a, b) => {
      const rank = (t) => { const i = relevant.indexOf(t); return i < 0 ? 9 : i; };
      const ra = rank(a.type), rb = rank(b.type);
      return ra - rb || (usage.get(b.id) || 0) - (usage.get(a.id) || 0) || (a.order ?? 0) - (b.order ?? 0);
    });
    return cats.map(c => `<button type="button" class="chip ${c.id === selected ? 'sel' : ''}" data-cat="${esc(c.id)}"><span>${esc(c.icon)}</span>${esc(c.name)}</button>`).join('');
  };

  openSheet(`<form id="op-form">
    <div class="sheet-head"><button type="button" class="link" data-close>Annuler</button><h2>${isNew ? 'Nouvelle opération' : 'Opération'}</h2><button class="link strong" type="submit">OK</button></div>
    <div class="seg"><button type="button" data-sign="out" class="${sign === 'out' ? 'on' : ''}">Dépense</button><button type="button" data-sign="in" class="${sign === 'in' ? 'on' : ''}">Rentrée</button></div>
    <input class="big-amount" name="amount" inputmode="decimal" placeholder="0,00 €" autocomplete="off" value="${esc(euroInput(Math.abs(op.amount)))}">
    <div class="chips" id="cat-grid">${grid()}</div>
    <label>Libellé<input name="label" value="${esc(op.label)}" placeholder="facultatif" autocomplete="off"></label>
    <div class="two">
      <label>Date<input type="date" name="date" value="${esc(op.date)}" required></label>
      <label>Compte<select name="account">${state.accounts.map(a => `<option value="${esc(a.id)}" ${a.id === op.account ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
    </div>
    <label>Note<input name="note" value="${esc(op.note || '')}" placeholder="facultatif" autocomplete="off"></label>
    ${op.source === 'import' ? `<p class="muted small">Importée depuis le relevé${op.manualLabel ? ` · fusionnée avec la saisie « ${esc(op.manualLabel)} »` : ''}.</p>` : ''}
    <p class="error" id="op-error"></p>
    <button class="btn full" type="submit">Enregistrer</button>
    ${isNew ? '' : '<button class="btn full danger" type="button" data-delete>Supprimer</button>'}
  </form>`, (d) => {
    const form = $('#op-form', d);
    if (isNew) form.amount.focus();
    form.addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-close')) closeSheet();
      else if (t.dataset.sign) {
        sign = t.dataset.sign;
        form.querySelectorAll('[data-sign]').forEach(b => b.classList.toggle('on', b === t));
        $('#cat-grid', d).innerHTML = grid();
      } else if (t.dataset.cat) {
        selected = selected === t.dataset.cat ? null : t.dataset.cat;
        form.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('sel', b.dataset.cat === selected));
      } else if (t.hasAttribute('data-delete')) {
        if (confirm('Supprimer cette opération ?')) { await remove('operations', op.id); closeSheet(); render(); toast('Opération supprimée'); }
      }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = parseAmount(form.amount.value);
      if (v == null || v === 0) { $('#op-error', d).textContent = 'Indiquez un montant.'; form.amount.focus(); return; }
      if (!form.date.value) { $('#op-error', d).textContent = 'Indiquez une date.'; return; }
      const previousCat = existing?.categoryId ?? null;
      const saved = {
        ...op, amount: sign === 'out' ? -Math.abs(v) : Math.abs(v), label: form.label.value.trim(), note: form.note.value.trim(),
        date: form.date.value, account: form.account.value, categoryId: selected,
      };
      await save('operations', saved);
      await setMeta('lastAccount', saved.account);
      closeSheet();
      if (saved.source === 'import' && selected && selected !== previousCat) await offerRule(saved);
      if (monthOf(saved.date) !== state.month && isNew) state.month = monthOf(saved.date);
      render();
      toast(isNew ? 'Opération ajoutée' : 'Opération modifiée');
    });
  });
}

async function offerRule(op) {
  const pattern = labelToPattern(op.label);
  if (!pattern || state.rules.some(r => r.pattern === pattern && r.categoryId === op.categoryId)) return;
  const c = cat(op.categoryId);
  if (!confirm(`Toujours classer les opérations « ${pattern} » dans ${c.name} ?`)) return;
  const old = state.rules.find(r => r.pattern === pattern);
  const rule = { id: old?.id || uid(), pattern, categoryId: op.categoryId };
  await save('rules', rule);
  const toFix = state.operations.filter(o => !o.categoryId && classify(o.label, [rule], null, []) === rule.categoryId)
    .map(o => ({ ...o, categoryId: rule.categoryId }));
  await saveMany('operations', toFix);
  if (toFix.length) toast(`Règle créée · ${toFix.length} autre${toFix.length > 1 ? 's' : ''} opération${toFix.length > 1 ? 's' : ''} classée${toFix.length > 1 ? 's' : ''}`);
}

// ---------- écran Cadre ----------
function renderCadre() {
  const plan = currentPlan();
  const sections = ['revenu', 'fixe', 'variable', 'epargne'].map(type => {
    const cats = state.categories.filter(c => c.type === type);
    return `<h2 class="group-h">${TYPES[type]}</h2><section class="card">
      ${cats.map(c => `<div class="plan-row">
        <span class="ico t-${c.type}">${esc(c.icon)}</span><span class="grow name">${esc(c.name)}</span>
        ${type === 'fixe' ? `<input class="day" data-day="${esc(c.id)}" inputmode="numeric" placeholder="jour" value="${esc(plan.dueDays?.[c.id] || '')}" aria-label="Jour de prélèvement">` : ''}
        <input class="money" data-amt="${esc(c.id)}" inputmode="decimal" placeholder="0" value="${esc(euroInput(plan.amounts?.[c.id] || 0))}" aria-label="Montant prévu ${esc(c.name)}"><span class="unit">€</span>
      </div>`).join('')}
    </section>`;
  }).join('');
  return `${monthNav()}
    <div id="cadre-totals" class="summary"></div>
    ${sections}
    <button class="btn full secondary" data-action="copy-prev-plan">Reprendre le cadre du mois précédent</button>
    <p class="muted center small">Le cadre est recopié automatiquement d’un mois sur l’autre. Les postes se gèrent dans Réglages.</p>`;
}

function cadreTotals(plan) {
  const sum = (type) => state.categories.filter(c => c.type === type).reduce((s, c) => s + (plan.amounts[c.id] || 0), 0);
  const inc = sum('revenu'), fix = sum('fixe'), vari = sum('variable'), save = sum('epargne');
  const savable = inc - fix - vari, rest = savable - save;
  return `<div><span class="label">Revenus</span><strong>${formatEuros(inc)}</strong></div>
    <div><span class="label">Charges fixes</span><strong>${formatEuros(fix)}</strong><span class="muted">${inc ? Math.round(fix / inc * 100) + ' % des revenus' : ''}</span></div>
    <div><span class="label">Enveloppes</span><strong>${formatEuros(vari)}</strong></div>
    <div class="${savable < 0 ? 'neg-bg' : 'pos-bg'}"><span class="label">Possible de mettre de côté</span><strong>${formatEuros(savable)}</strong><span class="muted">${inc && savable > 0 ? Math.round(savable / inc * 100) + ' % des revenus' : ''}</span></div>
    <div><span class="label">Placement prévu</span><strong>${formatEuros(save)}</strong></div>
    <div class="${rest < 0 ? 'neg-bg' : ''}"><span class="label">Reste non affecté</span><strong>${formatEuros(rest)}</strong></div>`;
}

let cadrePlan = null;
function mountCadre() {
  const plan = currentPlan();
  cadrePlan = { ...plan, amounts: { ...(plan.amounts || {}) }, dueDays: { ...(plan.dueDays || {}) } };
  $('#cadre-totals').innerHTML = cadreTotals(cadrePlan);
}

document.addEventListener('input', (e) => {
  const el = e.target;
  if (state.tab !== 'cadre' || !cadrePlan) return;
  if (el.dataset.amt) {
    const v = parseAmount(el.value);
    if (v == null || v <= 0) delete cadrePlan.amounts[el.dataset.amt]; else cadrePlan.amounts[el.dataset.amt] = v;
  } else if (el.dataset.day) {
    const d = parseInt(el.value, 10);
    if (d >= 1 && d <= 31) cadrePlan.dueDays[el.dataset.day] = d; else delete cadrePlan.dueDays[el.dataset.day];
  } else return;
  $('#cadre-totals').innerHTML = cadreTotals(cadrePlan);
});

// ---------- écran Réglages ----------
function renderReglages() {
  const last = state.meta.lastBackup;
  const byType = (type) => state.categories.filter(c => c.type === type).map(c => `<div class="row static">
      <span class="ico t-${c.type}">${esc(c.icon)}</span><span class="grow name">${esc(c.name)}</span>
      <button class="link" data-action="rename-cat" data-id="${esc(c.id)}">Modifier</button>
    </div>`).join('');
  return `${navBar('Réglages', false)}
  <h2 class="group-h">Importer un relevé</h2>
  <section class="card pad">
    <p class="muted small">Dans l’appli ou le site Banque Populaire, exportez vos opérations au format CSV, puis choisissez le fichier ici (app Fichiers).</p>
    ${state.accounts.length > 1 ? `<label>Compte<select id="import-account">${state.accounts.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label>` : ''}
    <label class="btn full file">Choisir un fichier CSV<input type="file" id="import-file" accept=".csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,text/plain"></label>
  </section>
  <h2 class="group-h">Sauvegarde</h2>
  <section class="card pad">
    <p class="muted small">Vos données sont uniquement sur cet iPhone. Si vous supprimez l’appli, elles sont perdues : sauvegardez régulièrement dans Fichiers ou iCloud Drive.<br>${last ? `Dernière sauvegarde : ${shortDate(last)}/${last.slice(0, 4)}` : 'Aucune sauvegarde pour l’instant.'}</p>
    <button class="btn full" data-action="export">Exporter une sauvegarde</button>
    <label class="btn full secondary file">Restaurer une sauvegarde<input type="file" id="restore-file" accept=".json,application/json"></label>
  </section>
  <h2 class="group-h">Comptes</h2>
  <section class="card">
    ${state.accounts.map(a => `<div class="row static"><span class="ico t-compte">🏦</span><span class="grow name">${esc(a.name)}</span><button class="link" data-action="rename-account" data-id="${esc(a.id)}">Renommer</button></div>`).join('')}
    <button class="row add" data-action="add-account">Ajouter un compte</button>
  </section>
  ${['revenu', 'fixe', 'variable', 'epargne', 'virement'].map(t => `<h2 class="group-h">Postes · ${TYPES[t]}</h2><section class="card">${byType(t)}</section>`).join('')}
  <section class="card"><button class="row add" data-action="add-cat">Ajouter un poste</button></section>
  <h2 class="group-h">Règles de classement</h2>
  <section class="card">
    ${state.rules.length ? [...state.rules].sort((a, b) => a.pattern.localeCompare(b.pattern)).map(r => `<div class="row static"><span class="grow"><span class="name">${esc(r.pattern)}</span><span class="sub muted">→ ${esc(cat(r.categoryId)?.name || 'poste supprimé')}</span></span><button class="link danger" data-action="del-rule" data-id="${esc(r.id)}">Supprimer</button></div>`).join('')
      : '<p class="muted small pad">Les règles se créent quand vous classez une opération importée.</p>'}
  </section>
  <p class="muted center small">Budget · données stockées uniquement sur cet appareil</p>`;
}

function editCategory(existing) {
  const c = existing || { id: uid(), name: '', icon: '📌', type: 'variable', order: Math.max(0, ...state.categories.map(x => x.order ?? 0)) + 1 };
  const used = existing ? state.operations.filter(o => o.categoryId === c.id).length : 0;
  openSheet(`<form id="cat-form">
    <div class="sheet-head"><button type="button" class="link" data-close>Annuler</button><h2>${existing ? 'Modifier le poste' : 'Nouveau poste'}</h2><button class="link strong" type="submit">OK</button></div>
    <div class="two narrow-first"><label>Icône<input name="icon" value="${esc(c.icon)}" maxlength="4"></label><label>Nom<input name="name" value="${esc(c.name)}" required autocomplete="off"></label></div>
    <label>Type<select name="type" ${c.id === 'virement' ? 'disabled' : ''}>${Object.entries(TYPES).filter(([k]) => k !== 'virement' || c.type === 'virement').map(([k, v]) => `<option value="${k}" ${k === c.type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <button class="btn full" type="submit">Enregistrer</button>
    ${existing && c.id !== 'virement' ? `<button class="btn full danger" type="button" data-delete>Supprimer le poste${used ? ` (${used} opération${used > 1 ? 's' : ''})` : ''}</button>` : ''}
  </form>`, (d) => {
    const form = $('#cat-form', d);
    if (!existing) form.name.focus();
    form.addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-close')) closeSheet();
      if (t.hasAttribute('data-delete')) {
        if (!confirm(used ? `Supprimer « ${c.name} » ? Ses ${used} opération(s) repasseront « à classer ».` : `Supprimer « ${c.name} » ?`)) return;
        await saveMany('operations', state.operations.filter(o => o.categoryId === c.id).map(o => ({ ...o, categoryId: null })));
        for (const r of state.rules.filter(r => r.categoryId === c.id)) await remove('rules', r.id);
        await remove('categories', c.id);
        closeSheet(); render(); toast('Poste supprimé');
      }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = form.name.value.trim();
      if (!name) return;
      await save('categories', { ...c, name, icon: form.icon.value.trim() || '📌', type: c.id === 'virement' ? 'virement' : form.type.value });
      closeSheet(); render();
    });
  });
}

// ---------- import ----------
async function handleImportFile(file, accountId) {
  let rows;
  try { rows = parseCsv(decodeBytes(new Uint8Array(await file.arrayBuffer()))); }
  catch { toast('Impossible de lire ce fichier.'); return; }
  if (rows.length < 2) { toast('Fichier vide ou illisible.'); return; }
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const cols = detectColumns(rows[i]);
    if (cols) return previewImport(rowsToOperations(rows.slice(i + 1), cols), accountId);
  }
  mapColumns(rows, accountId);
}

function mapColumns(rows, accountId) {
  const header = rows[0];
  const opts = (sel) => `<option value="">—</option>` + header.map((h, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${esc(h || `Colonne ${i + 1}`)} (ex. ${esc(rows[1]?.[i] ?? '')})</option>`).join('');
  openSheet(`<form id="map-form">
    <div class="sheet-head"><button type="button" class="link" data-close>Annuler</button><h2>Colonnes du fichier</h2><span></span></div>
    <p class="muted small">Format non reconnu automatiquement. Indiquez quelle colonne contient chaque information.</p>
    <label>Date<select name="date">${opts()}</select></label>
    <label>Libellé<select name="label">${opts()}</select></label>
    <label>Montant (signé)<select name="amount">${opts()}</select></label>
    <p class="muted small center">ou, si débit et crédit sont séparés :</p>
    <div class="two"><label>Débit<select name="debit">${opts()}</select></label><label>Crédit<select name="credit">${opts()}</select></label></div>
    <p class="error" id="map-error"></p>
    <button class="btn full" type="submit">Continuer</button>
  </form>`, (d) => {
    const form = $('#map-form', d);
    form.querySelector('[data-close]').onclick = closeSheet;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const n = (k) => (form[k].value === '' ? undefined : +form[k].value);
      const cols = { date: n('date'), label: n('label'), amount: n('amount'), debit: n('debit'), credit: n('credit') };
      if (cols.date == null || cols.label == null || (cols.amount == null && cols.debit == null && cols.credit == null)) {
        $('#map-error', d).textContent = 'Il faut au moins la date, le libellé et un montant.'; return;
      }
      previewImport(rowsToOperations(rows.slice(1), cols), accountId);
    });
  });
}

function previewImport(ops, accountId) {
  if (!ops.length) { closeSheet(); toast('Aucune opération reconnue dans ce fichier.'); return; }
  const plan = planImport(ops, state.operations, accountId);
  const dates = ops.map(o => o.date).sort();
  const autoClassified = plan.fresh.filter(o => classify(o.label, state.rules, o.bankCategory, state.categories)).length;
  openSheet(`<form id="imp-form">
    <div class="sheet-head"><button type="button" class="link" data-close>Annuler</button><h2>Import du relevé</h2><span></span></div>
    <p class="muted small">${ops.length} opérations du ${shortDate(dates[0])} au ${shortDate(dates[dates.length - 1])}${state.accounts.length > 1 ? ` · compte ${esc(account(accountId)?.name)}` : ''}</p>
    <ul class="stats">
      <li><strong>${plan.fresh.length}</strong> nouvelle${plan.fresh.length > 1 ? 's' : ''} opération${plan.fresh.length > 1 ? 's' : ''} (${autoClassified} classée${autoClassified > 1 ? 's' : ''} automatiquement)</li>
      <li><strong>${plan.duplicates.length}</strong> déjà importée${plan.duplicates.length > 1 ? 's' : ''} (ignorée${plan.duplicates.length > 1 ? 's' : ''})</li>
      <li><strong>${plan.merges.length}</strong> correspondance${plan.merges.length > 1 ? 's' : ''} avec vos saisies</li>
    </ul>
    ${plan.merges.length ? `<p class="muted small">Ces opérations du relevé semblent être des dépenses déjà saisies à la main. Cochées, elles sont fusionnées (le poste et la note de votre saisie sont conservés).</p>
      <div class="card">${plan.merges.map((m, i) => `<label class="row check"><input type="checkbox" name="m${i}" checked>
        <span class="grow"><span class="name">${esc(m.incoming.label)}</span><span class="sub muted">relevé ${shortDate(m.incoming.date)} ↔ saisie ${shortDate(m.existing.date)}${m.existing.label ? ` « ${esc(m.existing.label)} »` : ''}${cat(m.existing.categoryId) ? ` · ${esc(cat(m.existing.categoryId).name)}` : ''}</span></span>
        <span class="amt">${formatEuros(m.incoming.amount)}</span></label>`).join('')}</div>` : ''}
    <button class="btn full" type="submit" ${plan.fresh.length + plan.merges.length ? '' : 'disabled'}>Importer</button>
  </form>`, (d) => {
    const form = $('#imp-form', d);
    form.querySelector('[data-close]').onclick = closeSheet;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const now = Date.now();
      const toSave = plan.fresh.map((o, i) => ({
        id: uid(), date: o.date, amount: o.amount, label: o.label, account: accountId, bankCategory: o.bankCategory || null,
        categoryId: classify(o.label, state.rules, o.bankCategory, state.categories), source: 'import', note: '', createdAt: now + i,
      }));
      plan.merges.forEach((m, i) => {
        if (form[`m${i}`].checked) {
          toSave.push({ ...m.existing, date: m.incoming.date, label: m.incoming.label, bankCategory: m.incoming.bankCategory || null, source: 'import', manualLabel: m.existing.label || '',
            categoryId: m.existing.categoryId ?? classify(m.incoming.label, state.rules, m.incoming.bankCategory, state.categories) });
        } else {
          toSave.push({ id: uid(), date: m.incoming.date, amount: m.incoming.amount, label: m.incoming.label, account: accountId, bankCategory: m.incoming.bankCategory || null,
            categoryId: classify(m.incoming.label, state.rules, m.incoming.bankCategory, state.categories), source: 'import', note: '', createdAt: now });
        }
      });
      await saveMany('operations', toSave);
      closeSheet();
      const unclassified = toSave.filter(o => !o.categoryId).length;
      state.month = monthOf(dates[dates.length - 1]);
      state.tab = 'operations';
      state.filter = { cat: unclassified ? 'none' : 'all', account: 'all' };
      render();
      toast(`${toSave.length} opération${toSave.length > 1 ? 's' : ''} importée${toSave.length > 1 ? 's' : ''}${unclassified ? ` · ${unclassified} à classer` : ''}`);
    });
  });
}

// ---------- sauvegarde ----------
async function exportBackup() {
  const today = todayIso();
  const data = {
    accounts: state.accounts, categories: state.categories, plans: state.plans, operations: state.operations, rules: state.rules,
    meta: Object.entries({ ...state.meta, lastBackup: today }).map(([key, value]) => ({ key, value })),
  };
  const name = `budget-sauvegarde-${today}.json`;
  const blob = new Blob([JSON.stringify(buildBackup(data))], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
    toast('La sauvegarde a échoué.'); return;
  }
  await setMeta('lastBackup', today);
  render();
  toast('Sauvegarde créée');
}

async function restoreBackup(file) {
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { toast('Ce fichier n’est pas une sauvegarde valide.'); return; }
  const v = validateBackup(obj);
  if (!v.ok) { toast(v.error); return; }
  const n = v.data.operations.length;
  if (!confirm(`Remplacer toutes les données actuelles par cette sauvegarde (${n} opérations, du ${obj.exportedAt?.slice(0, 10) || '?'}) ?`)) return;
  await db.replaceAll(v.data);
  await load();
  if (!state.accounts.length) await save('accounts', { id: uid(), name: 'Compte courant' });
  state.tab = 'mois';
  render();
  toast('Sauvegarde restaurée');
}

// ---------- événements ----------
const actions = {
  month: (el) => { state.month = addMonths(state.month, +el.dataset.delta); render(); },
  today: () => { state.month = monthOf(todayIso()); render(); },
  tab: (el) => { state.tab = el.dataset.tab; if (state.tab === 'operations') state.filter = { cat: 'all', account: 'all' }; render(); window.scrollTo(0, 0); },
  'show-cat': (el) => { state.tab = 'operations'; state.filter = { cat: el.dataset.id, account: 'all' }; render(); window.scrollTo(0, 0); },
  'show-unclassified': () => { state.tab = 'operations'; state.filter = { cat: 'none', account: 'all' }; render(); window.scrollTo(0, 0); },
  'edit-op': (el) => editOp(state.operations.find(o => o.id === el.dataset.id)),
  'new-op': () => editOp(null),
  export: exportBackup,
  'copy-prev-plan': async () => {
    const prev = planFor(state.month, state.plans.filter(p => p.month < state.month));
    if (!prev.copiedFrom) { toast('Aucun cadre précédent à reprendre.'); return; }
    if (!confirm(`Remplacer le cadre de ${monthLabel(state.month)} par celui de ${monthLabel(prev.copiedFrom)} ?`)) return;
    await save('plans', { month: state.month, amounts: prev.amounts, dueDays: prev.dueDays });
    render(); toast('Cadre repris');
  },
  'add-account': async () => {
    const name = prompt('Nom du compte (ex. Compte joint)');
    if (name?.trim()) { await save('accounts', { id: uid(), name: name.trim() }); render(); }
  },
  'rename-account': async (el) => {
    const a = account(el.dataset.id);
    const name = prompt('Nouveau nom du compte', a.name);
    if (name?.trim()) { await save('accounts', { ...a, name: name.trim() }); render(); }
  },
  'add-cat': () => editCategory(null),
  'rename-cat': (el) => editCategory(cat(el.dataset.id)),
  'del-rule': async (el) => { await remove('rules', el.dataset.id); render(); },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el && actions[el.dataset.action]) actions[el.dataset.action](el);
});

document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.filter) { state.filter[el.dataset.filter] = el.value; render(); }
  else if ((el.dataset.amt || el.dataset.day) && cadrePlan) { await save('plans', { month: cadrePlan.month, amounts: { ...cadrePlan.amounts }, dueDays: { ...cadrePlan.dueDays } }); }
  else if (el.id === 'import-file' && el.files[0]) {
    const acc = $('#import-account')?.value || state.accounts[0].id;
    await handleImportFile(el.files[0], acc);
    el.value = '';
  } else if (el.id === 'restore-file' && el.files[0]) {
    await restoreBackup(el.files[0]);
    el.value = '';
  }
});

$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });

// ---------- démarrage ----------
// Ajoute aux installations existantes ce qui est apparu dans une version ultérieure.
async function migrate() {
  if (!state.categories.some(c => c.type === 'epargne')) {
    const def = defaultCategories().find(c => c.id === 'placement');
    const after = state.categories.filter(c => c.type === 'variable').reduce((m, c) => Math.max(m, c.order ?? 0), 0);
    await save('categories', { ...def, id: cat('placement') ? uid() : 'placement', order: after + 0.5 });
    state.categories.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
  const vir = cat('virement');
  if (vir?.aliases?.includes('Épargne')) await save('categories', { ...vir, aliases: vir.aliases.filter(a => a !== 'Épargne') });
}

async function init() {
  try {
    await load();
    if (!state.categories.length) {
      await saveMany('categories', defaultCategories().map((c, i) => ({ ...c, order: i })));
      state.categories.sort((a, b) => a.order - b.order);
    }
    if (!state.accounts.length) await save('accounts', { id: uid(), name: 'Compte courant' });
    await migrate();
    render();
  } catch (err) {
    $('#view').innerHTML = `<div class="empty"><p>Impossible d’ouvrir le stockage local : ${esc(err?.message || err)}</p></div>`;
    return;
  }
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
}

init();
