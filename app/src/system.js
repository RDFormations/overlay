// Réglages Windows depuis la page Configuration : démarrage automatique, raccourci Bureau.
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { INSTALL_ROOT } from './update.js';

const startupLnk = () => join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Overlay CS2.lnk');

// Les chemins passent par des variables d'environnement : pas de souci de guillemets ni d'injection.
function ps(script, env) {
  return new Promise((resolve, reject) => {
    execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], { env: { ...process.env, ...env }, windowsHide: true, timeout: 20_000 }, (err, _o, stderr) => (err ? reject(new Error(String(stderr || err.message).trim().slice(0, 200))) : resolve()));
  });
}
const MAKE_LNK = `$s = New-Object -ComObject WScript.Shell; $l = $s.CreateShortcut($env:OV_LNK); $l.TargetPath = $env:OV_TARGET; $l.Arguments = $env:OV_ARGS; $l.WorkingDirectory = $env:OV_DIR; $l.WindowStyle = [int]$env:OV_STYLE; $l.IconLocation = "$env:SystemRoot\\System32\\shell32.dll,137"; $l.Save()`;

export function systemStatus() {
  const win = process.platform === 'win32';
  return { windows: win, autostart: win && existsSync(startupLnk()), installRoot: INSTALL_ROOT };
}

export async function setAutostart(on) {
  if (process.platform !== 'win32') throw new Error('Windows seulement.');
  const lnk = startupLnk();
  if (on) await ps(MAKE_LNK, { OV_LNK: lnk, OV_TARGET: join(INSTALL_ROOT, 'Lancer.bat'), OV_ARGS: '--silencieux', OV_DIR: INSTALL_ROOT, OV_STYLE: '7' });
  else if (existsSync(lnk)) await ps('Remove-Item -LiteralPath $env:OV_LNK', { OV_LNK: lnk });
  return systemStatus();
}

export async function desktopShortcut() {
  if (process.platform !== 'win32') throw new Error('Windows seulement.');
  await ps(`$d = [Environment]::GetFolderPath('Desktop'); $env:OV_LNK = Join-Path $d 'Overlay CS2.lnk'; ${MAKE_LNK}`, { OV_LNK: '', OV_TARGET: join(INSTALL_ROOT, 'Lancer.bat'), OV_ARGS: '', OV_DIR: INSTALL_ROOT, OV_STYLE: '1' });
  return { ok: true };
}
