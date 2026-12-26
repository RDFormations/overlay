// Boutons « Tester » et mode démo : chaque présentation avec des valeurs inventées, marquées « exemple ».
export function examples(hub, kind) {
  const a = hub.audience;
  const name = 'Pseudo (exemple)';
  const X = {
    message: () => a.push({ kind: 'message', name, body: 'Force pour la prochaine, on y croit tous ! (exemple)', seconds: hub.settings.data.rewards.message.seconds, view: { title: '{pseudo}', text: '', place: 'centre' } }),
    emote: () => a.push({ kind: 'emote', name, emote: { id: '25', code: 'Kappa' }, seconds: hub.settings.data.rewards.emote.seconds, view: { title: '{pseudo}', text: 'Emote géante', place: 'centre' } }),
    music: () => a.push({ kind: 'music', name, seconds: 8, view: { title: 'Titre (exemple)', text: 'Choisie par Pseudo', place: 'cam' } }),
    shout: () => a.push({ kind: 'shout', name: 'Nina (exemple)', img: '', link: 'twitch.tv/exemple', seconds: hub.settings.data.shout.seconds, view: { title: '{pseudo}', text: 'Dernier live : Counter-Strike', place: 'centre' } }),
    duel: () => a.push({ kind: 'duel', name: '', seconds: 7, view: { title: 'Mila défie Kyo', text: '5 pts · Kyo : !accepte ? (exemple)', place: 'cam' } }),
    badge: () => a.push({ kind: 'badge', badge: 'right', name, seconds: 6, view: { title: '{pseudo}', text: `Badge : ${hub.settings.data.loyalty.right} pronos justes`, place: 'cam' } }),
    map: () => hub.moments.showMap({ map: 'de_mirage', games: 8, wins: 6, losses: 2, leetify: 2.1 }, 'Sur cette map (exemple)'),
    streak: () => hub.moments.showStreak(4, 'Série en cours (exemple)'),
  };
  if (!Object.hasOwn(X, kind)) throw new Error('Test inconnu');
  a.current = null; // un test passe tout de suite
  a.queue = a.queue.filter((x) => !x.view || x.onShow);
  a.testing = true;
  try { X[kind](); } finally { a.testing = false; }
}
