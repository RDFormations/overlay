import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { EventEmitter } from 'node:events';
import { parseClear, parsePrivmsg } from '../src/twitch.js';
import { Hub } from '../src/hub.js';
import { LiveShow } from '../src/liveshow.js';
import { ChatGames } from '../src/chatgames.js';
import { defaultSettings } from '../src/settings.js';
import { Audience } from '../src/audience.js';
import { Rewards } from '../src/rewards.js';
import { Duels } from '../src/duels.js';
import { Loyalty } from '../src/loyalty.js';

test('suppressions Twitch : un message, un viewer, tout le chat ; jamais depuis le texte d’un viewer', () => {
  assert.deepEqual(parseClear('@login=Spam;room-id=;target-msg-id=ab-1;tmi-sent-ts=1 :tmi.twitch.tv CLEARMSG #c :achete ici'), { id: 'ab-1', user: 'spam' });
  assert.deepEqual(parseClear('@ban-duration=5;target-user-id=2 :tmi.twitch.tv CLEARCHAT #c :spam'), { user: 'spam' });
  assert.deepEqual(parseClear('@room-id=1 :tmi.twitch.tv CLEARCHAT #c'), { user: null });
  const fake = '@id=x;display-name=Malin :malin!malin@malin.tmi.twitch.tv PRIVMSG #c :haha CLEARCHAT #c';
  assert.equal(parseClear(fake), null);
  assert.equal(parseClear('@id=x :malin!m@m.tmi.twitch.tv PRIVMSG #c ::tmi.twitch.tv CLEARMSG #c :x'), null);
  assert.equal(parsePrivmsg(fake).text, 'haha CLEARCHAT #c');
});

function hub(firstDelay) {
  const data = defaultSettings();
  data.modules.firstDelay = firstDelay;
  const settings = { data, save() {} };
  const h = Object.assign(Object.create(Hub.prototype), { settings, chat: [], held: [], chatLog: [], changed() {} });
  EventEmitter.call(h);
  h.gsi = Object.assign(new EventEmitter(), { game: null });
  h.games = new ChatGames({ settings, gsi: h.gsi });
  h.audience = new Audience({ hub: h, api: {} });
  h.rewards = new Rewards({ hub: h, api: {}, spotify: {} });
  h.duels = new Duels({ hub: h });
  h.loyalty = new Loyalty({ hub: h });
  h.live = new LiveShow(h);
  const say = (id, user, text, x = {}) => h.onChat({ id, user, displayName: user, role: 'viewer', text, emotes: [], ...x });
  return { h, say, shown: () => h.chat.map((m) => m.id) };
}

test('premier message : attend, puis s’affiche ; supprimé pendant l’attente, il n’apparaît jamais', async () => {
  const { h, say, shown } = hub(0.15);
  say('1', 'spam', 'achete', { isFirstMessage: true });
  say('2', 'spam', 'encore');
  say('3', 'nouveau', 'salut', { isFirstMessage: true });
  say('4', 'ancien', 'yo');
  say('5', 'pote', 'hey', { isFirstMessage: true, role: 'vip' });
  assert.deepEqual(shown(), ['4', '5']);
  assert.equal(h.chatLog.length, 5); // la page Live voit tout, tout de suite
  h.onClear({ user: 'spam' });
  await sleep(250);
  assert.deepEqual(shown(), ['4', '5', '3']);
  assert.ok(!h.settings.data.live.chatters.spam);
  const z = hub(0); z.say('1', 'n', 'x', { isFirstMessage: true }); assert.deepEqual(z.shown(), ['1']);
});

test('message supprimé : parti de l’overlay, avec sa question et son défi, même déjà affichés', () => {
  const { h, say, shown } = hub(3);
  say('1', 'a', '!q une insulte'); say('2', 'a', 'ok'); say('3', 'b', '!defi une horreur'); say('4', 'c', '!q une vraie question');
  h.games.moderate('q', '1', 'show');
  h.onClear({ id: '1', user: 'a' });
  assert.deepEqual([shown(), h.games.shownQuestion, h.games.questions.length], [['2', '3', '4'], null, 1]);
  assert.equal(h.chatLog[0].deleted, true);
  assert.equal(h.settings.data.live.chatters.a.n, 1);
  h.onClear({ id: '2', user: 'a' });
  assert.ok(!h.settings.data.live.chatters.a);
  h.onClear({ user: 'b' });
  assert.equal(h.games.defis.length, 0);
  h.onClear({ user: null });
  assert.deepEqual([shown(), h.games.questions.length], [[], 1]);
});
