// Point d'entrée : lance le serveur et le relance quand il le demande (code 3),
// par exemple après « Enregistrer » dans la page Configuration ou après une mise à jour.
//   --ouvrir : ouvre le panneau dans le navigateur (Lancer.bat)
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { autoUpdate } from './update.js';

const server = fileURLToPath(new URL('./server.js', import.meta.url));
const args = process.argv.slice(2).filter((a) => a !== '--ouvrir');
const config = loadConfig();

function start() {
  const child = spawn(process.execPath, [server, ...args], { stdio: 'inherit', env: { ...process.env, OVERLAY_SUPERVISED: '1' } });
  const stop = () => child.kill('SIGINT');
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  child.on('exit', (code) => {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    if (code === 3) {
      console.log('\n--- Redémarrage ---\n');
      setTimeout(start, 300);
    } else process.exit(code ?? 0);
  });
}

// Option « mettre à jour au lancement » : jamais pendant le live, et jamais bloquant (pas d'Internet = on démarre)
if (config.update.auto && !args.includes('--demo')) await autoUpdate(config.update);
start();
if (process.argv.includes('--ouvrir') && process.platform === 'win32') {
  setTimeout(() => spawn('cmd', ['/c', 'start', '', `http://127.0.0.1:${config.port}/`], { stdio: 'ignore', windowsHide: true }).on('error', () => {}), 1500);
}
