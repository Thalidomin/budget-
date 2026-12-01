// aliases : noms de catégories bancaires qui correspondent à ce poste (import CSV).
const C = (id, name, type, icon, aliases = []) => ({ id, name, type, icon, aliases });

export function defaultCategories() {
  return [
    C('salaire', 'Salaire', 'revenu', '💼', ['Salaire', 'Salaires', 'Revenus du travail']),
    C('autres-revenus', 'Autres revenus', 'revenu', '💶'),
    C('logement', 'Loyer / Crédit immo', 'fixe', '🏠', ['Loyer', 'Logement', 'Crédit immobilier', 'Prêt immobilier']),
    C('energie', 'Électricité / Gaz', 'fixe', '⚡', ['Électricité', 'Gaz', 'Énergie', 'Eau', 'Électricité / Gaz']),
    C('telecom', 'Internet / Mobile', 'fixe', '📶', ['Téléphone', 'Internet', 'Téléphonie', 'Mobile', 'Internet / Téléphone']),
    C('assurances', 'Assurances', 'fixe', '🛡️', ['Assurance', 'Assurances', 'Mutuelle']),
    C('abonnements', 'Abonnements', 'fixe', '🔁', ['Abonnement', 'Abonnements']),
    C('credit', 'Crédit conso', 'fixe', '🏦', ['Crédit', 'Crédit consommation', 'Prêt']),
    C('impots', 'Impôts', 'fixe', '🧾', ['Impôts', 'Impôts et taxes', 'Taxes']),
    C('courses', 'Courses', 'variable', '🛒', ['Alimentation', 'Supermarché', 'Hypermarché', 'Courses', 'Alimentation / Supermarché']),
    C('transports', 'Carburant / Transports', 'variable', '🚗', ['Carburant', 'Transport', 'Transports', 'Auto', 'Auto / Moto', 'Péage', 'Parking']),
    C('restaurants', 'Restaurants', 'variable', '🍽️', ['Restaurant', 'Restaurants', 'Restauration', 'Bars / Restaurants', 'Fast-food']),
    C('loisirs', 'Loisirs', 'variable', '🎉', ['Loisirs', 'Cinéma', 'Sorties', 'Culture', 'Sport', 'Voyages', 'Vacances']),
    C('sante', 'Santé', 'variable', '🩺', ['Santé', 'Pharmacie', 'Médecin', 'Frais médicaux']),
    C('vetements', 'Vêtements', 'variable', '👕', ['Vêtements', 'Habillement', 'Shopping']),
    C('maison', 'Maison', 'variable', '🛠️', ['Maison', 'Bricolage', 'Ameublement', 'Équipement maison']),
    C('cadeaux', 'Cadeaux', 'variable', '🎁', ['Cadeaux', 'Dons']),
    C('divers', 'Divers', 'variable', '📦'),
    C('placement', 'Placement', 'epargne', '🐷', ['Épargne', 'Placement', 'Placements', 'Livret', 'Assurance vie']),
    C('virement', 'Virement interne', 'virement', '🔄', ['Virement interne', 'Virements internes']),
  ];
}
