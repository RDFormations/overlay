// État local du streamer (schéma 4.6) + réglages de la régie + points des pronos.
// Sauvegardé dans data/settings.json. Tout ce qui est ici est « manuel » ou « local ».
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { backupFile, backupJson } from './filebackup.js';
import { ROOT } from './config.js';
import { migrateBanners } from '../shared/banners.js';
import { withDefaults } from '../shared/options.js';

export const DEFAULT_RULES = [
  { id: 'game',    label: 'CS2 au premier plan, en jeu',          obs: 'Jeu',        streamlabs: 'Jeu',        delayMs: 0,    enabled: true },
  { id: 'endmap',  label: 'Fin de map (GSI gameover)',             obs: 'Fin de map', streamlabs: 'Fin de map', delayMs: 4000, enabled: true },
  { id: 'menu',    label: 'CS2 au menu (GSI menu)',                obs: 'Jeu',        streamlabs: 'Jeu',        delayMs: 2000, enabled: true },
  { id: 'desktop', label: 'App de la liste blanche au premier plan', obs: 'Bureau',   streamlabs: 'Bureau',     delayMs: 1500, enabled: true },
  { id: 'private', label: 'App privée ou inconnue au premier plan', obs: 'Privé',     streamlabs: 'Privé',      delayMs: 0,    enabled: true },
  { id: 'brb',     label: 'Aucune activité clavier/souris',        obs: 'BRB',        streamlabs: 'BRB',        delayMs: 300000, enabled: false },
  // manual : jamais choisies par l'auto. La régie attend tant que le streamer y est.
  { id: 'prelive', label: 'Avant le live (à la main)',             obs: 'Prélive',    streamlabs: 'Prélive',    delayMs: 0, enabled: true, manual: true },
  { id: 'fin',     label: 'Fin du live (à la main)',               obs: 'Fin',        streamlabs: 'Fin',        delayMs: 0, enabled: true, manual: true },
  { id: 'web',     label: 'Navigateur seul (à la main)',           obs: 'Navigateur', streamlabs: 'Navigateur', delayMs: 0, enabled: true, manual: true },
  { id: 'cam',     label: 'Webcam plein écran (à la main)',        obs: 'Full cam',   streamlabs: 'Full cam',   delayMs: 0, enabled: true, manual: true },
];

// Son de départ de chaque scène. Jeu, Fin de map et Bureau : tout s'entend. Le micro n'est coupé que sur BRB.
const defaultCuts = () => {
  const cut = (...tracks) => ({ all: false, tracks });
  return { brb: { all: true, tracks: [] }, private: cut('Son Discord'), web: cut('Son CS2'), cam: cut('Son CS2'), prelive: cut('Son CS2', 'Son Discord'), fin: cut('Son CS2', 'Son Discord') };
};

export function defaultSettings() {
  return withDefaults({ // + réglages simples de shared/options.js
    queue: 'premier',
    style: 'origine',
    palettes: {}, // style → palette ; vide = celle par défaut, 'perso' = customColors
    customColors: {}, // style → { bg, text, accent, faceit, loss }
    theme: 'tactique',
    transition: 'bandes', // entre les scènes : bandes, volets ou aucune
    streamerMode: false, // panneau et Configuration : valeurs cachées
    delay: { seconds: 0, preset: 30 }, // délai du stream, en secondes (0 = aucun)
    activeAccountId: 'main',
    autoAccount: true,  // suit le compte Steam utilisé par CS2
    mergeAccounts: true, // les games des autres comptes comptent dans les stats du premier
    accounts: [
      { id: 'main', label: 'Main', steam64: '', faceitNickname: '' },
      { id: 'smurf', label: 'Smurf', steam64: '', faceitNickname: '' },
    ],
    faceitSession: { open: false, startedAt: null, startElo: null },
    modules: { chat: true, cam: true, stats: true, fiche: true, chatSeconds: 0, firstDelay: 3, viewers: true, recap: true, deathKills: true, spotify: true, youtube: false, spotifySeconds: 0, liveFade: true, liveOpacity: 0.5 },
    manual: { dpi: null, aspectLabel: '', monitor: '1920x1080', crosshairShareCode: '' },
    // Bandeaux sous la cam : la liste est dans banner.items (shared/banners.js). title, command et link : ancien réglage, repris dans la liste.
    // every = minutes entre deux passages (0 = toujours affiché), seconds = durée
    banner: { on: true, title: 'Rejoins le Discord', command: '!discord', every: 5, seconds: 20, link: '' },
    // Textes des écrans plein cadre (overlay.html?scene=prive / ?scene=brb)
    scenes: {
      priveTitle: 'Écran masqué',
      priveSub: 'Le jeu reprend dans un instant',
      brbTitle: 'Je reviens',
      brbSub: 'Pause rapide, ne bouge pas',
      preliveTitle: 'Ça commence bientôt',
      preliveSub: 'Installe-toi, dis bonjour dans le chat',
      preliveMinutes: 10, // compte à rebours lancé avec la scène (0 = aucun)
      finTitle: 'Merci d’avoir regardé',
      finSub: 'À la prochaine',
      finNext: '', // prochain live, vide = pas affiché
    },
    // Alerte de follow (src/audience.js). {pseudo} est remplacé. wait : attend la fin du round
    follow: { on: true, title: '{pseudo}', text: 'Merci pour le follow', seconds: 6, place: 'cam', color: 'theme', sound: 'aucun', volume: 50, wait: true },
    // Alerte de sub, réabonnement et abonnement offert. {detail} : « se réabonne : 7 mois »
    subAlert: { on: true, title: '{pseudo}', text: '{detail}', seconds: 8, place: 'cam', color: 'theme', sound: 'aucun', volume: 50, wait: true },
    // Raid et bits : min = nombre de viewers ou de bits à partir duquel l'alerte passe
    raidAlert: { on: true, title: 'Raid de {pseudo}', text: '{detail}', seconds: 12, place: 'cam', color: 'theme', sound: 'aucun', volume: 50, wait: true, min: 1 },
    bitsAlert: { on: true, title: '{pseudo}', text: '{detail}', seconds: 8, place: 'cam', color: 'theme', sound: 'aucun', volume: 50, wait: true, min: 1 },
    // Objectifs à l'écran (shared/goals.js). from = départ de la barre. every = secondes par objectif s'il y en a plusieurs.
    // place : 'plus' = barre en plus sous le bandeau, 'tour' = à tour de rôle avec les bandeaux
    goals: {
      every: 15,
      subs: { on: false, place: 'plus', title: '', target: 0, from: 0 },
      follows: { on: false, place: 'plus', title: '', target: 0, from: 0 },
      premier: { on: false, place: 'plus', title: '', target: 0, from: 0, account: '' }, // vide = premier compte
    },
    // Prédictions Twitch (src/predictions.js). Coupées au départ : elles jouent les points de chaîne des viewers
    predictions: { on: false, title: 'Victoire sur {map} ?', win: 'Oui', lose: 'Non', seconds: 120, current: null },
    notes: { from: null, version: null, read: true }, // nouveautés après une mise à jour (src/notes.js)
    playlist: { url: '', title: '' }, // playlist YouTube de !playlist
    clips: { on: true, min: 3 }, // clip Twitch automatique à partir de N kills dans le round
    // Live en cours (src/liveshow.js)
    live: { startedAt: null, endedAt: null, by: 'app', preliveAt: null, preliveMs: 0, chatters: {}, events: [], records: {} },
    last: { follow: null, sub: null }, // { name, login } des bandeaux « Dernier follow » et « Dernier sub »
    results: [], // dernières games vues par l'appli : { at, map, outcome, queue, account }, pour la série
    loyalty: { people: null }, // login → { name, right, lives, day, at } (src/loyalty.js)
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
    // Son par scène (src/regie/audio.js). cut : scène → pistes coupées. held : pistes que l'appli a coupées, à remettre ensuite
    audio: { on: true, cut: defaultCuts(), held: [] },
    chatGames: {
      mapProno: true,
      roundProno: true,
      emoteRain: true,
      mixedModules: true,
      points: {},
      players: {},
      // Saisons d'un mois. id = saison des points actuels, vide au premier lancement : les points déjà gagnés comptent pour le mois en cours
      season: { on: true, id: '', last: null }, // last : { id, players, top: [{ user, pts }] }
      pointsRules: { map: 3, round: 1, participation: 0, streakEvery: 3, streakBonus: 2 },
      mapPool: ['mirage', 'inferno', 'nuke', 'ancient', 'anubis', 'dust2', 'train'],
    },
  });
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
    this.backupDir = join(dirname(file), 'backups', 'reglages');
    this.data = defaultSettings();
    this.warning = '';
    if (existsSync(file)) {
      try {
        this.data = merge(defaultSettings(), JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
        // Copie à chaque lancement : on peut toujours revenir en arrière (20 dernières gardées).
        try { backupFile(file, this.backupDir, basename(file, '.json')); } catch (e) { console.error(`[settings] copie impossible : ${e.message}`); }
        // une règle ajoutée dans une nouvelle version doit apparaître
        for (const r of DEFAULT_RULES) {
          if (!this.data.regie.rules.find((x) => x.id === r.id)) this.data.regie.rules.push({ ...r });
        }
      } catch (e) {
        // Fichier abîmé : on le met de côté AVANT de repartir des valeurs par défaut,
        // sinon la prochaine sauvegarde l'écraserait.
        let copy = null;
        try { copy = backupFile(file, this.backupDir, `${basename(file, '.json')}-illisible`); } catch {}
        if (!copy) { this.readOnly = true; }
        this.warning = copy
          ? `Réglages illisibles au démarrage : valeurs par défaut. L'ancien fichier est gardé dans ${copy}.`
          : 'Réglages illisibles et copie impossible : rien ne sera enregistré pour ne pas les écraser.';
        console.error(`[settings] ${this.warning} (${e.message})`);
      }
    }
    this.data.banner.items = migrateBanners(this.data.banner);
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
  // Copie d'une partie des réglages avant une action qui l'efface (ex. remise à zéro des points).
  snapshot(prefix, data) {
    return backupJson(data, this.backupDir, prefix);
  }
  save() {
    if (this.readOnly) return;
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
