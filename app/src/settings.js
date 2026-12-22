// État local du streamer (schéma 4.6) + réglages de la régie + points des pronos.
// Sauvegardé dans data/settings.json. Tout ce qui est ici est « manuel » ou « local ».
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './config.js';

export const DEFAULT_RULES = [
  { id: 'game',    label: 'CS2 au premier plan, en jeu',          obs: 'Jeu',        streamlabs: 'Jeu',        delayMs: 0,    enabled: true },
  { id: 'endmap',  label: 'Fin de map (GSI gameover)',             obs: 'Fin de map', streamlabs: 'Fin de map', delayMs: 4000, enabled: true },
  { id: 'menu',    label: 'CS2 au menu (GSI menu)',                obs: 'Jeu',        streamlabs: 'Jeu',        delayMs: 2000, enabled: true },
  { id: 'desktop', label: 'App de la liste blanche au premier plan', obs: 'Bureau',   streamlabs: 'Bureau',     delayMs: 1500, enabled: true },
  { id: 'private', label: 'App privée ou inconnue au premier plan', obs: 'Privé',     streamlabs: 'Privé',      delayMs: 0,    enabled: true },
  { id: 'brb',     label: 'Aucune activité clavier/souris',        obs: 'BRB',        streamlabs: 'BRB',        delayMs: 300000, enabled: false },
];

export function defaultSettings() {
  return {
    queue: 'premier',
    activeAccountId: 'main',
    accounts: [
      { id: 'main', label: 'Main', steam64: '', faceitNickname: '' },
      { id: 'smurf', label: 'Smurf', steam64: '', faceitNickname: '' },
    ],
    faceitSession: { open: false, startedAt: null, startElo: null },
    modules: { chat: true, cam: true, stats: true, liveFade: true, liveOpacity: 0.5 },
    manual: { dpi: null, aspectLabel: '', monitor: '1920x1080', crosshairShareCode: '' },
    // Textes des écrans plein cadre (overlay.html?scene=prive / ?scene=brb)
    scenes: {
      priveTitle: 'Écran masqué',
      priveSub: 'Le jeu reprend dans un instant',
      brbTitle: 'Je reviens',
      brbSub: 'Pause rapide, ne bouge pas',
    },
    regie: {
      enabled: false,
      pausedUntil: null,
      manualHold: false,
      obs: false,
      streamlabs: false,
      rules: DEFAULT_RULES.map((r) => ({ ...r })),
      whitelist: ['chrome', 'firefox', 'msedge', 'spotify', 'steam', 'steamwebhelper', 'faceit'],
      privateApps: ['discord', 'outlook', 'thunderbird', 'bitwarden', '1password', 'keepassxc', 'whatsapp', 'telegram'],
      primaryOnly: true,
      ignoreApps: ['obs64', 'obs32', 'obs', 'streamlabs obs', 'streamlabs desktop', 'streamlabs'],
    },
    chatGames: {
      mapProno: true,
      roundProno: true,
      emoteRain: true,
      mixedModules: true,
      points: {},
      players: {},
      pointsRules: { map: 3, round: 1, participation: 0, streakEvery: 3, streakBonus: 2 },
      mapPool: ['mirage', 'inferno', 'nuke', 'ancient', 'anubis', 'dust2', 'train'],
    },
  };
}

function merge(base, over) {
  if (Array.isArray(base) || Array.isArray(over)) return over ?? base;
  if (base && typeof base === 'object' && over && typeof over === 'object') {
    const out = { ...base };
    for (const k of Object.keys(over)) out[k] = merge(base[k], over[k]);
    return out;
  }
  return over === undefined ? base : over;
}

export class Settings {
  constructor(file = join(ROOT, 'data', 'settings.json')) {
    this.file = file;
    this.data = defaultSettings();
    if (existsSync(file)) {
      try {
        this.data = merge(defaultSettings(), JSON.parse(readFileSync(file, 'utf8')));
        // une règle ajoutée dans une nouvelle version doit apparaître
        for (const r of DEFAULT_RULES) {
          if (!this.data.regie.rules.find((x) => x.id === r.id)) this.data.regie.rules.push({ ...r });
        }
      } catch (e) {
        console.error(`[settings] fichier illisible, valeurs par défaut : ${e.message}`);
      }
    }
    this._t = null;
  }
  get activeAccount() {
    return this.data.accounts.find((a) => a.id === this.data.activeAccountId) || this.data.accounts[0];
  }
  account(id) {
    if (!id) return this.activeAccount;
    const k = String(id).toLowerCase().trim();
    return this.data.accounts.find((a) => a.id.toLowerCase() === k || a.label.toLowerCase() === k) || null;
  }
  save() {
    clearTimeout(this._t);
    this._t = setTimeout(() => {
      try {
        writeFileSync(this.file + '.tmp', JSON.stringify(this.data, null, 2));
        renameSync(this.file + '.tmp', this.file);
      } catch (e) {
        console.error(`[settings] sauvegarde impossible : ${e.message}`);
      }
    }, 300);
  }
}
