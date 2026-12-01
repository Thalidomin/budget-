# Budget mensuel

Web app pour iPhone : planifier son budget du mois (revenus, charges fixes, enveloppes) et le comparer au réel, en saisissant ses dépenses ou en important le relevé CSV de la Banque Populaire.

**Vos données restent sur votre iPhone.** Il n'y a pas de serveur ni de compte. Le code de l'appli est hébergé en ligne uniquement pour pouvoir l'installer.

## Mettre l'appli en ligne (une seule fois)

L'iPhone ne peut installer une web app que depuis une adresse en `https://`. Le plus simple est GitHub Pages, qui est gratuit :

1. Créez un compte sur github.com, puis un dépôt (par exemple `budget`), public ou privé selon votre offre.
2. Envoyez-y le contenu de ce dossier.
3. Dans le dépôt, ouvrez **Settings → Pages**, choisissez *Deploy from a branch*, puis la branche `main` et le dossier `/ (root)`.
4. Au bout d'une minute, l'appli est disponible à l'adresse `https://<votre-nom>.github.io/budget/`.

## Installer sur l'iPhone

1. Ouvrez l'adresse dans **Safari**.
2. Touchez **Partager**, puis **Sur l'écran d'accueil**.
3. Lancez ensuite l'appli depuis son icône. Elle fonctionne hors connexion.

## Utilisation

- **Cadre** : saisissez vos revenus, vos charges fixes (avec leur jour de prélèvement) et vos enveloppes. Le cadre est recopié automatiquement le mois suivant.
- **Placement** : dans le Cadre, la ligne « Possible de mettre de côté » indique ce qu'il reste une fois les charges fixes et les enveloppes prévues. Indiquez dans « Placement » combien vous comptez mettre de côté, puis rangez vos virements vers le livret dans ce poste pour suivre ce qui a vraiment été placé.
- **+** : saisie rapide d'une dépense ou d'une rentrée.
- **Mois** : pour chaque poste, ce qui était prévu, ce qui est dépensé et ce qu'il reste, avec la prévision de fin de mois. Touchez un poste pour voir ses opérations.
- **Réglages → Importer un relevé** : dans l'appli ou le site Banque Populaire, exportez vos opérations au format **CSV**, puis choisissez le fichier. L'aperçu signale les doublons (opérations déjà importées ou déjà saisies à la main). Quand vous classez une opération importée, l'appli propose de retenir la règle pour les prochaines fois.
- **Réglages → Exporter une sauvegarde** : à faire régulièrement, vers Fichiers ou iCloud Drive. **Si vous supprimez l'appli, vos données sont effacées.** Utilisez **Restaurer** pour les récupérer, par exemple sur un nouvel iPhone.

## Développement

Il n'y a aucune dépendance ni étape de compilation.

- Tests : `npm test` (Node 18 ou plus).
- Essai local : `python3 -m http.server 8000`, puis ouvrir http://localhost:8000.
- Après une modification, incrémentez `CACHE` dans `sw.js` (`budget-v2`…) pour que les iPhones récupèrent la nouvelle version. Elle s'applique au lancement suivant.
