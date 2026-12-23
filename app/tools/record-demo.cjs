// Enregistre la démo : lance d'abord « npm run demo », puis : node tools/record-demo.cjs <dossier>
// Il faut Playwright (npm i -g playwright). Produit la vidéo, les captures et timeline.json.
// Joue un scénario sur le serveur démo : enregistre la vidéo, les captures et la timeline SSE.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = (process.argv[2] || 'demo-out') + '/';
fs.mkdirSync(OUT + 'shots', { recursive: true });
const api = (n, b) => fetch('http://127.0.0.1:4177/api/' + n, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) });
const say = (text, role = 'viewer', name = 'viewer') => api('testMessage', { text, role, name });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // Enregistreur SSE
  const timeline = [];
  const t0 = Date.now();
  const ctrl = new AbortController();
  (async () => {
    const r = await fetch('http://127.0.0.1:4177/events', { signal: ctrl.signal });
    const dec = new TextDecoder(); let buf = '';
    try { for await (const chunk of r.body) {
      buf += dec.decode(chunk);
      let i; while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = /event: (\w+)/.exec(block)?.[1]; const data = /data: (.*)/.exec(block)?.[1];
        if (ev === 'state' && data) timeline.push({ t: Date.now() - t0, state: JSON.parse(data) });
      }
    } } catch {}
  })();

  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: OUT + 'video', size: { width: 1280, height: 720 } } });
  const p = await ctx.newPage();
  await p.goto('http://127.0.0.1:4177/preview.html');
  const markers = [];
  const shot = async (name, label) => { markers.push({ t: Date.now() - t0, name, label }); await p.screenshot({ path: OUT + 'shots/' + name + '.png' }); };

  await api('demo', { screen: 'premier' }); await sleep(2500);
  await shot('01-premier-live', 'Premier en live');
  await api('demo', { screen: 'kill' }); await sleep(900);
  await api('demo', { screen: 'kill' }); await sleep(1500);
  await say('quel crosshair ?', 'viewer', 'dune'); await sleep(1200);
  await api('demo', { screen: 'freezetime' }); await sleep(600);
  for (const [u, v] of [['pab', '!w'], ['lou', '!w'], ['kyo', '!l'], ['mila', '!w'], ['theo_', '!2'], ['nadir', '!1'], ['sami', '!2']]) { await say(v, 'viewer', u); await sleep(250); }
  await sleep(800);
  await shot('02-freezetime-pronos', 'Freezetime : pronos du chat');
  await api('showModule', { module: 'crosshair' }); await sleep(1200);
  await shot('03-crosshair', '!crosshair : viseur 8 s');
  await sleep(2500);
  await api('demo', { screen: 'round3k' }); await sleep(700);
  await shot('04-round-3k', 'Fin de round : 3K');
  await sleep(2600);
  await api('demo', { screen: 'spectate' }); await sleep(1200);
  await shot('05-spectate', 'Mort : rail estompé, spectate');
  await sleep(1500);
  await api('demo', { screen: 'faceit' }); await sleep(1800);
  await shot('06-faceit-live', 'Faceit, session ouverte');
  await say('GG la remontée', 'sub', 'Kyo'); await sleep(1500);
  await api('demo', { screen: 'mismatch' }); await sleep(1200);
  await shot('07-mauvais-compte', 'CS2 sur un autre compte');
  await api('demo', { screen: 'premier' }); await sleep(1500);
  await api('demo', { screen: 'gameover' }); await sleep(1600);
  await shot('08-fin-de-map', 'Fin de map : tableau 12 s');
  for (const [u, v] of [['pab', '!mvp RAYAN'], ['lou', '!mvp Kyo'], ['mila', '!mvp RAYAN']]) { await say(v, 'viewer', u); await sleep(300); }
  await sleep(2500);
  await shot('09-mvp-du-chat', 'MVP du chat');
  await sleep(8500);
  await say('!q tu joues quel viewmodel sur Mirage ?', 'vip', 'Mila'); await sleep(400);
  const st = await (await fetch('http://127.0.0.1:4177/state.json')).json();
  const q = st.games.questions[0]; if (q) await api('moderate', { kind: 'q', id: q.id, action: 'show' });
  await api('demo', { screen: 'menu' }); await sleep(1800);
  await shot('10-menu', 'Menu : entre deux games');
  await sleep(2500);

  // Pages Live, Réglages et Configuration
  const c = await ctx.newPage();
  await c.setViewportSize({ width: 1600, height: 1000 });
  await c.goto('http://127.0.0.1:4177/live.html'); await sleep(1500);
  await c.screenshot({ path: OUT + 'shots/29-live.png', fullPage: false });
  await c.goto('http://127.0.0.1:4177/control.html'); await sleep(1500);
  await c.screenshot({ path: OUT + 'shots/11-control.png', fullPage: false });
  await c.goto('http://127.0.0.1:4177/setup.html'); await sleep(1500);
  await c.screenshot({ path: OUT + 'shots/15-configuration.png', fullPage: false });
  await c.setViewportSize({ width: 440, height: 900 });
  await c.goto('http://127.0.0.1:4177/chat.html'); await sleep(1500);
  await c.screenshot({ path: OUT + 'shots/16-chat.png', fullPage: false });
  await c.close();

  // Écrans des autres scènes (hors vidéo)
  const sc = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const [scene, name] of [['bureau', '12-scene-bureau'], ['prive', '13-scene-prive'], ['brb', '14-scene-brb'], ['prelive', '25-scene-prelive'], ['fin', '26-scene-fin']]) {
    await sc.goto('http://127.0.0.1:4177/preview.html?scene=' + scene); await sleep(2200);
    await sc.screenshot({ path: OUT + 'shots/' + name + '.png' });
  }
  await sc.close();

  // Détails des pages et de la Configuration
  const d = await b.newPage({ viewport: { width: 1500, height: 2000 } });
  await d.goto('http://127.0.0.1:4177/control.html#points'); await sleep(1500);
  await (await d.$('#points')).screenshot({ path: OUT + 'shots/18-points.png' });
  await d.goto('http://127.0.0.1:4177/live.html'); await sleep(1500);
  await d.click('#delayBox summary');
  await (await d.$('#delayBox')).screenshot({ path: OUT + 'shots/20-delai.png' });
  await d.setViewportSize({ width: 1280, height: 2600 }); // assez haut pour que la barre « Enregistrer » ne passe pas devant
  await d.goto('http://127.0.0.1:4177/setup.html#streamlabs'); await sleep(1500);
  await d.evaluate(() => { document.querySelector('.savebar').style.display = 'none'; document.getElementById('streamlabs').scrollIntoView(); });
  const card = await (await d.$('#streamlabs')).boundingBox();
  const cut = (await (await d.$('.modes')).boundingBox()).y - 160; // début de « Scènes de l'overlay »
  await d.screenshot({ path: OUT + 'shots/21-connexion-streamlabs.png', clip: { x: card.x, y: card.y, width: card.width, height: cut - card.y } });
  await d.screenshot({ path: OUT + 'shots/17-scenes-streamlabs.png', clip: { x: card.x, y: cut, width: card.width, height: card.y + card.height - cut } });
  await d.close();

  // Les six thèmes, même image
  await api('demo', { screen: 'premier' });
  await api('demo', { screen: 'freezetime' });
  for (const [u, v] of [['pab', '!w'], ['lou', '!w'], ['kyo', '!l']]) await say(v, 'viewer', u);
  for (const t of ['tactique', 'neon', 'arctique', 'desert', 'retro', 'papier']) {
    const th = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    await th.goto('http://127.0.0.1:4177/preview.html?theme=' + t); await sleep(1200);
    await th.screenshot({ path: OUT + 'shots/theme-' + t + '.png' });
    await th.close();
  }

  ctrl.abort();
  await p.close(); await ctx.close(); await b.close();
  fs.writeFileSync(OUT + 'timeline.json', JSON.stringify({ duration: Date.now() - t0, markers, events: timeline }));
  console.log('events', timeline.length, 'markers', markers.length);
})();
