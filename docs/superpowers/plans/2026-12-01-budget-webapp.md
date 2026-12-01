# Budget mensuel (web app iPhone) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une PWA installable sur iPhone pour planifier un budget mensuel et le comparer au réel (saisie manuelle + import CSV Banque Populaire).

**Architecture:** Site statique sans build : logique pure en modules ES (`src/*.js`, testée avec `node --test`), stockage IndexedDB (`src/db.js`), interface en JS vanilla (`src/app.js`), service worker pour le hors-ligne.

**Tech Stack:** HTML/CSS/JS (modules ES), IndexedDB, Service Worker, Node 22 `node:test` pour les tests.

**Spec:** `docs/superpowers/specs/2026-12-01-budget-webapp-design.md`

## Global Constraints

- Aucun appel réseau hors chargement du code ; aucune dépendance tierce à l'exécution.
- Montants en centimes entiers ; dépense = négatif, rentrée = positif.
- Interface en français ; format `1 234,56 €` ; mois au format `AAAA-MM`.
- Safari iOS 16.4+ ; thème clair/sombre via `prefers-color-scheme`.
- Poste spécial `virement` (« Virement interne ») exclu de tous les calculs.
- Doublon manuel/import : même compte, même montant, |Δdate| ≤ 3 jours.
- Sauvegarde : JSON `{ app: "budget", version: 1, exportedAt, data: {...} }`.

## Review Focus

1. CSV BP en Windows-1252 avec BOM / accents dans les en-têtes (`Libellé`) → colonnes reconnues malgré accents et casse.
2. Montants `"1 234,56"` avec espace insécable, signe `-`, ou Débit/Crédit vides → bon montant en centimes.
3. Réimport du même fichier → zéro nouvelle opération.
4. Mois sans cadre → copie du cadre du mois précédent le plus récent, pas un cadre vide.
5. Restauration d'un fichier invalide → refus sans toucher aux données.

---

### Task 1: Montants et dates (`src/money.js`)

**Files:** Create `src/money.js`, Test `test/money.test.js`

**Produces:** `parseAmount(str): number|null` (centimes), `formatEuros(cents): string`, `parseFrDate(str): string|null` (`JJ/MM/AAAA`→`AAAA-MM-JJ`, accepte aussi ISO), `monthOf(isoDate): string`, `addMonths(month, n): string`, `daysBetween(a, b): number`.

- [ ] Tests : `parseAmount("1 234,56")===123456`, `parseAmount("-12,5")===-1250`, `parseAmount(" 1 000,00")===100000`, `parseAmount("")===null`; `formatEuros(-123456)` correspond à `/^-1\s234,56\s€$/`; `parseFrDate("05/12/2026")==="2026-12-05"`; `addMonths("2026-12",1)==="2027-01"`; `daysBetween("2026-12-01","2026-12-04")===3`.
- [ ] Échec, implémentation, succès, commit.

### Task 2: Lecture CSV (`src/csv.js`)

**Files:** Create `src/csv.js`, Test `test/csv.test.js`

**Consumes:** Task 1. **Produces:** `decodeBytes(Uint8Array): string` (UTF-8 si valide sinon windows-1252, retire BOM), `parseCsv(text): string[][]` (détecte `;` ou `,`, guillemets), `detectColumns(header): {date, label, amount?, debit?, credit?, category?}|null` (noms normalisés sans accents/casse ; date ← `date de comptabilisation`|`date operation`|`date`; label ← `libelle operation`|`libelle simplifie`|`libelle`; amount ← `montant`; debit/credit ; category ← `sous categorie`|`categorie`), `rowsToOperations(rows, columns): {date, amount, label, bankCategory}[]` (ignore lignes sans date/montant valides).

- [ ] Tests : fichier BP type (en-tête BPCE complet, Débit `-45,20`, Crédit `2 450,00`) → 2 opérations correctes ; en-tête `Libellé;Montant;Date` → détecté ; `decodeBytes` sur octets 0xE9 → `é` ; champs entre guillemets contenant `;`.
- [ ] Échec, implémentation, succès, commit.

### Task 3: Doublons et classement (`src/dedupe.js`, `src/rules.js`)

**Files:** Create both, Test `test/dedupe.test.js`, `test/rules.test.js`

**Produces:**
- `importKey(op): string` = `account|date|amount|label normalisé`.
- `planImport(incoming, existing, accountId): {fresh: op[], duplicates: op[], merges: {incoming, existing}[]}` — doublon exact avec op `source:'import'` → duplicates ; sinon op `source:'manual'` même compte/montant, ≤3 j, non déjà fusionnée → merges ; sinon fresh.
- `labelToPattern(label): string` — majuscules, retire dates (`\d{2}/\d{2}(/\d{2,4})?`), `CB`, `PRLV SEPA`, `VIR`, `CARTE X1234`, suites de chiffres ≥3 ; trim ; espaces compactés.
- `classify(label, rules, bankCategory, categories): string|null` — règle dont `pattern` est contenu dans le libellé normalisé (la plus longue gagne) ; sinon catégorie dont le nom normalisé égale `bankCategory` ; sinon null.

- [ ] Tests : réimport identique → 0 fresh ; manuel -4520 le 03 + import -4520 le 05 → 1 merge ; écart 4 jours → fresh ; `labelToPattern("CB CARREFOUR MARKET 12/11 CARTE X1234")==="CARREFOUR MARKET"` ; règle la plus longue gagne.
- [ ] Échec, implémentation, succès, commit.

### Task 4: Calculs du mois (`src/budget.js`, `src/defaults.js`)

**Files:** Create both, Test `test/budget.test.js`

**Produces:**
- `defaultCategories(): {id,name,type,icon}[]` (liste du spec §5.1 + `virement`).
- `planFor(month, plans): {month, amounts:{[catId]:cents}, dueDays:{[catId]:number}}` — plan du mois sinon copie du plus récent antérieur (sinon vide).
- `monthSummary(month, categories, plan, operations): {rows:[{category, planned, actual, remaining, status?}], totals:{incomePlanned, incomeActual, fixedPlanned, fixedActual, variablePlanned, variableActual, toLivePlanned, forecast}, unclassified}` — montants positifs ; `status` pour fixes : `'passé'|'à venir'` ; formule forecast du spec §5.2 ; ops `virement` exclues ; ops non classées comptées dans `unclassified` et dans `forecast` comme dépense.

- [ ] Tests : plan copié depuis 2 mois avant ; forecast = 2450 − max(850,850) − max(400,310) − max(100,130) = 1070 € ; virement ignoré ; statut fixe « passé ».
- [ ] Échec, implémentation, succès, commit.

### Task 5: Stockage et sauvegarde (`src/db.js`, `src/backup.js`)

**Files:** Create both, Test `test/backup.test.js`

**Produces:** `db.js` : `openDb()`, `getAll(store)`, `put(store, obj)`, `del(store, id)`, `replaceAll(data)`, `getMeta(key)`, `setMeta(key, val)` ; stores `accounts, categories, plans (key month), operations, rules, meta`. `backup.js` : `buildBackup(data, now): object`, `validateBackup(obj): {ok:true,data}|{ok:false,error}`.

- [ ] Tests (backup seulement) : aller-retour ; `{app:"autre"}` refusé ; `operations` non tableau refusé.
- [ ] Échec, implémentation, succès, commit.

### Task 6: Interface, PWA (`index.html`, `styles.css`, `src/app.js`, `manifest.webmanifest`, `sw.js`, `icons/`)

Écrans du spec §5.3 (Mois, Opérations, +, Cadre, Réglages avec import + sauvegarde + rappel 30 jours). Vérification : ouverture dans Chromium (Playwright) en viewport iPhone, saisie d'une dépense, import d'un CSV d'exemple, capture d'écran ; aucune erreur console.

- [ ] Implémentation, vérification navigateur, commit.

### Task 7: README (installation iPhone, hébergement GitHub Pages, export BP), commit.
