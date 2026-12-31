import test from 'node:test';
import assert from 'node:assert/strict';
import { setupStreamlabs, sceneNames } from '../src/regie/streamlabs-setup.js';
import { defaultSettings } from '../src/settings.js';

// Faux Streamlabs : mêmes méthodes et même forme de réponses que l'API Remote Control
function fakeStreamlabs({ scenes = [], sources = [] } = {}) {
  let n = 0;
  const st = { scenes: scenes.map((s) => ({ ...s, items: s.items || [] })), sources: [...sources], calls: [] };
  const scene = (r) => st.scenes.find((s) => `Scene["${s.id}"]` === r);
  const helper = (kind, o) => ({ _type: 'HELPER', resourceId: `${kind}["${o.id}"]`, ...o });
  const addItem = (sc, sourceId) => { const it = { id: `item${++n}`, sourceId, transform: null }; sc.items.push(it); return helper('SceneItem', it); };
  st.call = async (method, resource, args = []) => {
    st.calls.push([method, resource, args]);
    if (resource === 'ScenesService' && method === 'getScenes') return st.scenes.map((s) => helper('Scene', { id: s.id, name: s.name }));
    if (resource === 'ScenesService' && method === 'getSceneNames') return st.scenes.map((s) => s.name);
    if (resource === 'ScenesService' && method === 'activeSceneId') return st.scenes[0]?.id;
    if (resource === 'ScenesService' && method === 'createScene') { const s = { id: `scene${++n}`, name: args[0], items: [] }; st.scenes.push(s); return helper('Scene', { id: s.id, name: s.name }); }
    if (resource === 'SourcesService' && method === 'getSources') return st.sources.map((s) => helper('Source', s));
    if (resource === 'AudioService') return st.sources.filter((s) => /wasapi|browser/.test(s.type) && !st.deaf?.includes(s.name)).map((s) => ({ sourceId: s.id, name: s.name }));
    if (method === 'setMuted') { st.sources.find((s) => `AudioSource["${s.id}"]` === resource).muted = args[0]; return null; }
    if (method === 'getItems') return scene(resource).items.map((i) => helper('SceneItem', i));
    if (method === 'createAndAddSource') { const src = { id: `src${++n}`, name: args[0], type: args[1], settings: args[2], width: 1920, height: 1080 }; st.sources.push(src); return addItem(scene(resource), src.id); }
    if (method === 'addSource') return addItem(scene(resource), args[0]);
    if (method === 'updateSettings') { const s = st.sources.find((x) => `Source["${x.id}"]` === resource); s.settings = { ...s.settings, ...args[0] }; return null; }
    if (method === 'getSettings') return st.sources.find((x) => `Source["${x.id}"]` === resource)?.settings || {};
    if (resource === 'SceneCollectionsService' && method === 'collections') return st.collections || [{ id: 'c1', name: 'Ma collection' }];
    if (resource === 'SceneCollectionsService' && method === 'create') { st.oldScenes = st.scenes; st.oldSources = st.sources; st.scenes = [{ id: 'def', name: 'Scène', items: [] }]; st.sources = []; st.collection = args[0].name; return { id: 'c2', name: args[0].name }; }
    if (resource === 'SceneCollectionsService' && method === 'load') return null;
    if (resource === 'ScenesService' && method === 'removeScene') { st.scenes = st.scenes.filter((x) => x.id !== args[0]); return true; }
    if (resource === 'ScenesService' && method === 'makeSceneActive') { st.active = args[0]; return true; }
    if (method === 'setName') { scene(resource).name = args[0]; return null; }
    if (method === 'setTransform') { for (const sc of st.scenes) for (const i of sc.items) if (`SceneItem["${i.id}"]` === resource) i.transform = args[0]; return null; }
    if (method === 'fitToScreen') return null;
    throw new Error(`méthode inconnue ${method} ${resource}`);
  };
  return st;
}
const names = sceneNames(defaultSettings());
const srcName = (st, id) => st.sources.find((s) => s.id === id)?.name;
const layers = (st, name) => st.scenes.find((s) => s.name === name).items.map((i) => srcName(st, i.sourceId));

test('Streamlabs vide : crée les 9 scènes, dans le bon ordre', async () => {
  const st = fakeStreamlabs({ sources: [{ id: 'cam', name: 'Webcam', type: 'dshow_input', width: 1280, height: 720 }] });
  const out = await setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, mode: 'completer', fitWait: 0 });
  assert.deepEqual(st.scenes.map((s) => s.name), ['Jeu', 'Fin de map', 'Bureau', 'Privé', 'BRB', 'Prélive', 'Fin', 'Navigateur', 'Full cam']);
  assert.deepEqual(layers(st, 'Jeu'), ['Capture CS2', 'Overlay CS2 · Jeu', 'Webcam', 'Overlay CS2 · Animation']);
  assert.deepEqual(layers(st, 'Fin de map'), ['Capture CS2', 'Overlay CS2 · Jeu', 'Webcam', 'Overlay CS2 · Animation']); // sources partagées
  assert.deepEqual(layers(st, 'Bureau'), ['Écran principal', 'Overlay CS2 · Bureau', 'Webcam', 'Overlay CS2 · Animation']);
  assert.deepEqual(layers(st, 'Privé'), ['Overlay CS2 · Privé', 'Webcam', 'Overlay CS2 · Animation']);
  assert.deepEqual(layers(st, 'BRB'), ['Overlay CS2 · BRB', 'Overlay CS2 · Animation']);
  assert.equal(st.sources.filter((s) => s.name === 'Capture CS2').length, 1);
  assert.equal(st.sources.find((s) => s.name === 'Overlay CS2 · BRB').settings.url, 'http://127.0.0.1:4177/overlay.html?scene=brb');
  const camJeu = st.scenes[0].items.at(-2).transform;
  assert.deepEqual(camJeu.position, { x: 24, y: 600 });
  assert.ok(Math.abs(1280 * camJeu.scale.x - 2 * camJeu.crop.left * camJeu.scale.x - 312) < 2);
  assert.deepEqual(layers(st, 'Navigateur'), ['Navigateur web', 'Overlay CS2 · Navigateur', 'Overlay CS2 · Animation']); // jamais l'écran entier
  assert.deepEqual(layers(st, 'Full cam'), ['Webcam', 'Overlay CS2 · Full cam', 'Overlay CS2 · Animation']); // cam dessous, chat dessus
  assert.equal(st.sources.find((s) => s.name === 'Navigateur web').type, 'window_capture');
  const full = st.scenes.at(-1).items[0].transform;
  assert.deepEqual([full.position, full.scale], [{ x: 0, y: 0 }, { x: 1.5, y: 1.5 }]);
  assert.match(out.warn.join(), /Ajuster à l’écran/);
  assert.equal(out.warn.length, 1);
});

test('scènes déjà faites : seul l’overlay est ajouté, rien n’est supprimé ; relancer ne duplique rien', async () => {
  const st = fakeStreamlabs({ scenes: [{ id: 'j', name: 'Jeu', items: [{ id: 'i1', sourceId: 'gc' }] }], sources: [{ id: 'gc', name: 'Ma capture', type: 'game_capture' }] });
  const out = await setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, fitWait: 0 });
  assert.deepEqual(layers(st, 'Jeu'), ['Ma capture', 'Overlay CS2 · Jeu', 'Overlay CS2 · Animation']);
  assert.match(out.warn.join(), /Aucune webcam/);
  const before = JSON.stringify(st.scenes);
  await setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, fitWait: 0 });
  assert.equal(JSON.stringify(st.scenes), before);
  assert.ok(!st.calls.some(([m]) => /remove|delete/i.test(m)));
});

test('mode écraser : refait les scènes de l’overlay, garde les autres', async () => {
  const st = fakeStreamlabs({
    scenes: [{ id: 'j', name: 'Jeu', items: [{ id: 'i1', sourceId: 'old' }] }, { id: 'x', name: 'Discussion', items: [{ id: 'i2', sourceId: 'old' }] }],
    sources: [{ id: 'old', name: 'Vieille source', type: 'image_source' }, { id: 'cam', name: 'Webcam', type: 'dshow_input', width: 1920, height: 1080, settings: { video_device_id: 'X' } }],
  });
  await setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, mode: 'ecraser', fitWait: 0 });
  assert.deepEqual(layers(st, 'Jeu'), ['Capture CS2', 'Overlay CS2 · Jeu', 'Webcam', 'Overlay CS2 · Animation']);
  assert.deepEqual(layers(st, 'Discussion'), ['Vieille source']);
  assert.equal(st.scenes.filter((x) => x.name === 'Jeu').length, 1);
  assert.ok(!st.scenes.some((x) => /nouveau/.test(x.name)));
});

test('mode nouvelle collection : l’ancienne n’est pas touchée, la webcam est recopiée', async () => {
  const st = fakeStreamlabs({
    scenes: [{ id: 'j', name: 'Jeu', items: [{ id: 'i1', sourceId: 'cam' }] }],
    sources: [{ id: 'cam', name: 'Webcam', type: 'dshow_input', width: 1280, height: 720, settings: { video_device_id: 'Ma cam' } }],
  });
  const before = JSON.stringify(st.scenes);
  const out = await setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, mode: 'nouvelle', fitWait: 0 });
  assert.equal(JSON.stringify(st.oldScenes), before);
  assert.equal(st.collection, 'Overlay CS2');
  assert.deepEqual(st.scenes.map((s) => s.name), ['Jeu', 'Fin de map', 'Bureau', 'Privé', 'BRB', 'Prélive', 'Fin', 'Navigateur', 'Full cam']);
  assert.equal(st.sources.find((s) => s.name === 'Webcam').settings.video_device_id, 'Ma cam');
  assert.match(out.report[0], /Collection/);
});

test('animation : une seule source, ajoutée en haut des scènes présentes, rien d’autre', async () => {
  const st = fakeStreamlabs({
    scenes: [{ id: 'j', name: 'Jeu', items: [{ id: 'i1', sourceId: 'gc' }] }, { id: 'b', name: 'BRB' }, { id: 'x', name: 'Discussion' }],
    sources: [{ id: 'gc', name: 'Ma capture', type: 'game_capture' }],
  });
  const go = () => setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, mode: 'animation' });
  const out = await go(); await go();
  assert.deepEqual([layers(st, 'Jeu'), layers(st, 'BRB'), layers(st, 'Discussion')], [['Ma capture', 'Overlay CS2 · Animation'], ['Overlay CS2 · Animation'], []]);
  assert.equal(st.sources.length, 2); assert.equal(st.scenes.length, 3); assert.equal(out.report.length, 2); assert.equal(out.warn.length, 0);
  assert.match((await setupStreamlabs(fakeStreamlabs(), { baseUrl: 'x', names, mode: 'animation' })).warn[0], /Aucune scène/);
});

test('noms de scènes du tableau de la régie', () => {
  const s = defaultSettings();
  s.regie.rules.find((r) => r.id === 'private').streamlabs = 'Discord';
  assert.equal(sceneNames(s).prive, 'Discord');
});

test('mode éco : deux réglages changés sur nos sources, URL et scènes intactes, et retour en arrière', async () => {
  const mk = (id, name, settings) => ({ id, name, type: 'browser_source', settings });
  const st = fakeStreamlabs({ scenes: [{ id: 'j', name: 'Jeu', items: [{ id: 'i', sourceId: 'a' }] }], sources: [mk('a', 'Overlay CS2 · Jeu', { url: 'x?perso=1', fps: 60 }), mk('b', 'Overlay CS2 · BRB', { url: 'y' }), mk('n', 'Overlay CS2 · Animation', { fps: 60 }), mk('m', 'Mon alerte', { fps: 60 })] });
  const before = JSON.stringify(st.scenes);
  const out = await setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, mode: 'eco', eco: true });
  assert.deepEqual(st.sources.map((s) => s.settings), [{ url: 'x?perso=1', fps: 30, fps_custom: true, shutdown: false }, { url: 'y', fps: 30, fps_custom: true, shutdown: true }, { fps: 60 }, { fps: 60 }]);
  assert.equal(out.report.length, 2); assert.equal(JSON.stringify(st.scenes), before); assert.deepEqual([...new Set(st.calls.map((c) => c[0]))].filter((m) => !/^get/.test(m)), ['updateSettings']);
  await setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, mode: 'eco', eco: false }); assert.deepEqual(st.sources[1].settings, { url: 'y', fps: 60, fps_custom: false, shutdown: false });
  assert.match((await setupStreamlabs(fakeStreamlabs(), { baseUrl: 'x', names, mode: 'eco', eco: true })).warn[0], /bonne collection/);
});

test('son par application : une piste chacun, puis « Audio du bureau » coupé ; resté allumé si une piste manque', async () => {
  const make = () => fakeStreamlabs({
    scenes: [{ id: 'j', name: 'Jeu' }, { id: 'b', name: 'BRB' }, { id: 'x', name: 'Discussion' }],
    sources: [{ id: 'd', name: 'Audio du bureau', type: 'wasapi_output_capture' }, { id: 'm', name: 'Micro', type: 'wasapi_input_capture' }, { id: 'o', name: 'Overlay CS2 · Jeu', type: 'browser_source', settings: { reroute_audio: false } }],
  });
  const st = make();
  const go = () => setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, mode: 'audio', browser: 'firefox' });
  const out = await go(); await go();
  const four = ['Son CS2', 'Son Discord', 'Son Musique', 'Son Navigateur'];
  assert.deepEqual([layers(st, 'Jeu'), layers(st, 'BRB'), layers(st, 'Discussion')], [four, four, []]);
  assert.equal(st.sources.length, 7);
  assert.match(st.sources.find((s) => s.name === 'Son Navigateur').settings.window, /firefox\.exe$/);
  assert.deepEqual([st.sources[0].muted, st.sources[1].muted, st.sources[2].settings.reroute_audio, out.muted], [true, undefined, true, ['d']]);
  // Une scène créée ensuite reçoit aussi les pistes, et les alertes gardent la leur
  await setupStreamlabs(st, { baseUrl: 'http://127.0.0.1:4177', names, fitWait: 0 });
  assert.ok(four.every((n) => layers(st, 'Full cam').includes(n)));
  assert.equal(st.sources.find((s) => s.name === 'Overlay CS2 · Full cam').settings.reroute_audio, true);

  const ko = make(); ko.deaf = ['Son Discord'];
  const r = await setupStreamlabs(ko, { baseUrl: 'http://127.0.0.1:4177', names, mode: 'audio' });
  assert.equal(ko.sources[0].muted, undefined);
  assert.match(r.warn[0], /Son Discord.*resté allumé/);
});
