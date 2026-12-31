// Animation entre les scènes, en deux temps décidés par la régie :
//   cover : l'écran se couvre et le reste ; open : la nouvelle scène est prête, on découvre.
// Entre les deux rien ne bouge : c'est là que le logiciel de stream change de scène et charge.
const OPEN_MS = 900;
const LOST_MS = 6000; // l'appli ne répond plus : on ne laisse jamais l'écran couvert
const LABELS = { game: 'Jeu', endmap: 'Fin de map', menu: 'Jeu', desktop: 'Bureau', private: 'Privé', brb: 'Pause', prelive: 'Bientôt', fin: 'Fin', web: 'Navigateur', cam: 'Cam' };

// el : <div id="trans"> avec 6 <i> et un <b>
export function transition(el) {
  let seen = null; // { id, phase }
  let state = '';  // '', cover, open
  let style = 'aucune';
  let timer;
  function play(next, { now = false, label } = {}) {
    clearTimeout(timer);
    if (label) el.querySelector('b').textContent = label;
    state = next;
    if (!next) { el.className = ''; return; }
    el.style.setProperty('--e', now ? '-5s' : '0s');
    el.className = `${style} ${next}`;
    timer = setTimeout(() => play(next === 'cover' ? 'open' : ''), next === 'cover' ? LOST_MS : OPEN_MS);
  }
  return {
    get state() { return state; },
    update(t) {
      const first = seen === null;
      const old = seen || {};
      style = t?.style || 'aucune';
      seen = { id: t?.id ?? '', phase: t?.phase };
      if (style === 'aucune') { if (state) play(''); return; }
      if (!seen.id || (old.id === seen.id && old.phase === seen.phase)) return;
      if (t.phase === 'cover') {
        // Déjà couvert (nouvelle demande, ou page chargée en route) : on reste couvert, sans rejouer
        const label = LABELS[t.to] || '';
        if (first && Date.now() - t.at > LOST_MS) return;
        play('cover', { label, now: first || t.cut || state === 'cover' });
      } else if (state === 'cover') play('open');
    },
    // Scène changée à la main dans le logiciel : on découvre seulement
    reveal(label) { if (style !== 'aucune' && state !== 'cover') { play('cover', { label, now: true }); void el.offsetWidth; play('open'); } },
  };
}
