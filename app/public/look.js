// Style, palette et couleurs de l'overlay, posés sur <html>. Partagé par overlay.html et transition.html.
import { customVars, isLight } from '/shared/themes.js';

let own = [];
let last = null;
function applyColors(style, colors) {
  // « Mes couleurs » : variables posées sur la page, retirées dès qu'une palette prête est choisie
  const root = document.documentElement;
  const key = colors ? style + JSON.stringify(colors) : '';
  if (last === key) return;
  last = key;
  for (const k of own) root.style.removeProperty(k);
  const vars = colors ? customVars(style, colors) : {};
  own = Object.keys(vars);
  for (const k of own) root.style.setProperty(k, vars[k]);
  root.toggleAttribute('data-light', !!colors && isLight(vars['--ink']));
}
export function applyLook(s, params) {
  document.body.classList.toggle('faceit', s.queue === 'faceit');
  // Couleurs : thèmes pour le style d'origine, palettes.css pour les autres
  const style = params.get('style') || s.style || 'origine';
  const d = document.documentElement.dataset;
  d.style = style;
  d.palette = style === 'origine' ? '' : params.get('palette') || s.palette || '';
  d.theme = style === 'origine' ? params.get('theme') || (s.palette === 'perso' ? 'tactique' : s.theme) || 'tactique' : '';
  applyColors(style, !params.get('palette') && !params.get('theme') && s.palette === 'perso' && style === s.style ? s.customColors : null);
  return style;
}
