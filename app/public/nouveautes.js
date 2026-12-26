// Page Nouveautés : tout ce qui a changé depuis la version installée avant la mise à jour.
import { $, api, esc } from './admin.js';
import { NOTES, notesSince } from '/shared/patchnotes.js';

const day = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const link = (to, label) => (to ? ` <a href="${esc(to)}">${label}</a>` : '');
const note = (n) => `<article><h2>${esc(n.title)}</h2><time datetime="${n.at}">${day(n.at)}</time>
  <dl>${n.items.map(([t, txt, to]) => `<dt>${esc(t)}</dt><dd>${esc(txt)}${link(to, 'Ouvrir le réglage')}</dd>`).join('')}</dl></article>`;

function render(st) {
  const fresh = st.from ? notesSince(st.from.date) : [];
  const old = NOTES.filter((n) => !fresh.includes(n));
  const items = fresh.reduce((k, n) => k + n.items.length, 0);
  $('title').textContent = fresh.length ? 'Ce qui a changé' : 'Nouveautés';
  $('intro').textContent = fresh.length
    ? `${items} nouveautés depuis ta version du ${day(st.from.date)}. Tes réglages, tes comptes et tes points sont gardés.`
    : 'Après chaque mise à jour, ce qui a changé depuis ta version d’avant s’affiche ici.';
  const todo = fresh.flatMap((n) => n.todo || []);
  $('todo').hidden = !todo.length;
  $('todoList').innerHTML = todo.map(([t, txt, to]) => `<li><b>${esc(t)}</b><p>${esc(txt)}</p>${to ? `<a class="btn" href="${esc(to)}">Y aller</a>` : ''}</li>`).join('');
  $('fresh').innerHTML = fresh.map(note).join('');
  $('old').innerHTML = old.map(note).join('');
  $('oldBox').hidden = !old.length;
  $('oldBox').open = !fresh.length;
}
// Juste après une mise à jour, l'appli peut encore être en train de redémarrer
async function load() {
  try {
    const { notes } = await api('notesGet');
    render(notes);
    if (!notes.read) await api('notesRead');
  } catch { $('intro').textContent = 'L’appli redémarre…'; setTimeout(load, 1500); }
}
load();
