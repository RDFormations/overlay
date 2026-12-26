import { setText } from './streamer.js';
// Après une mise à jour, le serveur annonce une autre empreinte : la page ouverte se recharge.
let seen = null;
export function watchBuild(es) {
  es.addEventListener('build', (ev) => {
    if (seen && seen !== ev.data) location.reload();
    seen = ev.data;
  });
}

// Bandeau « l'appli a été mise à jour », jusqu'à ce que la page Nouveautés soit ouverte
export function mountNews(api) {
  const bar = document.createElement('div');
  bar.className = 'banner updBar';
  bar.setAttribute('role', 'status');
  bar.hidden = true;
  bar.innerHTML = '<span>L’appli a été mise à jour. Regarde ce qui a changé.</span><a class="btn primary" href="/nouveautes.html">Voir les nouveautés</a><button type="button">C’est vu</button>';
  bar.querySelector('button').onclick = () => { bar.hidden = true; api('notesRead').catch(() => {}); };
  document.querySelector('header').after(bar);
  return (es) => es.addEventListener('state', (ev) => { bar.hidden = !JSON.parse(ev.data).news; });
}

// Bandeau « nouvelle version », sur les trois pages
export function mountUpdateBar(api) {
  const bar = document.createElement('div');
  bar.className = 'banner updBar';
  bar.setAttribute('role', 'status');
  bar.hidden = true;
  const txt = document.createElement('span');
  const go = document.createElement('button');
  go.type = 'button'; go.className = 'primary'; go.textContent = 'Mettre à jour';
  const later = document.createElement('button');
  later.type = 'button'; later.textContent = 'Plus tard';
  bar.append(txt, go, later);
  document.querySelector('header').after(bar);
  let latest = null;
  let dismissed = null;
  let working = false;
  later.onclick = () => { dismissed = latest?.sha; bar.hidden = true; };
  go.onclick = async () => {
    if (!confirm('Mettre à jour maintenant ?\n\nL’overlay disparaît quelques secondes : évite en plein live.\nTa configuration et tes réglages sont gardés.')) return;
    working = true;
    go.disabled = true; later.hidden = true;
    setText(txt, 'Téléchargement et installation…');
    try {
      const r = await api('updateRun');
      setText(txt, r.restarting ? 'Mise à jour faite, l’appli redémarre…' : 'Mise à jour faite : ferme la fenêtre de l’overlay et relance-la.');
      if (r.restarting) setTimeout(() => { location.href = '/nouveautes.html'; }, 4000);
    } catch (e) {
      setText(txt, `La mise à jour a échoué : ${e.message}`);
      go.disabled = false; later.hidden = false; working = false;
    }
  };
  return (es) => es.addEventListener('update', (ev) => {
    const u = JSON.parse(ev.data);
    if (working) return;
    latest = u.latest;
    setText(txt, `Nouvelle version disponible : ${u.latest?.message || ''}`);
    bar.hidden = !u.available || dismissed === latest?.sha;
  });
}
