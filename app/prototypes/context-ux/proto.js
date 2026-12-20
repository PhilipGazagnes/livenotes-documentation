/* Shared by the Contexts prototypes: music helpers, drawer/dialog stack (Back and Esc close the top one), toasts. */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const mod = n => ((n % 12) + 12) % 12;

/* ---------- music ---------- */
const PC = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
const SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const MAJOR = ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const MINOR = ['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'];
const pcOf = n => mod(PC[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0));
const keyName = (pc, minor) => minor ? MINOR[pc] + 'm' : MAJOR[pc];
const usesFlats = (pc, minor) => (minor ? [2, 7, 0, 5, 10, 3] : [5, 10, 3, 8, 1]).includes(pc);
const shiftChord = (chord, n, flats) => chord.replace(/(^|\/)([A-G][#b]?)/g, (_, p, r) => p + (flats ? FLAT : SHARP)[mod(pcOf(r) + n)]);
/* shortest way round: -5 … +6 */
const semitones = d => { d = mod(d); return d > 6 ? d - 12 : d; };
const signed = n => n === 0 ? '±0' : n > 0 ? '+' + n : '−' + -n;

/* The little the prototype reads from a SongCode: @key, @capo and the pattern chords. */
function readSongCode(text) {
  const k = text.match(/^@key\s+([A-G][#b]?)(m)?\s*$/m);
  const c = text.match(/^@capo\s+(\d+)/m);
  const chords = [];
  for (const line of text.split('\n')) if (line.includes(';'))
    for (const t of line.split(/[;\s]+/)) if (/^[A-G][#b]?/.test(t)) chords.push(t);
  return { key: k ? { pc: pcOf(k[1]), minor: !!k[2] } : null, capo: c ? +c[1] : 0, chords };
}

/* ---------- layers: drawers and dialogs, one history entry each ---------- */
const layers = [];
let pending = null;   // resolves when the history move we asked for has landed
history.replaceState({ d: 0 }, '');

function openLayer(layer) {
  const el = document.createElement('div');
  el.className = 'layer';
  el.style.cssText = `position:fixed;inset:0;z-index:${100 + layers.length}`;
  layer.el = el;
  layer.opener = document.activeElement;
  el.innerHTML = layer.dialog
    ? `<div class="scrim" data-close></div><div class="dlg-wrap" data-close><div class="dlg panel" role="dialog" aria-modal="true" aria-label="${esc(layer.label)}" tabindex="-1"></div></div>`
    : `<div class="scrim" data-close></div><div class="drawer panel ${layer.cls || 'side'}" role="dialog" aria-modal="true" aria-label="${esc(layer.label)}" tabindex="-1"></div>`;
  layer.panel = $('.panel', el);
  document.body.append(el);
  layers.push(layer);
  history.pushState({ d: layers.length }, '');
  draw(layer);
  syncInert();
  (layer.focus && $(layer.focus, layer.panel) || layer.panel).focus({ preventScroll: true });
  return layer;
}
function syncInert() {
  $('#app').inert = layers.length > 0;
  layers.forEach((l, i) => { l.el.inert = i < layers.length - 1; });
}
/* Re-render a layer, keeping scroll position and focus. */
function draw(layer) {
  const p = layer.panel, scroll = $('[data-scroll]', p)?.scrollTop;
  const f = p.contains(document.activeElement) ? document.activeElement.dataset.f : null;
  p.innerHTML = layer.render();
  if (scroll) $('[data-scroll]', p).scrollTop = scroll;
  if (f) ($(`[data-f="${CSS.escape(f)}"]`, p) || p).focus({ preventScroll: true });
  layer.after?.();
}
const drawAll = () => { drawPage(); layers.forEach(l => l.live && draw(l)); };

function dropTop() {
  const l = layers.pop();
  l.onClose?.();
  const opener = l.opener;
  if (l.dialog) l.el.remove();
  else {
    l.el.inert = true;
    l.el.style.pointerEvents = 'none';
    $('.scrim', l.el).style.opacity = 0;
    l.panel.classList.add('out');
    setTimeout(() => l.el.remove(), 180);
  }
  syncInert();
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  else if (layers.length) layers.at(-1).panel.focus({ preventScroll: true });
}
/* Close the top n layers. force: skip the "unsaved changes" question. */
function closeTop(n = 1, force = true) {
  if (pending || !layers.length) return Promise.resolve();
  n = Math.min(n, layers.length);
  if (force) layers.slice(-n).forEach(l => { l.force = true; });
  return new Promise(res => { pending = res; history.go(-n); });
}
window.addEventListener('popstate', e => {
  const target = e.state?.d ?? 0;
  if (target > layers.length) return history.go(layers.length - target);   // browser "forward"
  while (layers.length > target) {
    const top = layers.at(-1);
    if (top.dirty && !top.force && top.dirty()) {
      for (let d = target + 1; d <= layers.length; d++) history.pushState({ d }, '');
      askDiscard();
      break;
    }
    dropTop();
  }
  const done = pending; pending = null; done?.();
});
async function askDiscard() {
  const a = await ask({ title: 'Discard your changes?', text: 'What you changed here is not saved.', buttons: [['Keep editing', null, 'ghost'], ['Discard', 'yes', 'red']] });
  if (a?.value === 'yes') closeTop();
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !layers.length) return;
  e.preventDefault();
  if (layers.at(-1).onEsc?.()) return;
  closeTop(1, false);
});
document.addEventListener('click', e => { if (e.target.hasAttribute?.('data-close')) closeTop(1, false); });

/* ask(): resolves to { value, checked }, or null when dismissed. buttons: [label, value, class] */
function ask({ title, text, html = '', check, buttons }) {
  return new Promise(resolve => {
    let answer = null;
    const layer = openLayer({
      dialog: true, label: title, onClose: () => resolve(answer),
      render: () => `<h2>${esc(title)}</h2><div class="tx"><p>${esc(text)}</p>${html}
        ${check ? `<label class="ck"><input type="checkbox">${esc(check)}</label>` : ''}</div>
        <div class="bt">${buttons.map((b, i) => `<button class="btn ${b[2] || ''}" data-i="${i}">${esc(b[0])}</button>`).join('')}</div>`,
    });
    layer.panel.addEventListener('click', e => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      const value = buttons[b.dataset.i][1];
      const form = Object.fromEntries([...layer.panel.querySelectorAll('[name]')].map(x => [x.name, x.value]));
      answer = value === null ? null : { value, form };
      if (check && $('.ck input', layer.panel).checked) answer = { ...(answer || { value: null }), checked: true };
      closeTop();
    });
  });
}

function toast(msg, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.setAttribute('role', 'status');
  t.textContent = msg;
  $('#toasts').replaceChildren(t);
  setTimeout(() => t.remove(), 3200);
}
const wait = ms => new Promise(r => setTimeout(r, ms));

const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  dots: svg('<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>'),
  menu: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  grip: svg('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>'),
};
