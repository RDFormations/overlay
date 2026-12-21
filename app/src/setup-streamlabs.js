// En ligne de commande (Configurer-Streamlabs.bat) : sauvegarde puis crée / règle les scènes Streamlabs.
//   node src/setup-streamlabs.js --mode nouvelle|completer|ecraser|sauvegarde
// Même code que les boutons de la page Configuration.
import { loadConfig } from './config.js';
import { Settings } from './settings.js';
import { runStreamlabsSetup, withStreamlabs, MODES } from './regie/streamlabs-setup.js';
import { backupStreamlabs } from './regie/streamlabs-backup.js';

const i = process.argv.indexOf('--mode');
const mode = i > 0 ? process.argv[i + 1] : 'nouvelle';
if (![...MODES, 'sauvegarde'].includes(mode)) {
  console.error(`Mode inconnu « ${mode} ». Choix : ${[...MODES, 'sauvegarde'].join(', ')}`);
  process.exit(2);
}
const config = loadConfig();
if (!config.streamlabs.token) {
  console.error('Pas de jeton Streamlabs : colle-le dans la page Configuration, étape 4 (Streamlabs → Paramètres → Contrôle à distance).');
  process.exit(1);
}
try {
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
  console.error(`Rien n’a été modifié : ${e.message}`);
  process.exit(1);
}
