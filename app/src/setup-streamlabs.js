// En ligne de commande (Configurer-Streamlabs.bat) : demande adresse, port et jeton, teste la connexion,
// l'enregistre, puis sauvegarde et crée / règle les scènes Streamlabs.
//   node src/setup-streamlabs.js --mode nouvelle|completer|ecraser|sauvegarde [--sans-question]
// Même code que les boutons de la page Configuration.
import { createInterface } from 'node:readline';
import { isIPv6 } from 'node:net';
import { loadConfig } from './config.js';
import { Settings } from './settings.js';
import { CONFIG_FILE, saveConfig } from './setup.js';
import { runStreamlabsSetup, withStreamlabs, MODES } from './regie/streamlabs-setup.js';
import { backupStreamlabs } from './regie/streamlabs-backup.js';
import { resolveConnection, testConnection } from './regie/streamlabs-connect.js';

const i = process.argv.indexOf('--mode');
const mode = i > 0 ? process.argv[i + 1] : 'nouvelle';
if (![...MODES, 'sauvegarde'].includes(mode)) {
  console.error(`Mode inconnu « ${mode} ». Choix : ${[...MODES, 'sauvegarde'].join(', ')}`);
  process.exit(2);
}
const config = loadConfig(CONFIG_FILE());

// Pose les questions une par une. Le jeton ne s'affiche jamais à l'écran.
function asker() {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
  const lines = [];
  const waiting = [];
  let closed = false;
  let hidden = false;
  const write = rl._writeToOutput?.bind(rl);
  if (write) rl._writeToOutput = (s) => { if (!hidden) write(s); else if (/^[\r\n]+$/.test(s)) write(s); };
  rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)));
  rl.on('close', () => { closed = true; while (waiting.length) waiting.shift()(null); });
  return {
    async ask(q, secret = false) {
      process.stdout.write(q);
      hidden = secret;
      const l = lines.length ? lines.shift() : closed ? null : await new Promise((r) => waiting.push(r));
      hidden = false;
      if (l === null) { console.log('\nAnnulé, rien n’a été modifié.'); process.exit(1); }
      return l.trim();
    },
    close: () => rl.close(),
  };
}

async function connection() {
  let conn = resolveConnection({}, config.streamlabs);
  if (process.argv.includes('--sans-question')) { await testConnection(conn); return conn; }
  console.log('Connexion à Streamlabs. Les infos sont dans Streamlabs : Paramètres → Contrôle à distance → Afficher les détails.');
  console.log('Streamlabs affiche souvent 192.168… : c’est ce PC vu du réseau. S’il est sur ce PC, 127.0.0.1 suffit.');
  console.log('Appuie sur Entrée pour garder la valeur entre crochets.\n');
  const a = asker();
  for (;;) {
    try {
      const host = await a.ask(`Adresse (URL ou IP) [${conn.host}] : `);
      // adresse complète collée : le port est déjà dedans
      const full = !isIPv6(host) && !host.includes(',') && /:\d{1,5}(\/|$)/.test(host);
      const port = full ? '' : await a.ask(`Port [${conn.port}] : `);
      const token = await a.ask(conn.token ? 'Jeton (caché) [déjà enregistré] : ' : 'Jeton (caché quand tu le colles) : ', true);
      conn = resolveConnection({ host, port, token }, conn);
      console.log(`\nTest de ${conn.host}:${conn.port}…`);
      const r = await testConnection(conn);
      console.log(`  OK  Streamlabs répond (${r.scenes.length} scène${r.scenes.length > 1 ? 's' : ''})\n`);
      a.close();
      return conn;
    } catch (e) {
      console.log(`  !!  ${e.message}\n\nRecommence, ou ferme cette fenêtre pour annuler.\n`);
    }
  }
}

try {
  const conn = await connection();
  if (conn.url !== config.streamlabs.url || conn.token !== config.streamlabs.token) {
    await saveConfig({ streamlabs: { host: conn.url, port: conn.port, token: conn.token } });
    config.streamlabs = { url: conn.url, token: conn.token };
    console.log('Connexion enregistrée. Si l’overlay est déjà ouvert, ferme-le et relance-le pour qu’il l’utilise.\n');
  }
  if (mode === 'sauvegarde') {
    const b = await withStreamlabs({ config }, (sl) => backupStreamlabs({ sl, label: 'manuel' }));
    console.log(`Sauvegarde faite : data\\backups\\${b.name}\n  (${b.contents.join(', ')})`);
  } else {
    const { report, warn, backup } = await runStreamlabsSetup({ config, settings: new Settings().data, mode });
    console.log(`Sauvegarde faite avant : data\\backups\\${backup}\n`);
    console.log('Scènes Streamlabs :');
    for (const l of report) console.log(`  OK  ${l}`);
    for (const l of warn) console.log(`  !!  ${l}`);
    console.log('\nL’overlay doit tourner (raccourci Overlay CS2) pour que les sources Navigateur affichent quelque chose.');
  }
  process.exit(0);
} catch (e) {
  console.error(`Rien n’a été modifié dans Streamlabs : ${e.message}`);
  process.exit(1);
}
