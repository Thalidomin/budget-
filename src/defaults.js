const C = (id, name, type, icon) => ({ id, name, type, icon });

export function defaultCategories() {
  return [
    C('salaire', 'Salaire', 'revenu', '💼'),
    C('autres-revenus', 'Autres revenus', 'revenu', '💶'),
    C('logement', 'Loyer / Crédit immo', 'fixe', '🏠'),
    C('energie', 'Électricité / Gaz', 'fixe', '⚡'),
    C('telecom', 'Internet / Mobile', 'fixe', '📶'),
    C('assurances', 'Assurances', 'fixe', '🛡️'),
    C('abonnements', 'Abonnements', 'fixe', '🔁'),
    C('credit', 'Crédit conso', 'fixe', '🏦'),
    C('impots', 'Impôts', 'fixe', '🧾'),
    C('courses', 'Courses', 'variable', '🛒'),
    C('transports', 'Carburant / Transports', 'variable', '🚗'),
    C('restaurants', 'Restaurants', 'variable', '🍽️'),
    C('loisirs', 'Loisirs', 'variable', '🎉'),
    C('sante', 'Santé', 'variable', '🩺'),
    C('vetements', 'Vêtements', 'variable', '👕'),
    C('maison', 'Maison', 'variable', '🛠️'),
    C('cadeaux', 'Cadeaux', 'variable', '🎁'),
    C('divers', 'Divers', 'variable', '📦'),
    C('virement', 'Virement interne', 'virement', '🔄'),
  ];
}
