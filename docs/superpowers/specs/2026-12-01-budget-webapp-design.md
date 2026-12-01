# Budget mensuel — Web app iPhone : document de conception

Date : 2026-12-01

## 1. Intention

Un outil personnel pour **planifier son budget mensuel** et **le comparer au réel**.

- Chaque mois, l'utilisateur fixe un **cadre** : revenus attendus, charges fixes (loyer, abonnements, assurances, crédits…) et une **enveloppe** par poste de dépense variable (courses, essence, loisirs…).
- Au fil du mois, il **rentre ses dépenses** à la main ou **importe le relevé** de sa banque (Banque Populaire Rives de Paris).
- Il voit à tout moment, poste par poste, **prévu / réel / reste**, et une **prévision de fin de mois**.

Le but : connaître précisément le poids des charges fixes et anticiper les dépenses, plutôt que constater après coup.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Utilisable sur iPhone, installée sur l'écran d'accueil, fonctionnant hors connexion.
- Cadre mensuel reconduit automatiquement d'un mois sur l'autre (modifiable).
- Saisie manuelle d'une dépense en moins de 10 secondes.
- Import du CSV Banque Populaire, avec catégorisation automatique apprise des corrections.
- Plusieurs comptes possibles (courant, joint…).
- Sauvegarde / restauration complète via un fichier (iCloud Drive, Fichiers).

**Non-objectifs (pour cette version)**
- Synchronisation entre appareils, multi-utilisateur.
- Connexion automatique à la banque (agrégateur DSP2).
- Épargne/placements, multi-devises, graphiques avancés sur plusieurs années.

**Anti-objectifs (échec même si « ça marche »)**
- Des données qui quittent le téléphone (aucun serveur, aucun traçage, aucun appel réseau hors chargement du code).
- Une saisie pénible qui décourage de l'utiliser.
- Perdre des mois d'historique sans moyen de récupération.

## 3. Contraintes

- iPhone / Safari (iOS 16.4+) ; doit aussi fonctionner dans un navigateur d'ordinateur pour le développement.
- Les données vivent dans le stockage local de la web app (IndexedDB). Une app installée sur l'écran d'accueil n'est pas soumise à l'effacement automatique de Safari, mais une suppression de l'app efface les données → la sauvegarde manuelle est indispensable.
- Le code doit être servi en HTTPS pour être installable (hébergement statique gratuit, ex. GitHub Pages). Seul le code y est hébergé.
- Interface en français, montants en euros, format français (1 234,56 €).

## 4. Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **A. Web app installable (PWA)** — *choisie* | Rien à installer d'un store, icône sur l'écran d'accueil, hors ligne, données sur le téléphone, gratuit | Données liées à l'app → sauvegarde manuelle ; pas de partage auto avec un ordinateur |
| B. App iPhone native (Swift/Xcode) | Expérience la plus native | Nécessite un Mac, réinstallation tous les 7 jours ou 99 €/an |
| C. App sur ordinateur consultée depuis l'iPhone | Données dans un fichier sur le disque | Ne marche qu'à la maison, ordinateur allumé |

L'utilisateur a choisi **A**. Une app d'ordinateur (option initiale Python + SQLite) a été écartée quand l'iPhone est devenu la cible.

## 5. Fonctionnement

### 5.1 Concepts

- **Compte** : nom, banque (pour l'import). Au moins un compte.
- **Poste** (catégorie) : nom, icône/couleur, type ∈ {`revenu`, `fixe`, `variable`}.
  - Postes par défaut proposés au premier lancement (modifiables) — revenus : Salaire, Autres revenus ; fixes : Loyer/Crédit immo, Électricité/Gaz, Internet/Mobile, Assurances, Abonnements, Crédit conso, Impôts ; variables : Courses, Carburant/Transports, Restaurants, Loisirs, Santé, Vêtements, Maison, Cadeaux, Divers.
- **Cadre du mois** : pour un mois `AAAA-MM`, un montant prévu par poste. Pour un poste fixe, on peut aussi noter le **jour de prélèvement prévu** (ex. loyer le 5).
- **Opération** : date, montant (négatif = dépense, positif = rentrée), libellé, compte, poste (ou « à classer »), origine (`manuelle` | `import`), note facultative.
- **Règle de classement** : un motif de libellé → un poste. Créée automatiquement quand l'utilisateur classe une opération importée (« toujours classer CARREFOUR en Courses ? »).

### 5.2 Calculs (mois courant)

- **Réel d'un poste** = somme des opérations du mois classées dans ce poste (en valeur absolue pour les dépenses).
- **Reste d'un poste** = prévu − réel (négatif = dépassement, affiché en rouge).
- **Reste à vivre prévu** = revenus prévus − charges fixes prévues − enveloppes variables prévues (indique si le cadre est équilibré).
- **Prévision de fin de mois** = revenus (max(prévu, réel) par poste revenu) − pour chaque poste de dépense max(prévu, réel). Autrement dit : ce qui n'a pas encore été dépensé est supposé l'être d'ici la fin du mois, et un dépassement est pris en compte tel quel.
- **Charges fixes** : chaque poste fixe affiche « passé » dès qu'une opération lui est rattachée dans le mois, sinon « à venir (le 5) ».
- Les virements entre ses propres comptes sont classés dans un poste spécial **« Virement interne »**, exclu de tous les calculs.

### 5.3 Écrans (navigation par onglets en bas)

1. **Mois** (accueil) — sélecteur de mois ‹ Décembre 2026 › ; en tête : revenus, dépenses, prévision de fin de mois ; puis trois sections (Revenus, Charges fixes, Dépenses variables) avec pour chaque poste une barre prévu/réel et le reste. Toucher un poste → ses opérations du mois.
2. **Opérations** — liste du mois groupée par jour, filtre par compte/poste, badge « à classer » ; toucher une opération pour la modifier / la classer / la supprimer.
3. **Bouton + (saisie rapide)** — montant (clavier numérique d'emblée), poste (grille des postes les plus utilisés), date (aujourd'hui par défaut), compte (dernier utilisé), libellé facultatif. Valider.
4. **Cadre** — montants prévus du mois par poste, totaux et reste à vivre prévu en direct ; bouton « Reprendre le cadre du mois précédent ». À l'ouverture d'un nouveau mois sans cadre, le précédent est copié automatiquement.
5. **Réglages** — comptes, postes, règles de classement, **Importer un relevé**, **Exporter une sauvegarde** / **Restaurer**, date de dernière sauvegarde.

Croquis de l'écran Mois :

```
‹  Décembre 2026  ›
Revenus 2 450 €   Dépensé 1 380 €
Prévision fin de mois : +210 €
── Charges fixes ─────────────
Loyer        850 / 850  ✓ passé
Assurances    45 /  —   à venir (le 10)
── Dépenses variables ────────
Courses   ████████░░  310 / 400  reste 90
Loisirs   ██████████  130 / 100  −30
                         [ + ]
```

### 5.4 Import du relevé Banque Populaire

- L'utilisateur exporte le CSV depuis l'espace client / l'appli BP, puis le choisit via le sélecteur de fichiers (app Fichiers).
- Lecteur dédié au format CSV BPCE (séparateur `;`, décimales à virgule, dates `JJ/MM/AAAA`, encodage UTF-8 ou Windows-1252). Colonnes attendues (à confirmer sur un vrai fichier) : `Date de comptabilisation; Libelle simplifie; Libelle operation; Reference; Informations complementaires; Type operation; Categorie; Sous categorie; Debit; Credit; Date operation; Date de valeur; Pointage operation`. Le lecteur repère les colonnes par leur nom (pas par leur position) et accepte un montant unique ou Débit/Crédit séparés.
- Un **lecteur générique** de secours : si les colonnes ne sont pas reconnues, l'utilisateur indique quelle colonne est la date, le libellé, le montant.
- Choix du compte de destination avant import.
- **Aperçu avant validation** : opérations nouvelles, doublons ignorés, opérations à classer.
- **Doublons** :
  - avec un import précédent : même compte + date + montant + libellé → ignoré ;
  - avec une saisie manuelle : même compte, même montant, date à ±3 jours → l'aperçu propose de **fusionner** (on garde le libellé et la date de la banque, le poste et la note de la saisie manuelle).
- **Classement automatique** : 1) règles de l'utilisateur ; 2) sinon, correspondance avec la catégorie BP fournie dans le fichier si elle existe ; 3) sinon « à classer ». Quand l'utilisateur classe une opération, l'app propose de créer une règle à partir du libellé.

### 5.5 Sauvegarde

- **Exporter** : un fichier `budget-sauvegarde-AAAA-MM-JJ.json` contenant toutes les données, via la feuille de partage iOS (→ « Enregistrer dans Fichiers » / iCloud Drive).
- **Restaurer** : remplace toutes les données par celles du fichier, après confirmation.
- Rappel discret sur l'écran Mois si la dernière sauvegarde date de plus de 30 jours.
- Le format inclut un numéro de version pour les évolutions futures.

## 6. Choix techniques (choix de Claude, à corriger si besoin)

- HTML/CSS/JavaScript simples (modules ES), **sans étape de compilation**, pour rester facile à héberger et à faire évoluer.
- Stockage : IndexedDB, via une petite couche d'accès.
- Hors ligne : service worker qui met le code en cache ; `manifest.webmanifest` + icônes pour l'installation.
- Tests automatisés (Node, `node --test`) sur la logique pure : lecture CSV, doublons, classement, calculs du mois.
- Hébergement : site statique (GitHub Pages proposé). Nécessite un compte GitHub de l'utilisateur, ou une autre solution statique HTTPS.
- Montants stockés en **centimes entiers** pour éviter les erreurs d'arrondi.
- Thème clair/sombre suivant le réglage de l'iPhone.

## 7. Laissé au constructeur

- Mise en page détaillée, couleurs, icônes des postes.
- Heuristique exacte de création d'une règle à partir d'un libellé (ex. retirer dates, numéros de carte, références).
- Structure interne du code.

## 8. Points ouverts

- **Fichier CSV réel** de Banque Populaire Rives de Paris (données masquées) pour valider le lecteur.
- **Hébergement** : compte GitHub de l'utilisateur pour GitHub Pages, ou autre choix.
