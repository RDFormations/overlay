import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { STYLES, styleId, PALETTES, paletteId, customColors, customVars, colorWarnings, contrast } from '../shared/themes.js';
import { defaultSettings } from '../src/settings.js';

test('styles : celui d’origine par défaut, les autres complets', () => {
  assert.equal(defaultSettings().style, 'origine');
  assert.equal(styleId('inconnu'), 'origine');
  const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
  for (const { id } of STYLES) {
    assert.equal(styleId(id), id);
    assert.ok(existsSync(new URL(`../public/styles/${id}.jpg`, import.meta.url)), `vignette ${id}`);
    if (id !== 'origine') assert.ok(css.includes(`:root[data-style="${id}"]`), id);
  }
  // Le navigateur de Streamlabs peut être ancien : pas de règles imbriquées
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes [\w-]+ \{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '');
  assert.ok(!/\{[^}]*\{/.test(flat));
  for (const [, f] of css.matchAll(/url\((fonts\/[^)]+)\)/g)) assert.ok(existsSync(new URL(`../public/${f}`, import.meta.url)), f);
});

test('palettes : chaque style a les siennes, toutes écrites, texte lisible sur le fond', () => {
  const css = readFileSync(new URL('../public/palettes.css', import.meta.url), 'utf8');
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const { id } of STYLES) {
    const list = PALETTES[id];
    assert.ok(list.length >= 5, id);
    assert.equal(paletteId(id, 'inconnue'), list[0].id);
    if (id === 'origine') continue;
    for (const p of list.slice(1)) {
      const rule = css.split('\n').find((l) => l.startsWith(`:root[data-style="${id}"][data-palette="${p.id}"]`));
      assert.ok(rule, `${id}/${p.id}`);
      const v = (k, d) => new RegExp(`--${k}: (#[0-9a-f]{6})`).exec(rule)?.[1] || d;
      const ink = v('ink');
      assert.ok(contrast(v('paper', '#ffffff'), ink) > 7, `${p.id} texte`);
      assert.ok(contrast(v('dim'), ink) > 4.5, `${p.id} texte discret`);
      assert.ok(contrast(v('acc', '#ffffff'), ink) > 4.5, `${p.id} couleur forte`);
    }
  }
});

test('mes couleurs : départ lisible pour chaque style, valeurs fausses refusées, avertissement', () => {
  for (const { id } of STYLES) {
    assert.deepEqual(colorWarnings(id, {}), [], id);
    const light = customVars(id, { bg: '#ffffff', text: '#101010', accent: '#1d4ed8' });
    assert.ok(contrast(light['--dim'], light['--ink']) > 4.5, id);
  }
  assert.equal(customColors('bulles', { bg: 'red;}', text: '#ABCDEF' }).bg, '#26232c');
  assert.equal(customColors('bulles', { text: '#ABCDEF' }).text, '#abcdef');
  assert.equal(colorWarnings('bulles', { bg: '#222222', text: '#333333' }).length, 1);
});
