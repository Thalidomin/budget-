export const STORES = ['accounts', 'categories', 'plans', 'operations', 'rules', 'meta'];

export function buildBackup(data, now = new Date()) {
  const out = {};
  for (const s of STORES) out[s] = data[s] || [];
  return { app: 'budget', version: 1, exportedAt: now.toISOString(), data: out };
}

export function validateBackup(obj) {
  if (!obj || typeof obj !== 'object' || obj.app !== 'budget') return { ok: false, error: "Ce fichier n'est pas une sauvegarde de l'application Budget." };
  if (obj.version !== 1) return { ok: false, error: 'Version de sauvegarde non prise en charge.' };
  if (!obj.data || typeof obj.data !== 'object') return { ok: false, error: 'Sauvegarde incomplète.' };
  for (const s of STORES) {
    if (!Array.isArray(obj.data[s])) return { ok: false, error: `Sauvegarde invalide (${s}).` };
  }
  const data = {};
  for (const s of STORES) data[s] = obj.data[s];
  return { ok: true, data };
}
