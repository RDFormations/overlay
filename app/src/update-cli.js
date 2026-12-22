// Mettre-a-jour.bat : marche que l'overlay soit ouvert ou fermé, même si une page ne s'affiche plus.
import { loadConfig } from './config.js';
import { checkUpdate, runUpdate } from './update.js';

const config = loadConfig();
const base = `http://127.0.0.1:${config.port}`;
const post = async (name) => {
  const r = await fetch(`${base}/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || `erreur ${r.status}`);
  return j;
};
const running = await fetch(`${base}/state.json`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);

try {
  console.log('Recherche d’une nouvelle version…');
  const c = running ? await post('updateCheck') : await checkUpdate(config.update);
  if (c.upToDate) {
    console.log('Tu as déjà la dernière version.');
  } else {
    console.log(`Nouvelle version : ${c.latest.message}\nTéléchargement et installation…`);
    // Overlay ouvert : c'est lui qui se met à jour, puis redémarre tout seul
    const r = running ? await post('updateRun') : await runUpdate(config.update);
    console.log(`\nC’EST À JOUR. Ta configuration et tes réglages sont gardés.\nCopie de sécurité : ${r.backup}`);
    if (!running) console.log('Lance « Overlay CS2 » quand tu veux.');
    else console.log(r.restarting ? 'L’overlay redémarre tout seul.' : 'Ferme la fenêtre de l’overlay et relance-la.');
  }
  process.exitCode = 0;
} catch (e) {
  console.error(`La mise à jour a échoué : ${e.message}`);
  process.exitCode = 1;
}
