// Une page à la fois : chaque <section data-tab="Nom"> devient une page, avec le menu à gauche.
// L'adresse garde la page (#id). Un lien vers un élément à l'intérieur ouvre la bonne page.
// Anciennes adresses du panneau (favoris, liens déjà copiés)
const ALIAS = { 'h-acc': 'comptes', 'h-manual': 'comptes', 'h-nb': 'nightbot', 'h-regie': 'regie', 'h-scenes': 'textes', 'h-chat': 'jeux', 'h-pts': 'points', 'h-screen': 'ecran' };

export function mountTabs(nav, { pager = false } = {}) {
  const pages = [...document.querySelectorAll('section[data-tab]')];
  nav.innerHTML = pages.map((p) => `<a href="#${p.id}"><b>${p.dataset.tab}</b><span>${p.dataset.note || ''}</span></a>`).join('');
  const links = [...nav.children];
  if (pager) pages.forEach((p, i) => {
    const go = (j, label) => (pages[j] ? `<a class="btn" href="#${pages[j].id}">${label} : ${pages[j].dataset.tab}</a>` : '<span></span>');
    p.insertAdjacentHTML('beforeend', `<div class="pager">${go(i - 1, 'Avant')}${go(i + 1, 'Suite')}</div>`);
  });
  function route(first) {
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
    const target = document.getElementById(id) || document.getElementById(ALIAS[id] || '');
    const page = target?.closest('section[data-tab]') || pages[0];
    pages.forEach((p, i) => {
      p.hidden = p !== page;
      if (p === page) links[i].setAttribute('aria-current', 'page'); else links[i].removeAttribute('aria-current');
    });
    links[pages.indexOf(page)].scrollIntoView({ block: 'nearest', inline: 'center' });
    if (target && target !== page) target.scrollIntoView();
    else if (!first || id) scrollTo(0, 0);
  }
  addEventListener('hashchange', () => route());
  route(true);
}
