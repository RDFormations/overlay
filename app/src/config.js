// Lit config.json (clés, ports, chemins). Jamais envoyé à l'overlay ni au chat.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const DEFAULTS = {
  port: 4177,
  publicPort: 4178,
  gsiToken: '',
  faceitApiKey: '',
  leetifyApiKey: '',
  twitchChannel: '',
  streamerName: '',
  cs2CfgDir: '',
  obs: { url: 'ws://127.0.0.1:4455', password: '' },
  streamlabs: { url: 'ws://127.0.0.1:59650/api/websocket', token: '' },
  twitch: { clientId: '', accessToken: '', refreshToken: '' }, // clips : rempli par Configuration → Twitch
  nightbot: { clientId: '', clientSecret: '', accessToken: '', refreshToken: '' }, // Configuration → Nightbot
  spotify: { clientId: '', accessToken: '', refreshToken: '' }, // Configuration → Spotify
  phone: { on: false, port: 4179, code: '', key: '' }, // Configuration → Téléphone
  tunnel: { mode: 'aucun', token: '', url: '', exe: '' },
  update: { repo: 'RDFormations/overlay', branch: 'main', token: '', auto: false },
};

export function loadConfig(file = join(ROOT, 'config.json')) {
  let user = {};
  if (existsSync(file)) {
    try {
      user = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); // BOM ajouté par le Bloc-notes
    } catch (e) {
      console.error(`[config] config.json illisible : ${e.message}`);
    }
  } else {
    console.warn('[config] config.json absent : copie config.example.json en config.json. On démarre avec les valeurs par défaut.');
  }
  return {
    ...DEFAULTS,
    ...user,
    obs: { ...DEFAULTS.obs, ...(user.obs || {}) },
    streamlabs: { ...DEFAULTS.streamlabs, ...(user.streamlabs || {}) },
    twitch: { ...DEFAULTS.twitch, ...(user.twitch || {}) },
    nightbot: { ...DEFAULTS.nightbot, ...(user.nightbot || {}) },
    spotify: { ...DEFAULTS.spotify, ...(user.spotify || {}) },
    phone: { ...DEFAULTS.phone, ...(user.phone || {}) },
    tunnel: { ...DEFAULTS.tunnel, ...(user.tunnel || {}) },
    update: { ...DEFAULTS.update, ...(user.update || {}) },
  };
}
