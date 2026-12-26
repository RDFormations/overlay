import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { STYLES, styleId } from '../shared/themes.js';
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
