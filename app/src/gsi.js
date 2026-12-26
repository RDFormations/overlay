// Game State Integration : CS2 POST du JSON sur /gsi. On en tire SEULEMENT l'état du streamer.
// Pas de killfeed, pas des autres joueurs (GSI ne les donne pas au joueur).
import { EventEmitter } from 'node:events';

const STALE_MS = 60_000;

export class Gsi extends EventEmitter {
  constructor() {
    super();
    this.game = null;          // état normalisé (schéma « game »), null si muet > 60 s
    this.providerSteamid = null;
    this.lastAt = 0;
    this.ownRoundKills = 0;    // round_kills du streamer pendant le round en cours
    this.ownRoundHs = 0;
    this.died = false;         // mort pendant le round en cours
    this.lastMe = null;        // dernier K/D/A connu du streamer (gardé en spectate)
    setInterval(() => this.checkStale(), 5000).unref();
  }

  checkStale() {
    if (this.game && Date.now() - this.lastAt > STALE_MS) {
      this.game = null;
      this.emit('change');
    }
  }

  handle(p) {
    if (!p || typeof p !== 'object') return;
    this.lastAt = Date.now();
    const prev = this.game;
    const provider = p.provider || {};
    const map = p.map || null;
    const round = p.round || null;
    const player = p.player || null;
    this.providerSteamid = provider.steamid || this.providerSteamid;

    const own = !!(player && provider.steamid && player.steamid === provider.steamid);
    const spectating = !!(player && provider.steamid && player.steamid && player.steamid !== provider.steamid);

    const roundPhase = round?.phase || null;
    if (roundPhase === 'freezetime' && prev?.roundPhase !== 'freezetime') {
      this.ownRoundKills = 0;
      this.ownRoundHs = 0;
      this.died = false;
    }
    if (own && player.state) {
      this.ownRoundKills = player.state.round_kills ?? this.ownRoundKills;
      this.ownRoundHs = player.state.round_killhs ?? this.ownRoundHs;
    }
    if (own && player.match_stats) {
      const s = player.state || {};
      this.lastMe = {
        kills: player.match_stats.kills ?? 0,
        deaths: player.match_stats.deaths ?? 0,
        assists: player.match_stats.assists ?? 0,
        mvps: player.match_stats.mvps ?? 0,
        score: player.match_stats.score ?? 0,
        roundKills: this.ownRoundKills,
        roundKillsHs: this.ownRoundHs,
        health: s.health ?? null,
        armor: s.armor ?? null,
        money: s.money ?? null,
      };
    }

    // Au menu, CS2 n'envoie plus de bloc map.
    const game = {
      activity: player?.activity || (map ? 'playing' : 'menu'),
      map: map?.name || null,
      mode: map?.mode || null,
      mapPhase: map?.phase || null,
      roundPhase,
      roundsPlayed: map?.round ?? null,
      score: map ? { ct: map.team_ct?.score ?? 0, t: map.team_t?.score ?? 0 } : null,
      playerTeam: own ? player.team || null : prev?.playerTeam || null,
      bomb: round?.bomb || null,
      winTeam: round?.win_team || null,
      spectating,
      spectatedName: spectating ? player.name || null : null,
      activeWeapon: own ? activeWeapon(player.weapons) : prev?.activeWeapon || null,
      me: map ? this.lastMe : null,
    };
    if (!map) this.lastMe = null;
    this.game = game;

    // Événements
    if (prev?.me && game.me && game.me.kills > prev.me.kills) this.emit('kill', game.me.kills - prev.me.kills);
    if (roundPhase === 'over' && prev?.roundPhase !== 'over') {
      this.emit('roundOver', { kills: this.ownRoundKills, hs: this.ownRoundHs, winTeam: game.winTeam, playerTeam: game.playerTeam });
    }
    // Mort : vie à 0, ou passage direct à la vue d'un coéquipier. Une seule fois par round.
    const wasAlive = prev?.roundPhase === 'live' && !prev.spectating && prev.me?.health > 0;
    const dead = spectating || (own && player.state?.health === 0);
    if (dead && wasAlive && !this.died && roundPhase === 'live' && game.mapPhase === 'live' && game.mode !== 'deathmatch') {
      this.died = true;
      this.emit('death', { kills: this.ownRoundKills, hs: this.ownRoundHs });
    }
    if (roundPhase === 'freezetime' && prev?.roundPhase !== 'freezetime') this.emit('freezetime', game);
    if (roundPhase === 'live' && prev?.roundPhase !== 'live') this.emit('roundLive', game);
    if (game.mapPhase === 'gameover' && prev?.mapPhase !== 'gameover' && (game.roundsPlayed ?? 0) > 0) {
      this.emit('gameover', game);
    }
    if (game.mapPhase && prev?.mapPhase !== game.mapPhase && game.mapPhase === 'warmup') this.emit('warmup', game);
    if (game.activity !== prev?.activity) this.emit('activity', game.activity);
    this.emit('change');
  }

  // Le compte que CS2 utilise, pour le comparer au compte affiché.
  get gsiSteamid() {
    return this.game ? this.providerSteamid : null;
  }

  // Victoire / défaite de la map, vue du streamer.
  mapResult() {
    const g = this.game;
    if (!g?.score || !g.playerTeam) return null;
    const mine = g.playerTeam === 'CT' ? g.score.ct : g.score.t;
    const theirs = g.playerTeam === 'CT' ? g.score.t : g.score.ct;
    return mine > theirs ? 'win' : mine < theirs ? 'loss' : 'tie';
  }
}

function activeWeapon(weapons) {
  if (!weapons) return null;
  for (const w of Object.values(weapons)) if (w?.state === 'active') return w.name || null;
  return null;
}
