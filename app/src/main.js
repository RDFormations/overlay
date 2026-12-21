// Point d'entrée : lance le serveur et le relance quand il le demande (code 3),
// par exemple après « Enregistrer » dans la page Configuration.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const server = fileURLToPath(new URL('./server.js', import.meta.url));
const args = process.argv.slice(2);

function start() {
  const child = spawn(process.execPath, [server, ...args], { stdio: 'inherit', env: { ...process.env, OVERLAY_SUPERVISED: '1' } });
  const stop = () => child.kill('SIGINT');
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  child.on('exit', (code) => {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    if (code === 3) {
      console.log('\n--- Redémarrage avec la nouvelle configuration ---\n');
      setTimeout(start, 300);
    } else process.exit(code ?? 0);
  });
}
start();
