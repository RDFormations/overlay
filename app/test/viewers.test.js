import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { Audience } from '../src/audience.js';
import { Rewards } from '../src/rewards.js';
import { Duels } from '../src/duels.js';
import { Loyalty } from '../src/loyalty.js';
import { Moments, mapCard, winStreak } from '../src/moments.js';
import { ChatGames } from '../src/chatgames.js';
import { SpotifyApi, trackId } from '../src/spotify-api.js';
import { TwitchApi } from '../src/twitch-api.js';
import { defaultSettings } from '../src/settings.js';
import { withGoals } from '../shared/banners.js';
import { OPTIONS, cleanOption, optionValues, setOption } from '../shared/options.js';
import { parseUsernotice } from '../src/twitch.js';
import { nightbotReply } from '../shared/nightbot.js';

const err = (status, detail = '') => Object.assign(new Error('x'), { status, detail });
function setup(api = {}) {
  const t = { now: Date.UTC(2026, 11, 26, 20) };
  const now = () => t.now;
  const data = defaultSettings();
  const settings = { data, save() {}, get activeAccount() { return data.accounts[0]; } };
  const gsi = Object.assign(new EventEmitter(), { game: null, result: 'win', mapResult() { return this.result; } });
  const hub = { settings, gsi, changed() {}, live: { event() {} }, premierByAccount: {} };
  hub.games = new ChatGames({ settings, gsi });
  hub.audience = new Audience({ hub, api: { connected: true, ...api }, now });
  const say = (user, text, x = {}) => { const m = { id: `${Math.random()}`, user, displayName: user[0].toUpperCase() + user.slice(1), role: 'viewer', text, emotes: [], ...x }; hub.games.onMessage(m); hub.duels?.onMessage(m); hub.loyalty?.onChat(m); hub.rewards?.onChat(m); };
  const go = (ms) => { t.now += ms; hub.audience.tick(); };
  return { hub, data, gsi, now, say, go, a: hub.audience, t };
}

test('réglages simples : bornes, texte vide, chemin inconnu ignoré, anciens réglages complétés', () => {
  assert.equal(cleanOption('duel.stake', '99999'), 1000); assert.equal(cleanOption('duel.stake', ''), 5); assert.equal(cleanOption('rewards.message.title', '  '), 'Message à l’écran');
  const d = {}; setOption(d, 'rewards.music.on', true); assert.equal(optionValues(d)['rewards.music.on'], true); assert.equal(optionValues(d)['duel.on'], true);
  assert.equal(Object.keys(OPTIONS).some((k) => /proto|constructor/.test(k)), false);
});

test('dernier follow et dernier sub : bon pseudo, cadeau = celui qui reçoit, banni retiré, à tour de rôle', async () => {
  const s = setup({ canFollows: true, followers: async () => ({ total: 2, list: [{ user_id: '2', user_login: 'troll', user_name: 'Troll', followed_at: '2026-01-02' }, { user_id: '1', user_login: 'ines', user_name: 'Ines', followed_at: '2026-01-01' }] }) });
  await s.a.checkFollows(); assert.equal(s.data.last.follow.name, 'Troll');
  s.a.forget('troll'); assert.equal(s.data.last.follow, null);
  await s.a.checkFollows(); assert.equal(s.data.last.follow.name, 'Ines');
  const gift = parseUsernotice('@msg-id=subgift;login=mila;display-name=Mila;msg-param-recipient-display-name=Lou;msg-param-recipient-user-name=lou :tmi.twitch.tv USERNOTICE #c');
  s.a.onSub(gift); assert.equal(s.data.last.sub.name, 'Lou');
  s.a.onSub({ type: 'gift', giftId: 'x', user: 'Mila', login: 'mila' }); assert.equal(s.data.last.sub.name, 'Lou');
  s.data.banner.items = [{ id: 'b1', on: true, title: 'Discord' }];
  assert.deepEqual(withGoals(s.data.banner, [], s.data.last, 4).items.map((x) => x.title), ['Discord', 'Ines', 'Lou', '4 victoires']);
  assert.equal(withGoals({ ...s.data.banner, on: false }, [], s.data.last, 4).on, false);
  assert.deepEqual(withGoals(s.data.banner, [], {}, 1).items.length, 1);
});

test('présentation d’un raideur : après l’alerte de raid, avec sa fiche ; Twitch en panne = nom et adresse ; banni = rien', async () => {
  const s = setup({ channelCard: async (l) => (l === 'nina' ? { name: 'Nina', img: 'https://static-cdn.jtvnw.net/x.png', game: 'Rust' } : l === 'panne' ? Promise.reject(err(500)) : null) });
  s.a.onNotice({ type: 'raid', user: 'Nina', login: 'nina', count: 24, text: 'x' }); await sleep(5);
  assert.equal(s.a.current.kind, 'raid'); s.go(13_000);
  assert.deepEqual([s.a.current.kind, s.a.current.view.text, s.a.current.link], ['shout', 'Dernier live : Rust', 'twitch.tv/nina']);
  s.go(60_000); await s.a.shout('https://www.twitch.tv/Panne?x=1'); assert.equal(s.a.current.link, 'twitch.tv/panne');
  await assert.rejects(s.a.shout('inconnu'), /introuvable/); await assert.rejects(s.a.shout('<img>'), /pseudo/);
  s.go(60_000); s.a.forget('nina'); await s.a.shout('nina'); assert.equal(s.a.snapshot().follow, null);
});

function rewards(over = {}, spotify = {}) {
  const calls = []; const q = [];
  const api = {
    canRewards: true, rewards: async () => [], createReward: async (b) => { calls.push(['create', b.title]); return { id: `id-${b.title}` }; },
    updateReward: async (id, b) => calls.push(['update', id, b.is_enabled]), redemptions: async (id) => q.filter((r) => r.reward === id),
    answerRedemption: async ({ id, ok }) => { calls.push([ok ? 'ok' : 'rendu', id]); q.splice(q.findIndex((r) => r.id === id), 1); }, ...over,
  };
  const s = setup(api);
  const sp = { connected: true, find: async () => ({ uri: 'spotify:track:1', title: 'T', artist: 'A', minutes: 3, explicit: false }), queue: async () => {}, ...spotify };
  const r = s.hub.rewards = new Rewards({ hub: s.hub, api: s.a.api, spotify: sp, now: s.now });
  const ask = (kind, id, text, x = {}) => q.push({ id, reward: s.data.rewards[kind].id, user_login: 'lou', user_name: 'Lou', user_input: text, redeemed_at: new Date(s.now()).toISOString(), ...x });
  return { ...s, r, calls, ask };
}
test('récompense message : créée une fois, validée à la main, points gardés seulement une fois à l’écran', async () => {
  const s = rewards(); const c = s.data.rewards.message;
  await s.r.step(); assert.deepEqual(s.calls, []); // coupée : rien sur Twitch
  c.on = true; await s.r.step(); await s.r.step(); assert.deepEqual(s.calls.splice(0), [['create', 'Message à l’écran']]);
  s.ask('message', '1', 'salut'); await s.r.step(); await s.r.step(); assert.equal(s.r.pending.length, 1); assert.deepEqual(s.calls, []);
  s.gsi.game = { roundPhase: 'live', mapPhase: 'live' };
  await s.r.decide('1', true); assert.equal(s.a.current, null); assert.deepEqual(s.calls, []);
  s.gsi.game.roundPhase = 'over'; s.go(100); await sleep(5);
  assert.equal(s.a.current.body, 'salut'); assert.deepEqual(s.calls.splice(0), [['ok', '1']]);
  s.ask('message', '2', 'non'); await s.r.step(); await s.r.decide('2', false); await sleep(5); assert.deepEqual(s.calls.splice(0), [['rendu', '2']]);
  c.on = false; await s.r.step(); await s.r.step(); assert.deepEqual(s.calls, [['update', c.id, false]]);
});
test('récompense message : lien toujours à valider, vieille demande et viewer banni remboursés', async () => {
  const s = rewards(); const c = s.data.rewards.message; Object.assign(c, { on: true, check: false }); await s.r.step(); s.calls.length = 0;
  s.gsi.game = { roundPhase: 'live', mapPhase: 'live' };
  s.ask('message', '1', 'va sur truc.com vite'); await s.r.step(); assert.equal(s.r.pending.length, 1);
  s.ask('message', '2', 'direct'); await s.r.step(); assert.equal(s.a.queue.length, 1);
  s.ask('message', '3', 'vieux', { redeemed_at: new Date(s.now() - 11 * 60_000).toISOString() }); await s.r.step();
  s.r.forget('lou'); s.a.forget('lou'); await sleep(5);
  assert.deepEqual(s.calls.map((x) => x.join()).sort(), ['rendu,1', 'rendu,2', 'rendu,3']); assert.equal(s.a.queue.length + s.r.pending.length, 0);
});
test('récompense emote : prise dans le chat, remboursée si ce n’est pas une emote Twitch', async () => {
  const s = rewards(); s.data.rewards.emote.on = true; await s.r.step(); s.calls.length = 0; const rewardId = s.data.rewards.emote.id;
  s.say('lou', 'Kappa', { rewardId, emotes: [{ id: '25', code: 'Kappa' }] }); s.ask('emote', '1', 'Kappa'); await s.r.step(); await sleep(5);
  assert.equal(s.a.current.emote.id, '25'); assert.deepEqual(s.calls.splice(0), [['ok', '1']]);
  s.say('lou', 'catJAM', { rewardId }); s.ask('emote', '2', 'catJAM'); await s.r.step(); await sleep(5); assert.deepEqual(s.calls, [['rendu', '2']]);
});
test('récompense musique : file Spotify, sinon remboursée ; refus de Twitch expliqué', async () => {
  const queued = []; let t = { uri: 'u', title: 'T', artist: 'A', minutes: 3, explicit: true };
  const s = rewards({}, { find: async () => t, queue: async (u) => { if (u === 'mort') throw new Error('Spotify n’est ouvert sur aucun appareil'); queued.push(u); } });
  s.data.rewards.music.on = true; await s.r.step(); s.calls.length = 0;
  const run = async (id) => { s.ask('music', id, 'titre'); await s.r.step(); await sleep(5); return s.calls.splice(0)[0][0]; };
  assert.equal(await run('1'), 'ok'); assert.deepEqual(queued, ['u']);
  s.data.rewards.music.explicit = false; assert.equal(await run('2'), 'rendu');
  t = { ...t, explicit: false, minutes: 12 }; assert.equal(await run('3'), 'rendu');
  t = { ...t, minutes: 3, uri: 'mort' }; assert.equal(await run('4'), 'rendu'); t = null; assert.equal(await run('5'), 'rendu');
  assert.match(s.r.notes.at(-2).why, /aucun appareil/);
  let n = 0; const no = rewards({ createReward: async () => { n++; throw err(403); } }); no.data.rewards.message.on = true; await no.r.step(); await no.r.step();
  assert.match(no.r.errors.message, /affiliées/); assert.equal(n, 1);
  const dup = rewards({ createReward: async () => { throw err(400, 'CREATE_CUSTOM_REWARD_DUPLICATE_REWARD'); } }); dup.data.rewards.message.on = true; await dup.r.step(); assert.match(dup.r.errors.message, /autre nom/);
});
test('récompense : réponse perdue renvoyée, une demande n’est jamais traitée deux fois', async () => {
  let down = true; const sent = []; const s = rewards({ answerRedemption: async (a) => { if (down) throw err(500); sent.push(a.id); } });
  Object.assign(s.data.rewards.message, { on: true, check: false }); await s.r.step(); s.ask('message', '1', 'yo'); await s.r.step(); await sleep(5); await s.r.step();
  assert.deepEqual(sent, []); down = false; await s.r.step(); await s.r.step(); assert.deepEqual(sent, ['1']); assert.equal(s.a.queue.length, 0);
});

test('duel : défi, réponse, verrouillé au premier round, points échangés, jamais sous zéro', () => {
  const s = setup(); const D = s.hub.duels = new Duels({ hub: s.hub, now: s.now }); const P = s.data.chatGames.points = { mila: 10, kyo: 6, lou: 2 };
  for (const u of ['mila', 'kyo', 'lou']) s.say(u, 'yo');
  s.say('mila', '!duel lou'); assert.equal(D.list.length, 0); // Lou n'a pas 5 points
  s.say('mila', '!duel mila'); s.say('mila', '!duel fantome'); assert.equal(D.list.length, 0);
  s.say('mila', '!duel @Kyo l 6'); s.say('lou', '!accepte'); assert.equal(D.list[0].state, 'ask'); s.say('kyo', '!accepte');
  assert.deepEqual([D.list[0].state, D.list[0].side, D.list[0].stake], ['on', 'l', 6]);
  s.gsi.emit('gameover'); assert.equal(P.mila, 10); // map déjà en cours : le duel attend la suivante
  s.gsi.emit('roundLive', { mapPhase: 'warmup', roundsPlayed: 0 }); assert.equal(D.list[0].state, 'on');
  s.gsi.emit('roundLive', { mapPhase: 'live', roundsPlayed: 0 }); assert.equal(D.list[0].state, 'locked');
  s.gsi.result = 'tie'; s.gsi.emit('gameover'); assert.equal(D.list.length, 1);
  s.gsi.result = 'win'; P.mila = 4; s.gsi.emit('gameover'); assert.deepEqual([P.mila, P.kyo, D.list.length], [0, 10, 0]); // Mila avait misé sur la défaite
  s.say('kyo', '!duel mila'); assert.equal(D.list.length, 0);
});
test('duel : refus, délai dépassé, banni, commande !duels', () => {
  const s = setup(); const D = s.hub.duels = new Duels({ hub: s.hub, now: s.now }); s.data.chatGames.points = { mila: 10, kyo: 60 }; s.say('mila', 'yo'); s.say('kyo', 'yo');
  s.say('kyo', '!duel mila w 9999'); assert.equal(D.list.length, 0); // plafonné à 50, Mila n'a que 10
  s.say('kyo', '!duel mila'); s.say('mila', '!refuse'); assert.equal(D.list.length, 0);
  s.say('kyo', '!duel mila'); assert.match(nightbotReply('duels', {}, { duels: D.snapshot() }), /Kyo \(victoire\) contre Mila, 5 pts, attend/);
  s.t.now += 121_000; D.tick(); assert.equal(D.list.length, 0); assert.match(nightbotReply('duels', {}, { duels: D.snapshot() }), /!duel pseudo/);
  s.say('kyo', '!duel mila'); s.say('mila', '!accepte'); D.forget('mila'); assert.equal(D.list.length, 0);
  s.data.duel.on = false; s.say('kyo', '!duel mila'); assert.equal(D.list.length, 0);
});

test('badges : une présence par jour de live, pronos justes, seuils, hors live = rien', () => {
  const s = setup(); s.data.chatGames.players = { kyo: { name: 'Kyo', right: 9 } }; const L = s.hub.loyalty = new Loyalty({ hub: s.hub, now: s.now });
  s.hub.games.on('right', (l, n) => L.onRight(l, n));
  s.say('mila', 'yo'); assert.equal(L.d.people.mila, undefined); // pas en live
  s.a.viewers = 3; s.say('mila', 'yo'); s.say('mila', 'encore'); s.t.now += 5 * 3600_000; s.say('mila', 'il est 1 h'); assert.equal(L.d.people.mila.lives, 1);
  for (let i = 0; i < 4; i++) { s.t.now += 24 * 3600_000; s.say('mila', 'yo'); }
  assert.deepEqual([L.d.people.mila.lives, L.badges('mila')], [5, ['lives']]); assert.equal(s.a.queue.length + (s.a.current ? 1 : 0), 1);
  s.say('nightbot', 'x'); s.say('test', 'x', { id: 'test-1' }); s.say('moi', 'x', { role: 'streamer' }); assert.deepEqual(Object.keys(L.d.people).sort(), ['kyo', 'mila']);
  s.hub.games.settle(new Map([['kyo', 'w'], ['mila', 'l']]), (v) => v === 'w', 3); assert.deepEqual(L.badges('kyo'), ['right']);
  assert.deepEqual(L.badges('constructor'), []); s.data.loyalty.on = false; assert.deepEqual(L.badges('kyo'), []);
});

const G = (map, outcome, min, leetifyRating = null) => ({ map, outcome, finishedAt: new Date(1e12 - min * 60_000).toISOString(), me: { leetifyRating } });
test('fiche de map et série : comptes justes, même game jamais comptée deux fois', () => {
  const list = [G('de_nuke', 'win', 0, 3), G('de_nuke', 'loss', 60, -1), G('de_dust2', 'win', 120, 9)];
  assert.deepEqual(mapCard(list, 'de_nuke'), { map: 'de_nuke', games: 2, wins: 1, losses: 1, leetify: 1 }); assert.equal(mapCard(list, 'de_train'), null); assert.equal(mapCard([G('de_nuke', 'win', 0)], 'de_nuke').leetify, null);
  assert.equal(winStreak(list, []), 1);
  assert.equal(winStreak(list, [{ at: 1e12 + 60_000, map: 'de_nuke', outcome: 'win' }]), 1); // déjà sur Leetify
  assert.equal(winStreak(list, [{ at: 1e12 + 3600_000, map: 'de_nuke', outcome: 'win' }]), 2);
  assert.equal(winStreak(list, [{ at: 1e12 + 3600_000, map: 'de_nuke', outcome: 'loss' }]), 0); assert.equal(winStreak(undefined, undefined), 0);
});
test('moments : début de game seulement, classé seulement, records gardés pour l’écran de Fin', () => {
  const s = setup(); const M = new Moments({ hub: s.hub, now: s.now }); s.hub.premierByAccount.main = { matchesForMaps: [G('de_nuke', 'win', 0, 3)] };
  s.gsi.game = { map: 'de_nuke', mode: 'deathmatch', roundsPlayed: 0 }; M.onMap(); assert.equal(s.a.current, null);
  s.gsi.game = { map: 'de_nuke', mode: 'competitive', roundsPlayed: 5 }; M.onMap(); assert.equal(s.a.current, null);
  s.gsi.game = { map: 'de_nuke', mode: 'competitive', roundsPlayed: 0, score: { ct: 7, t: 4 } }; M.onMap(); assert.deepEqual([s.a.current.kind, s.a.current.stats.map((x) => x[0])], ['map', ['1', '0', '+3.0']]);
  s.gsi.emit('roundOver', { kills: 3 }); s.gsi.emit('roundOver', { kills: 2 }); assert.deepEqual(s.data.live.records.round, { kills: 3, map: 'de_nuke', n: 11 });
  M.onGameover({ me: { kills: 20, deaths: 10, assists: 1 }, map: 'de_nuke', score: [13, 5], outcome: 'win' }); M.onGameover({ me: { kills: 12, deaths: 1, assists: 1 }, map: 'de_nuke', score: [13, 5], outcome: 'win' });
  assert.equal(s.data.live.records.game.kills, 20); assert.equal(s.a.queue.some((x) => x.kind === 'streak'), true);
});

test('Spotify : liens de morceau, PKCE sans secret, un seul renouvellement, erreurs claires', async () => {
  const id = '4uLU6hMCjMI75M1A2tKUQC';
  assert.equal(trackId(`https://open.spotify.com/intl-fr/track/${id}?si=x`), id); assert.equal(trackId(`spotify:track:${id}`), id); assert.equal(trackId('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'), null);
  const calls = []; let saved; let q = 204;
  const fetchFn = async (u, o) => { calls.push([o.method, String(u), String(o.body || '')]); const r = (s, b) => ({ status: s, ok: s < 300, json: async () => b, text: async () => JSON.stringify(b ?? '') });
    if (/api\/token/.test(u)) return r(200, { access_token: 'neuf', refresh_token: 'r2' });
    if (o.headers.Authorization === 'Bearer vieux') return r(401, {});
    if (/search/.test(u)) return r(200, { tracks: { items: [{ uri: 'spotify:track:x', name: 'T', artists: [{ name: 'A' }, { name: 'B' }], duration_ms: 180000, explicit: false }] } });
    return r(q, {}); };
  const s = new SpotifyApi({ port: 4177, save: async (t) => { saved = t; }, fetchFn });
  assert.throws(() => s.connect({ clientId: 'court' })); const u = new URL(s.connect({ clientId: 'a'.repeat(32) }).url);
  assert.equal(u.searchParams.get('redirect_uri'), 'http://127.0.0.1:4177/oauth/spotify'); assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  await s.callback({ state: 'faux', code: 'c' }); assert.equal(s.connected, false);
  await s.callback({ state: u.searchParams.get('state'), code: 'c' }); assert.equal(saved.refreshToken, 'r2'); assert.match(calls.at(-1)[2], /code_verifier=/); assert.doesNotMatch(calls.at(-1)[2], /secret/);
  s.t.accessToken = 'vieux'; const before = calls.length;
  const [a] = await Promise.all([s.find('un titre'), s.find('un autre')]); assert.equal(a.artist, 'A, B'); assert.equal(calls.slice(before).filter((c) => /token/.test(c[1])).length, 1);
  assert.equal(await s.find('https://youtube.com/x'), null);
  q = 404; await assert.rejects(s.queue('u'), /aucun appareil/); q = 403; await assert.rejects(s.queue('u'), /Premium/);
  assert.doesNotMatch(JSON.stringify(s.status()), /neuf|r2|aaaa/);
});
test('Twitch : droit des récompenses demandé, et appels au bon endroit', async () => {
  const calls = []; const api = new TwitchApi({ config: { twitch: { clientId: 'c', accessToken: 'a', refreshToken: 'r' } }, fetchFn: async (u, o = {}) => { calls.push(`${o.method || 'GET'} ${u} ${o.body || ''}`); const b = /validate/.test(u) ? { login: 'moi', user_id: '9', scopes: ['clips:edit', 'channel:manage:redemptions'] } : { data: [{ id: 'x', display_name: 'Nina', profile_image_url: 'https://mechant.example/x.png', game_name: 'Rust' }] }; return { status: 200, ok: true, json: async () => b }; } });
  await api.validate(); assert.equal(api.canRewards, true); assert.equal(api.status().rewards, true);
  await api.createReward({ title: 't' }); await api.answerRedemption({ rewardId: 'R', id: 'I', ok: false });
  assert.match(calls.at(-1), /PATCH .*custom_rewards\/redemptions\?broadcaster_id=9&reward_id=R&id=I \{"status":"CANCELED"\}/);
  assert.deepEqual(await api.channelCard('nina'), { name: 'Nina', img: '', game: 'Rust' });
});
