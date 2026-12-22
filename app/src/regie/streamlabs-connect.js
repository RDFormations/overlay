// Vérifie adresse + port + jeton AVANT toute action sur Streamlabs. Ne modifie rien.
import { buildStreamlabsUrl, splitStreamlabsUrl, isLocal } from './streamlabs-url.js';
import { withStreamlabs } from './streamlabs-setup.js';

// saved = config.streamlabs : un champ laissé vide reprend la valeur enregistrée.
export function resolveConnection({ host, port, token } = {}, saved = {}) {
  const cur = splitStreamlabsUrl(saved.url);
  const pick = (v, old) => (String(v ?? '').trim() === '' ? old : String(v).trim());
  let url = buildStreamlabsUrl(pick(host, cur.host), pick(port, cur.port));
  const next = splitStreamlabsUrl(url);
  if (saved.url && next.host === cur.host && next.port === cur.port) url = saved.url; // chemin personnalisé gardé
  return { url, ...next, token: pick(token, saved.token || '') };
}

export async function testConnection(conn) {
  const { url, host, port, token } = conn;
  if (!token) throw new Error('Il manque le jeton. Dans Streamlabs : Paramètres → Contrôle à distance → Afficher les détails.');
  try {
    const scenes = await withStreamlabs({ config: { streamlabs: { url, token } } }, (sl) => sl.getSceneNames());
    return { host, port, scenes };
  } catch (e) {
    if (e.limited) throw e;
    throw new Error(/\(jeton \?\)/.test(e.message)
      ? `Streamlabs répond sur ${host}:${port}, mais refuse la connexion : vérifie le jeton.`
      : `Rien ne répond sur ${host}:${port}. Vérifie que Streamlabs est ouvert, que le contrôle à distance est activé, et que l’adresse et le port sont les mêmes que dans Streamlabs.${isLocal(host) ? '' : ' Si Streamlabs est sur ce PC, essaie 127.0.0.1.'}`);
  }
}
