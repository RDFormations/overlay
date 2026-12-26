// Récompenses en points de chaîne : message à l'écran, emote géante, musique Spotify.
// L'appli crée ses récompenses sur Twitch et ne touche jamais à celles du streamer.
// Demande refusée, ratée ou trop vieille : Twitch rend les points au viewer.
const POLL_MS = 5000;
const TOO_OLD = 10 * 60_000;  // demande faite pendant que l'appli était fermée
const EMOTE_WAIT = 12_000;    // l'emote arrive par le chat, un peu avant ou après la demande
const MAX_PENDING = 30;
export const KINDS = ['message', 'emote', 'music'];
const PROMPT = {
  message: 'Écris ton message (150 caractères). Il passe en grand sur le live, entre deux rounds.',
  emote: 'Mets une emote Twitch : elle passe en géant sur le live, entre deux rounds.',
  music: 'Colle un lien Spotify, ou écris le titre et l’artiste.',
};
const LABEL = { message: 'Message', emote: 'Emote', music: 'Musique' };
const hasLink = (t) => /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|fr|net|org|tv|gg|io|me|be|ch|ca|xyz|ru|link|shop|live)\b/i.test(t);

export class Rewards {
  constructor({ hub, api, spotify, now = Date.now }) {
    Object.assign(this, { hub, api, spotify, now });
    this.pending = [];       // { id, kind, rewardId, user, login, text, track } en attente du streamer
    this.seen = new Map();   // demandes déjà prises en charge
    this.emotes = [];        // { login, rewardId, emote, at }, vues dans le chat
    this.answers = [];       // réponses à envoyer à Twitch : { kind, rewardId, id, ok }
    this.errors = {};
    this.sent = {};          // kind → dernier réglage envoyé
    this.notes = [];         // dernières demandes, pour la page Live
  }
  cfg(kind) { return this.hub.settings.data.rewards[kind]; }
  get ready() { return this.api.connected && this.api.canRewards; }
  start() {
    const run = async () => { await this.step().catch(() => {}); setTimeout(run, POLL_MS).unref(); };
    run();
  }
  async step() {
    if (!this.ready) return;
    for (const kind of KINDS) {
      try { await this.sync(kind); } catch (e) { this.fail(kind, e); continue; }
      const c = this.cfg(kind);
      if (!c.id || (!c.on && !this.answers.length)) continue;
      try { await this.answer(kind); if (c.on) await this.poll(kind); this.fail(kind, null); } catch (e) { this.fail(kind, e); }
    }
  }
  fail(kind, e) {
    const t = !e ? '' : e.status === 403 || e.status === 401 ? 'Twitch refuse : les points de chaîne sont réservés aux chaînes affiliées ou partenaires, avec le compte de la chaîne connecté.'
      : /DUPLICATE/i.test(e.detail) ? 'Tu as déjà une récompense avec ce nom sur Twitch : choisis un autre nom.'
      : /TOO_MANY/i.test(e.detail) ? 'Tu as déjà 50 récompenses sur Twitch : supprime-en une.'
      : 'Twitch ne répond pas. Nouvel essai dans un moment.';
    if ((this.errors[kind] || '') === t) return;
    this.errors[kind] = t;
    this.hub.changed();
  }

  // ---------- La récompense sur Twitch ----------
  body(kind) {
    const c = this.cfg(kind);
    return {
      title: c.title, cost: c.cost, prompt: PROMPT[kind], is_enabled: true, is_user_input_required: true, should_redemptions_skip_request_queue: false,
      is_global_cooldown_enabled: c.cooldown > 0, global_cooldown_seconds: Math.max(1, c.cooldown),
    };
  }
  async sync(kind) {
    const c = this.cfg(kind);
    if (!c.on) {
      if (c.id && this.sent[kind] !== 'off') { await this.api.updateReward(c.id, { is_enabled: false }).catch((e) => { if (e.status !== 404) throw e; c.id = ''; this.hub.settings.save(); }); this.sent[kind] = 'off'; }
      return;
    }
    const body = this.body(kind);
    const key = JSON.stringify(body);
    if (c.id && this.sent[kind] === key) return;
    if (this.bad?.[kind] === key && this.now() < this.badUntil) return; // même refus : on ne redemande pas toutes les 5 s
    try {
      if (c.id) {
        try { await this.api.updateReward(c.id, body); } catch (e) { if (e.status !== 404) throw e; c.id = ''; } // supprimée sur Twitch
      }
      if (!c.id) {
        const mine = (await this.api.rewards()).find((r) => r.title === c.title); // réglages perdus : on reprend la nôtre
        if (mine) { c.id = mine.id; await this.api.updateReward(c.id, body); } else c.id = (await this.api.createReward(body)).id;
        this.hub.settings.save();
      }
      this.sent[kind] = key;
      if (this.bad) delete this.bad[kind];
    } catch (e) { (this.bad ||= {})[kind] = key; this.badUntil = this.now() + 60_000; throw e; }
  }

  // ---------- Demandes ----------
  async poll(kind) {
    const c = this.cfg(kind);
    for (const r of await this.api.redemptions(c.id)) {
      if (this.seen.has(r.id)) continue;
      this.seen.set(r.id, this.now());
      const item = { id: r.id, kind, rewardId: c.id, user: r.user_name || r.user_login, login: String(r.user_login || '').toLowerCase(), text: String(r.user_input || '').replace(/\s+/g, ' ').trim().slice(0, 150), at: this.now() };
      if (this.now() - Date.parse(r.redeemed_at) > TOO_OLD) { this.reply(item, false, 'trop vieille'); continue; }
      await this.take(item);
    }
    if (this.seen.size > 2000) for (const [id, at] of this.seen) if (this.now() - at > 24 * 3600_000) this.seen.delete(id);
  }
  async take(item) {
    const c = this.cfg(item.kind);
    if (!item.text) return this.reply(item, false, 'vide');
    if (item.kind === 'emote') return this.takeEmote(item);
    if (item.kind === 'music') {
      try { item.track = await this.spotify.find(item.text); } catch (e) { return this.reply(item, false, e.message); }
      const t = item.track;
      if (!t) return this.reply(item, false, 'morceau introuvable');
      if (t.minutes > c.minutes) return this.reply(item, false, `plus de ${c.minutes} minutes`);
      if (t.explicit && !c.explicit) return this.reply(item, false, 'paroles explicites');
      item.text = `${t.title}${t.artist ? ` · ${t.artist}` : ''}`;
    }
    // Un lien ne passe jamais tout seul à l'écran
    if (c.check || (item.kind === 'message' && hasLink(item.text))) {
      if (this.pending.length >= MAX_PENDING) return this.reply(item, false, 'trop de demandes en attente');
      this.pending.push(item);
      return this.hub.changed();
    }
    return this.go(item);
  }
  // Message du chat envoyé avec une récompense : il porte l'emote
  onChat(m) {
    if (!m.rewardId || !KINDS.some((k) => this.cfg(k).id === m.rewardId)) return;
    this.emotes.push({ login: m.user.toLowerCase(), rewardId: m.rewardId, emote: m.emotes?.[0] || null, at: this.now() });
    if (this.emotes.length > 50) this.emotes.shift();
  }
  takeEmote(item) {
    const i = this.emotes.findIndex((e) => e.login === item.login && e.rewardId === item.rewardId);
    if (i >= 0) {
      const [{ emote }] = this.emotes.splice(i, 1);
      if (!emote) return this.reply(item, false, 'pas une emote Twitch');
      item.emote = emote;
      return this.go(item);
    }
    if (this.now() - item.at > EMOTE_WAIT) return this.reply(item, false, 'emote pas reçue');
    setTimeout(() => this.takeEmote(item), 1000).unref?.();
  }
  async go(item) {
    const c = this.cfg(item.kind);
    const base = { kind: item.kind, name: item.user, login: item.login, key: item.id };
    if (item.kind === 'music') {
      try { await this.spotify.queue(item.track.uri); } catch (e) { return this.reply(item, false, e.message); }
      this.reply(item, true);
      return this.hub.audience.push({ ...base, view: { title: item.track.title, text: `Choisie par ${item.user}`, place: 'cam' }, seconds: 8 });
    }
    // Points gardés seulement quand c'est vraiment passé à l'écran
    this.hub.audience.push({
      ...base, seconds: c.seconds, emote: item.emote, body: item.kind === 'message' ? item.text : '',
      view: { title: '{pseudo}', text: item.kind === 'message' ? '' : 'Emote géante', place: 'centre' },
      onShow: () => this.reply(item, true), onDrop: () => this.reply(item, false, 'annulée'),
    });
  }
  // Boutons de la page Live
  async decide(id, ok) {
    const i = this.pending.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [item] = this.pending.splice(i, 1);
    if (ok) await this.go(item); else this.reply(item, false, 'refusée');
    this.hub.changed();
  }
  // Viewer banni ou exclu
  forget(login) {
    if (!login) return;
    for (const x of this.pending.filter((p) => p.login === login)) this.reply(x, false, 'viewer exclu');
    this.pending = this.pending.filter((p) => p.login !== login);
    this.hub.changed();
  }
  reply(item, ok, why = '') {
    if (item.done) return;
    item.done = true;
    this.answers.push({ kind: item.kind, rewardId: item.rewardId, id: item.id, ok });
    this.notes = [...this.notes, { at: this.now(), user: item.user, what: LABEL[item.kind], ok, why, text: item.text }].slice(-5);
    this.hub.changed();
    this.answer(item.kind).catch(() => {}); // raté : on réessaie au tour suivant
  }
  async answer(kind) {
    for (const a of this.answers.filter((x) => x.kind === kind && !x.busy)) {
      a.busy = true;
      try { await this.api.answerRedemption(a); } catch (e) {
        a.busy = false;
        if (e.status !== 404 && e.status !== 400) throw e; // 400, 404 : déjà réglée sur Twitch
      }
      this.answers = this.answers.filter((x) => x !== a);
    }
  }
  snapshot() {
    return {
      connected: this.api.connected, ready: this.ready, spotify: this.spotify.connected, errors: this.errors,
      pending: this.pending.map(({ id, kind, user, text }) => ({ id, kind, user, text })), last: this.notes,
    };
  }
}
