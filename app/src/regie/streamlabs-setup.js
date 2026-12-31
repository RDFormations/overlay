// Crée et règle les scènes de l'overlay dans Streamlabs Desktop, par l'API Remote Control.
// Une sauvegarde est faite AVANT toute modification (voir streamlabs-backup.js).
//
// Six modes :
//  - "nouvelle"  : nouvelle collection de scènes « Overlay CS2 ». Ta collection actuelle n'est pas touchée,
//                  tu repasses dessus quand tu veux (menu des collections de scènes de Streamlabs).
//  - "completer" : dans la collection actuelle, sans rien écraser. Les scènes absentes sont créées complètes,
//                  les scènes existantes reçoivent seulement la source « Overlay CS2 · … » (au-dessus).
//  - "animation" : ajoute seulement la source de l'animation, tout en haut des scènes de l'overlay qui existent.
//  - "eco"       : change seulement deux réglages (images/s, arrêt quand la source est cachée) des sources
//                  de l'overlay qui existent, selon « Économie de GPU ». Aucune scène n'est touchée.
//  - "audio"     : une piste de son par application (CS2, Discord, musique, navigateur) dans les scènes de
//                  l'overlay, puis « Audio du bureau » est coupé pour ne pas entendre deux fois la même chose.
//  - "ecraser"   : dans la collection actuelle, les 9 scènes de l'overlay sont refaites de zéro
//                  (les autres scènes ne sont pas touchées).
import { Streamlabs } from './streamlabs.js';
import { OVERLAY_PREFIX } from './streamlabs-names.js';
import { backupStreamlabs } from './streamlabs-backup.js';

export const MODES = ['nouvelle', 'completer', 'ecraser', 'animation', 'eco', 'audio'];
export const ANIMATION = `${OVERLAY_PREFIX}Animation`;
export const COLLECTION_NAME = 'Overlay CS2';

// Repères en 1920×1080, les mêmes que dans overlay.css
const CAM_RECT = { jeu: { x: 24, y: 600, w: 312, h: 186 }, prive: { x: 96, y: 400, w: 640, h: 360 }, plein: { x: 0, y: 0, w: 1920, h: 1080 } };
// Fenêtre : « titre:classe:programme ». Priorité 2 : c'est le programme qui compte, le titre peut changer.
export const BROWSERS = {
  chrome: 'Chrome:Chrome_WidgetWin_1:chrome.exe', edge: 'Edge:Chrome_WidgetWin_1:msedge.exe', firefox: 'Firefox:MozillaWindowClass:firefox.exe',
  opera: 'Opera:Chrome_WidgetWin_1:opera.exe', brave: 'Brave:Chrome_WidgetWin_1:brave.exe',
};
const appSounds = (browser) => [['Son CS2', 'Counter-Strike 2:SDL_app:cs2.exe'], ['Son Discord', 'Discord:Chrome_WidgetWin_1:Discord.exe'], ['Son Musique', 'Spotify:Chrome_WidgetWin_1:Spotify.exe'], ['Son Navigateur', BROWSERS[browser]]];
const WEBCAM_TYPES = ['dshow_input', 'av_capture_input', 'v4l2_input'];

export function sceneNames(settings) {
  const rules = settings?.regie?.rules || [];
  const pick = (id, def) => (rules.find((r) => r.id === id)?.streamlabs || '').trim() || def;
  return {
    jeu: pick('game', 'Jeu'),
    finmap: pick('endmap', 'Fin de map'),
    bureau: pick('desktop', 'Bureau'),
    prive: pick('private', 'Privé'),
    brb: pick('brb', 'BRB'),
    prelive: pick('prelive', 'Prélive'),
    fin: pick('fin', 'Fin'),
    web: pick('web', 'Navigateur'),
    cam: pick('cam', 'Full cam'),
  };
}

const res = (kind, obj) => obj?.resourceId || `${kind}["${obj.id}"]`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function setupStreamlabs(sl, { baseUrl, names, mode = 'completer', eco = false, browser: app = 'chrome', fitWait = 800 }) {
  if (!MODES.includes(mode)) throw new Error(`mode inconnu : ${mode}`);
  const report = [];
  const warn = [];
  let touched = false;
  const call = (m, r, a) => {
    if (/^(create|load|add|remove|set|update|make)/.test(m)) touched = true;
    return sl.call(m, r, a);
  };
  try { return await run(); } catch (e) {
    sl.forget?.();
    e.touched = touched;
    throw e;
  }

  async function run() {
  const sources = async () => (await call('getSources', 'SourcesService')) || [];

  // Webcam de la collection actuelle (avec ses réglages, pour la recopier dans une nouvelle collection)
  let all = await sources();
  let webcam = all.find((s) => WEBCAM_TYPES.includes(s.type)) || null;
  if (webcam) webcam = { ...webcam, settings: await call('getSettings', res('Source', webcam)).catch(() => ({})) };

  if (mode === 'nouvelle') {
    const existing = ((await call('collections', 'SceneCollectionsService').catch(() => [])) || []).map((c) => c.name);
    let name = COLLECTION_NAME;
    for (let i = 2; existing.includes(name); i++) name = `${COLLECTION_NAME} (${i})`;
    const col = await call('create', 'SceneCollectionsService', [{ name }]);
    if (col?.id) await call('load', 'SceneCollectionsService', [col.id]).catch(() => {});
    await wait(1500); // le temps que Streamlabs charge la collection
    report.push(`Collection « ${name} » créée et activée (l’ancienne est intacte dans le menu des collections)`);
    all = []; // collection neuve : aucune de nos sources
  }

  // Collection neuve : une seule scène vide, celle qui est affichée. Pas besoin de getScenes (limité).
  let scenes = null;
  if (mode === 'nouvelle') {
    const n = await call('getSceneNames', 'ScenesService').catch(() => null);
    const id = n?.length === 1 ? await call('activeSceneId', 'ScenesService').catch(() => null) : null;
    if (id) scenes = [{ id, name: n[0] }];
    else if (n?.length === 0) scenes = [];
  }
  if (mode === 'eco') scenes = []; // les scènes ne servent pas
  scenes ||= sl.getScenes ? await sl.getScenes() : (await call('getScenes', 'ScenesService')) || [];
  const findScene = (name) => scenes.find((s) => s.name === name);
  const findSource = (name) => all.find((s) => s.name === name);

  async function placeCam(item, rect) {
    const w = webcam.width || 1920;
    const h = webcam.height || 1080;
    const k = Math.max(rect.w / w, rect.h / h); // remplit le cadre, le surplus est rogné
    const cropX = Math.max(0, Math.round((w * k - rect.w) / k / 2));
    const cropY = Math.max(0, Math.round((h * k - rect.h) / k / 2));
    await call('setTransform', res('SceneItem', item), [{ position: { x: rect.x, y: rect.y }, scale: { x: k, y: k }, crop: { left: cropX, right: cropX, top: cropY, bottom: cropY } }]);
  }

  // Source réutilisée si elle existe déjà (même nom), sinon créée dans la scène
  async function ensureSource(scene, name, type, settings, { update = false } = {}) {
    const sceneRes = res('Scene', scene);
    const items = (await call('getItems', sceneRes)) || [];
    const existing = findSource(name);
    if (existing) {
      if (update) await call('updateSettings', res('Source', existing), [settings]);
      const inScene = items.find((i) => i.sourceId === existing.id);
      if (inScene) return { item: inScene, created: false };
      return { item: await call('addSource', sceneRes, [existing.id]), created: true };
    }
    const item = await call('createAndAddSource', sceneRes, [name, type, settings]);
    if (item?.sourceId) all.push({ id: item.sourceId, name, type });
    else all = await sources();
    return { item, created: true };
  }

  // Économie : 30 images/s, et les pages hors jeu sont déchargées quand on ne les voit pas.
  // fps ne compte que si fps_custom est coché ; sinon la source suit les images/s du stream.
  let split = !!findSource('Son CS2');
  const sounds = appSounds(BROWSERS[app] ? app : 'chrome');
  const power = (scene) => (eco ? { fps: 30, fps_custom: true, shutdown: scene !== 'jeu' } : { fps: 60, fps_custom: false, shutdown: false });
  const browser = (scene) => ({
    url: `${baseUrl}/overlay.html?scene=${scene}`,
    width: 1920,
    height: 1080,
    ...power(scene),
    restart_when_active: scene === 'brb', // BRB : le chrono repart quand la scène s'affiche
    reroute_audio: split, // son par application : les alertes ont leur propre piste
  });
  const GAME = { capture_mode: 'window', window: 'Counter-Strike 2:SDL_app:cs2.exe', priority: 2, capture_cursor: false };
  const WEB = { window: BROWSERS[app] || BROWSERS.chrome, priority: 2, method: 2, cursor: true, client_area: true };
  const SCREEN = { monitor: 0, capture_cursor: true };

  let webMade = false;
  const plan = [
    { key: 'jeu', capture: ['Capture CS2', 'game_capture', GAME], overlay: 'Overlay CS2 · Jeu', overlayScene: 'jeu', cam: 'jeu' },
    { key: 'finmap', capture: ['Capture CS2', 'game_capture', GAME], overlay: 'Overlay CS2 · Jeu', overlayScene: 'jeu', cam: 'jeu' },
    { key: 'bureau', capture: ['Écran principal', 'monitor_capture', SCREEN], overlay: 'Overlay CS2 · Bureau', overlayScene: 'bureau', cam: 'jeu' },
    { key: 'prive', capture: null, overlay: 'Overlay CS2 · Privé', overlayScene: 'prive', cam: 'prive' },
    { key: 'brb', capture: null, overlay: 'Overlay CS2 · BRB', overlayScene: 'brb', cam: null },
    { key: 'prelive', capture: null, overlay: 'Overlay CS2 · Prélive', overlayScene: 'prelive', cam: null },
    { key: 'fin', capture: null, overlay: 'Overlay CS2 · Fin', overlayScene: 'fin', cam: null },
    // Le navigateur seul : jamais la capture de l'écran entier
    { key: 'web', capture: ['Navigateur web', 'window_capture', WEB], fit: true, overlay: 'Overlay CS2 · Navigateur', overlayScene: 'web', cam: null },
    { key: 'cam', capture: null, overlay: 'Overlay CS2 · Full cam', overlayScene: 'cam', cam: 'plein', camUnder: true },
  ];

  if (mode === 'eco') {
    for (const p of plan.filter((x, i) => plan.findIndex((y) => y.overlay === x.overlay) === i)) {
      const src = findSource(p.overlay);
      if (!src) continue;
      await call('updateSettings', res('Source', src), [power(p.overlayScene)]);
      report.push(`« ${p.overlay} » : ${eco ? `30 images/s${p.overlayScene === 'jeu' ? '' : ', déchargé quand la scène est cachée'}` : 'réglages normaux'}`);
    }
    if (!report.length) warn.push('Aucune source de l’overlay dans cette collection : passe sur la bonne collection dans Streamlabs, puis recommence.');
    return { report, warn };
  }

  // Ajoute à une scène les pistes de son par application, si elles existent (create : ou les crée)
  async function addSounds(scene, create) {
    let n = 0;
    for (const [name, window] of sounds) if (create || findSource(name)) n += (await ensureSource(scene, name, 'wasapi_process_output_capture', { window, priority: 2 })).created;
    return n;
  }
  if (mode === 'audio') {
    const mine = plan.map((p) => findScene(names[p.key])).filter(Boolean);
    if (!mine.length) return { report, warn: ['Aucune scène de l’overlay dans cette collection : passe sur la bonne collection dans Streamlabs, puis recommence.'] };
    for (const s of mine) report.push(`« ${s.name} » : ${await addSounds(s, true) ? 'pistes CS2, Discord, musique et navigateur ajoutées' : 'pistes déjà là'}`);
    split = true;
    for (const name of new Set(plan.map((p) => p.overlay))) {
      const src = findSource(name);
      if (src) await call('updateSettings', res('Source', src), [{ reroute_audio: true }]);
    }
    report.push('Sons d’alerte de l’overlay : envoyés au stream par leur propre piste');
    // « Audio du bureau » n'est coupé que si Streamlabs montre bien toutes les nouvelles pistes
    const audio = (await call('getSources', 'AudioService')) || [];
    const missing = sounds.filter(([n]) => !audio.some((a) => a.sourceId === findSource(n)?.id)).map(([n]) => n);
    if (missing.length) warn.push(`Streamlabs ne montre pas de son pour : ${missing.join(', ')}. « Audio du bureau » est resté allumé pour que ton stream garde du son.`);
    else {
      const desk = (await sources()).filter((s) => s.type === 'wasapi_output_capture');
      for (const s of desk) { await call('setMuted', `AudioSource["${s.id}"]`, [true]); report.push(`« ${s.name} » coupé : sinon tout s’entendrait en double`); }
      warn.push('Avant ton live, lance CS2, Discord et ta musique, et regarde que chaque piste bouge dans le mixeur de Streamlabs. Si ça ne marche pas : rallume « Audio du bureau ».');
      return { report, warn, muted: desk.map((s) => s.id) };
    }
    return { report, warn };
  }

  // Une seule source pour toutes les scènes : affichée avant et après le changement, elle ne s'arrête jamais.
  // Toujours ajoutée en dernier, donc au-dessus de tout, webcam comprise.
  const animate = (scene) => ensureSource(scene, ANIMATION, 'browser_source', { url: `${baseUrl}/transition.html`, width: 1920, height: 1080, fps: 60, shutdown: false, restart_when_active: false, reroute_audio: false }, { update: true });

  // Ordre de bas en haut : capture, overlay, webcam (le cadre de la cam est autour, pas dessus), animation.
  // Full cam : la webcam passe sous l'overlay, sinon elle cacherait le chat.
  async function fill(scene, p) {
    const cam = async () => {
      if (!p.cam || !webcam) return;
      const { item } = await ensureSource(scene, webcam.name, webcam.type, webcam.settings || {});
      await placeCam(item, CAM_RECT[p.cam]);
    };
    if (p.capture) {
      const { item } = await ensureSource(scene, ...p.capture);
      if (p.fit) { await wait(fitWait); await call('fitToScreen', res('SceneItem', item)).catch(() => {}); } // sinon : à ajuster à la main, voir l'avertissement
    }
    if (p.camUnder) await cam();
    await ensureSource(scene, p.overlay, 'browser_source', browser(p.overlayScene), { update: true });
    if (!p.camUnder) await cam();
    await addSounds(scene);
    await animate(scene);
    if (p.key === 'web') webMade = true;
    return `${p.capture ? `${p.capture[0]}, ` : ''}overlay${p.cam && webcam ? ', webcam' : ''}`;
  }

  for (const p of plan) {
    const name = names[p.key];
    const old = findScene(name);
    if (mode === 'animation') {
      if (!old) continue;
      report.push(`« ${name} » : animation ${(await animate(old)).created ? 'ajoutée au-dessus' : 'déjà là'}, le reste n’est pas touché`);
    } else if (!old) {
      const scene = await call('createScene', 'ScenesService', [name]);
      scenes.push(scene);
      report.push(`« ${name} » créée (${await fill(scene, p)})`);
    } else if (mode === 'ecraser') {
      // Nouvelle scène complète d'abord, puis on retire l'ancienne et on renomme : jamais zéro scène
      const tmp = await call('createScene', 'ScenesService', [`${name} · nouveau`]);
      const what = await fill(tmp, p);
      await call('removeScene', 'ScenesService', [old.id]);
      await call('setName', res('Scene', tmp), [name]);
      scenes.splice(scenes.indexOf(old), 1, { ...tmp, name });
      report.push(`« ${name} » remplacée (${what})`);
    } else {
      const ov = await ensureSource(old, p.overlay, 'browser_source', browser(p.overlayScene), { update: true });
      await animate(old);
      report.push(`« ${name} » existait : overlay et animation ${ov.created ? 'ajoutés au-dessus' : 'à jour'}, le reste n’est pas touché`);
    }
  }

  // Nouvelle collection : la scène vide créée par défaut par Streamlabs ne sert à rien
  if (mode === 'nouvelle') {
    const ours = new Set(Object.values(names));
    for (const s of [...scenes]) {
      if (ours.has(s.name)) continue;
      const items = (await call('getItems', res('Scene', s)).catch(() => [])) || [];
      if (!items.length) await call('removeScene', 'ScenesService', [s.id]).then(() => scenes.splice(scenes.indexOf(s), 1), () => {});
    }
    const jeu = scenes.find((s) => s.name === names.jeu);
    if (jeu) await call('makeSceneActive', 'ScenesService', [jeu.id]).catch(() => {});
  }

  if (mode === 'animation' && !report.length) warn.push('Aucune scène de l’overlay dans cette collection : passe sur la bonne collection dans Streamlabs, puis recommence.');
  if (webMade) warn.push('Scène Navigateur : ouvre ton navigateur et regarde qu’il remplit l’image. Sinon, dans Streamlabs, double-clique « Navigateur web » pour choisir la fenêtre, puis clic droit → Transformer → Ajuster à l’écran.');
  if (!webcam && mode !== 'animation') warn.push('Aucune webcam trouvée dans Streamlabs : ajoute-la à la main (positions dans le README).');
  await sl.remember?.(scenes).catch(() => {});
  return { report, warn };
  }
}

// Utilise la connexion de la régie si elle est ouverte, sinon en ouvre une le temps du réglage.
export async function withStreamlabs({ config, client }, fn) {
  let sl = client;
  let temp = false;
  if (!sl?.connected) {
    sl = new Streamlabs({ ...config.streamlabs, light: true });
    temp = true;
    sl.start();
    const t0 = Date.now();
    while (!sl.connected && !sl.lastError && Date.now() - t0 < 8000) await wait(200);
    if (!sl.connected) {
      sl.stop();
      throw new Error(sl.lastError || 'Streamlabs injoignable : ouvre Streamlabs Desktop et vérifie le jeton (page Configuration).');
    }
  }
  try {
    return await fn(sl);
  } finally {
    if (temp) sl.stop();
    else await sl.refresh().catch(() => {});
  }
}

// Sauvegarde puis réglage. La sauvegarde est obligatoire : si elle échoue, rien n'est modifié.
export async function runStreamlabsSetup({ config, settings, client, mode = 'completer' }) {
  return withStreamlabs({ config, client }, async (sl) => {
    const backup = await backupStreamlabs({ sl, label: `avant-${mode}` });
    let out;
    try { out = await setupStreamlabs(sl, { baseUrl: `http://127.0.0.1:${config.port}`, names: sceneNames(settings), mode, eco: !!settings.eco?.on, browser: settings.web?.browser }); } catch (e) {
      throw new Error(e.touched ? `Arrêt en cours de route : ${e.message} Une partie des scènes a pu être créée. La sauvegarde ${backup.name} permet de revenir en arrière.` : `Rien n’a été modifié : ${e.message}`);
    }
    return { ...out, backup: backup.name };
  });
}
