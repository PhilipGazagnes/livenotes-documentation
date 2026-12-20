'use strict';
/* ---------- fictional data ---------- */
let nextId = 1;
const id = () => 'n' + nextId++;
const chart = (head, a, b) => `${head}\n\nVerse\n${a}\n${a}\n--\nFirst line of the verse goes here _2\nAnd a second one to follow _2\n\nChorus\n${b}\n${b}\n--\nThis is where the chorus sits _2\nEverybody sings along _2\n`;

const project = { name: 'The Night Owls', contexts: [
  { id: 'studio', name: 'Studio', fields: [] },
  { id: 'jessica', name: 'With Jessica', fields: [{ id: 'f0', name: 'Comment' }] },
  { id: 'john', name: 'With John', fields: [] },
  { id: 'karaoke', name: 'Karaoke', fields: [{ id: 'f1', name: 'Pattern 1' }, { id: 'f2', name: 'Pattern 2' }, { id: 'f3', name: 'Comment' }] },
] };
/* key: 0 = C … 11 = B. `library` is the community library's reference, read-only. */
const songs = [
  { id: 's1', title: 'Paper Lanterns', artist: 'Mira Holt', proto: 'community library reference',
    codes: [{ id: 'c1', label: 'Original', text: chart('@key Em', 'Em;C;G;D', 'C;D;Em;Em') }],
    library: { id: 'lib', name: 'Studio', key: 4, bpm: 92, capo: 0, values: {}, code: { id: 'lc', label: 'Original', text: chart('@key Em', 'Em;C;G;D', 'C;D;Em;Em') } },
    contexts: [
      { id: 'x1', pc: 'jessica', key: 7, bpm: 88, capo: 3, codeId: 'c1', ref: false, values: { f0: 'She starts alone, we join on the chorus' } },
      { id: 'x2', pc: 'john', key: 2, bpm: 96, capo: 0, codeId: 'c1', ref: false, values: {} },
    ] },
  { id: 's2', title: 'Slow Train to Nowhere', artist: 'The Copper Kings', proto: 'own reference, two SongCodes, custom fields',
    codes: [{ id: 'c1', label: 'Original', text: chart('@key G\n@capo 2', 'G;Em7;Cadd9;D', 'C;G/B;Am7;D') },
            { id: 'c2', label: 'Simplified', text: chart('@key G\n@capo 2', 'G;Em;C;D', 'C;G;Am;D') }],
    contexts: [
      { id: 'x1', pc: 'studio', key: 9, bpm: 74, capo: 2, codeId: 'c1', ref: true, values: {} },
      { id: 'x2', pc: 'jessica', key: 0, bpm: 70, capo: 5, codeId: 'c1', ref: false, values: {} },
      { id: 'x3', pc: 'karaoke', key: 7, bpm: 74, capo: 0, codeId: 'c2', ref: false, values: { f1: 'Down, down-up, up-down-up', f2: 'Arpeggio, bass note first', f3: 'No intro' } },
    ] },
  { id: 's3', title: 'Salt & Thunder', artist: 'Ada Quill', proto: 'no contexts yet',
    codes: [{ id: 'c1', label: 'Original', text: chart('@key D', 'D;A;Bm;G', 'G;D;A;A') }], contexts: [] },
  { id: 's4', title: 'Harbour Lights', artist: 'Tomas Reed', proto: 'SongCode without @key',
    codes: [{ id: 'c1', label: 'Original', text: chart('@capo 1', 'C;G;Am;F', 'F;C;G;G') }],
    contexts: [{ id: 'x1', pc: 'studio', key: 1, bpm: 110, capo: 1, codeId: 'c1', ref: true, values: {} },
               { id: 'x2', pc: 'john', key: 10, bpm: 110, capo: 0, codeId: 'c1', ref: false, values: {} }] },
];
const prefs = { chords: 'capo', askChords: true };
const demo = { slow: false, locked: false };
let editing = false, page = 'library';
let S = null;   // the open song: { song, ctxId, capo, mode, pop }

/* ---------- reading the model ---------- */
const pcById = i => project.contexts.find(c => c.id === i);
const nameOf = c => c.pc ? pcById(c.pc).name : c.name;
const usedBy = pcId => songs.filter(s => s.contexts.some(c => c.pc === pcId)).length;
const nSongs = n => `${n} song${n === 1 ? '' : 's'}`;
const ownRef = song => song.contexts.find(c => c.ref);
const libShown = song => song.library && !ownRef(song) ? song.library : null;
const refOf = song => ownRef(song) || libShown(song);
const shownContexts = song => [libShown(song), ...song.contexts].filter(Boolean);
const ctxOf = (song, cid) => shownContexts(song).find(c => c.id === cid) || null;
/* The library reference has its own SongCode, which a project can never change. */
const codeOf = (song, c) => c?.code || song.codes.find(k => k.id === c?.codeId) || song.codes[0];
const localCodeOf = (song, c) => c?.code ? song.codes.find(k => k.text === c.code.text) || song.codes[0] : codeOf(song, c);

/* Everything computed for one context (or none): see "How the numbers fit together" in the design. */
function compute(song, c, capo = c ? c.capo : null) {
  const code = readSongCode(codeOf(song, c).text);
  if (capo === null) capo = code.capo;
  const minor = !!code.key?.minor;
  const chartKey = code.key ? mod(code.key.pc + code.capo) : null;
  const key = c ? c.key : chartKey;
  const up = code.capo + (c && chartKey !== null ? c.key - chartKey : 0);
  const flatsFor = pc => pc === null ? true : usesFlats(mod(pc), minor);
  const real = code.chords.map(x => shiftChord(x, up, flatsFor(key)));
  const shapes = code.chords.map(x => shiftChord(x, up - capo, flatsFor(key === null ? null : key - capo)));
  const ref = refOf(song);
  return { minor, key, capo, real, shapes, hasKey: !!code.key,
    first: code.key || !c ? real[0]?.match(/^[A-G][#b]?/)?.[0] : null,
    delta: c && ref && ref !== c ? semitones(c.key - ref.key) : null };
}
const songView = () => {
  const r = compute(S.song, ctxOf(S.song, S.ctxId), S.capo);
  return [...new Set(S.mode === 'capo' ? r.shapes : r.real)];
};
const defaultCapo = () => compute(S.song, ctxOf(S.song, S.ctxId)).capo;
function show(ctxId) {
  S.ctxId = ctxId;
  S.capo = defaultCapo();
  S.mode = prefs.chords;
  S.pop = S.mode === 'capo' && S.capo > 0;
}
/* After an edit the active context may have changed or gone. Keep it if possible. */
function refreshSong() {
  if (!S) return;
  if (!ctxOf(S.song, S.ctxId)) S.ctxId = shownContexts(S.song)[0]?.id ?? null;
  S.capo = defaultCapo();
}

/* ---------- editing flag ---------- */
function takeFlag() {
  if (demo.locked) { toast('Being edited by Jessica', true); return false; }
  if (!editing) { editing = true; toast('You are editing this project. Others can only view it until you stop.'); drawAll(); }
  return true;
}
async function needFlag() {
  if (demo.locked) return takeFlag();
  if (editing) return true;
  const a = await ask({ title: 'Start editing this project?', text: 'Others can only view it until you stop.',
    buttons: [['Cancel', null, 'ghost'], ['Start editing', 'yes']] });
  return a?.value === 'yes' && takeFlag();
}

/* ---------- pages ---------- */
const topBar = title => `<header class="top"><button class="icon" data-a="nav" aria-label="Menu">${ICON.menu}</button>
  <div class="mid"><div class="proj">${esc(project.name)}</div><div class="ttl">${title}</div></div>
  <button class="icon" data-a="userMenu" aria-label="Project menu${editing ? ', you are editing' : ''}"><span class="avatar ${editing ? 'editing' : ''}">NO</span></button></header>`;
function drawPage() {
  $('#app').innerHTML = page === 'library'
    ? topBar('My Library') + `<main class="list">${songs.map(s => `<button class="card" data-a="openSong" data-id="${s.id}"><b>${esc(s.title)}</b>
        <span class="muted">${esc(s.artist)}</span><span class="case">Prototype case: ${esc(s.proto)}</span></button>`).join('')}</main>`
    : topBar('Contexts') + `<main class="list"><p class="muted">The versions this project plays. Add them to a song from the song's menu.</p>
        ${project.contexts.map(c => `<button class="card" data-a="editPc" data-id="${c.id}"><b>${esc(c.name)}</b>
        <span class="muted">${nSongs(usedBy(c.id))}${c.fields.length ? ' · Fields: ' + c.fields.map(f => esc(f.name)).join(', ') : ''}</span></button>`).join('')}
        <button class="btn" data-a="editPc">Create a context</button></main>`;
}

/* ---------- song drawer ---------- */
function openSong(song) {
  S = { song };
  show(shownContexts(song)[0]?.id ?? null);
  openLayer({ live: true, cls: 'left', label: song.title, onClose: () => { S = null; },
    onEsc: () => S.pop && (dockCapo(), true),
    render: () => {
      const r = compute(S.song, ctxOf(S.song, S.ctxId), S.capo);
      const capoOn = S.mode === 'capo' && S.capo > 0;
      return `<div class="song" data-scroll><div class="wrap">
        ${r.hasKey ? '' : `<div class="banner"><span>This chart has no key yet, so contexts can't transpose it.</span><button class="btn mini" data-a="setKey">Set the key</button></div>`}
        <div class="ph" style="height:28px;width:55%"></div><div class="ph" style="height:16px;width:30%;margin-top:10px"></div>
        <div class="chords" aria-label="Chords of this song">${songView().map(c => `<span>${esc(c)}</span>`).join('')}</div>
        <div class="ph" style="height:150px"></div><div class="ph" style="height:210px;margin-top:16px"></div><div class="ph" style="height:150px;margin-top:16px"></div></div></div>
        ${capoOn && !S.pop ? `<div class="capo">Capo ${S.capo}</div>` : ''}
        <button class="icon dots" data-a="songMenu" data-f="dots" aria-label="Song menu">${ICON.dots}</button>
        ${capoOn && S.pop ? `<button class="capo-pop" data-a="dockCapo" data-f="pop" aria-label="Capo ${S.capo}. Close"><span>Capo ${S.capo}</span></button>` : ''}`;
    } });
}
function dockCapo() {
  const layer = layers[0], from = $('.capo-pop span', layer.panel)?.getBoundingClientRect();
  S.pop = false;
  draw(layer);
  const el = $('.capo', layer.panel);
  if (!el || !from) return;
  const to = el.getBoundingClientRect();
  const dx = from.x + from.width / 2 - to.x - to.width / 2, dy = from.y + from.height / 2 - to.y - to.height / 2;
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
    el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${from.height / to.height})` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3,.8,.3,1)' });
}

/* ---------- song menu ---------- */
function ctxBlock(song, c) {
  const r = compute(song, c), lib = c === song.library, ref = refOf(song) === c, code = codeOf(song, c);
  const vals = lib ? [] : pcById(c.pc).fields.filter(f => c.values[f.id]);
  return `<div class="ctx ${c.id === S.ctxId ? 'active' : ''} ${lib ? 'fixed' : ''}" data-ctx="${c.id}">
    <button class="show" data-a="show" data-id="${c.id}" data-f="show-${c.id}" aria-label="Show ${esc(nameOf(c))}" ${c.id === S.ctxId ? 'aria-current="true"' : ''}></button>
    ${lib ? '' : `<button class="grip" data-f="grip-${c.id}" aria-label="Move ${esc(nameOf(c))}. Use the up and down arrow keys">${ICON.grip}</button>`}
    <div class="in"><div class="nm">${esc(nameOf(c))}${ref ? '<span class="chip">Reference</span>' : ''}${lib ? '<span class="chip lib">Community library</span>' : ''}</div>
      <div class="keys"><div><span>In the key of</span><b>${keyName(c.key, r.minor)}</b></div>
        <div><span>First note</span><b>${r.first ?? '?'}</b></div>
        <div><span>${ref ? 'Semitones' : 'Vs reference'}</span><b>${ref ? '±0' : r.delta === null ? '–' : signed(r.delta)}</b></div></div>
      <div class="muted">${c.bpm} BPM · ${c.capo ? 'Capo ' + c.capo : 'No capo'} · ${esc(code.label)}</div>
      ${vals.length ? `<dl>${vals.map(f => `<div><dt>${esc(f.name)}: </dt><dd>${esc(c.values[f.id])}</dd></div>`).join('')}</dl>` : ''}</div>
    <button class="icon more" data-a="editCtx" data-id="${c.id}" data-f="more-${c.id}" aria-label="Edit ${esc(nameOf(c))}">${ICON.dots}</button></div>`;
}
const slider = (name, value, off) => `<div class="slider ${off ? 'off' : ''}"><input type="range" min="0" max="8" step="1" value="${value}" data-in="${name}" data-f="${name}" aria-label="Capo fret" ${off ? 'disabled' : ''}>
  <div class="ticks" aria-hidden="true">${[0,1,2,3,4,5,6,7,8].map(n => `<span class="${n === value ? 'on' : ''}">${n}</span>`).join('')}</div></div>`;
const chordSeg = (value, action) => `<div class="seg"><button data-a="${action}" data-v="capo" data-f="${action}-capo" aria-pressed="${value === 'capo'}">Capo shapes</button>
  <button data-a="${action}" data-v="real" data-f="${action}-real" aria-pressed="${value === 'real'}">Real chords</button></div>`;
function openSongMenu() {
  openLayer({ live: true, label: 'Song menu', render: () => {
    const song = S.song, list = shownContexts(song), c = ctxOf(song, S.ctxId), r = compute(song, c, S.capo);
    return `<div class="head"><h2>${esc(song.title)}</h2><p class="muted">${esc(song.artist)}</p></div>
      <div class="body" data-scroll>
        <section class="sec"><h3>Contexts</h3>
          ${r.hasKey ? '' : `<div class="banner"><span class="small">No key in the SongCode: chords stay as written.</span><button class="btn mini" data-a="setKey">Set the key</button></div>`}
          ${list.length ? `<div id="ctxs">${list.map(x => ctxBlock(song, x)).join('')}</div>`
            : `<p class="muted" style="margin-bottom:12px">No contexts yet. The song shows as its SongCode is written${r.key === null ? '' : `, in ${keyName(r.key, r.minor)}`}.</p>`}
          <button class="btn line full" data-a="addCtx" data-f="add">Add context</button></section>
        <section class="sec"><h3>Capo</h3>
          <span class="lab">Show chords as</span>${chordSeg(S.mode, 'mode')}
          <p class="help" style="margin-bottom:16px">${S.mode === 'capo' ? 'The shapes you finger with the capo on.' : 'The chords everyone hears, without a capo.'}</p>
          <span class="lab">Capo fret</span>${slider('liveCapo', S.capo, S.mode !== 'capo')}
          <div class="chords mini" aria-label="Chords shown">${songView().map(x => `<span>${esc(x)}</span>`).join('')}</div>
          <p class="help">Only for you, until you close the song or switch context.</p></section></div>`;
  } });
}
let capoTimer;
function setLiveCapo(v) {
  clearTimeout(capoTimer);
  capoTimer = setTimeout(() => S && applyChords(() => { S.capo = v; S.pop = false; }), 250);
}
async function applyChords(change) {
  if (demo.slow) { $('#loader').classList.add('on'); await wait(1200); $('#loader').classList.remove('on'); }
  if (!S) return;
  change();
  drawAll();
}
async function setMode(v) {
  if (v === S.mode) return;
  clearTimeout(capoTimer);
  await applyChords(() => { S.mode = v; S.pop = false; });
  if (!S || v === prefs.chords || !prefs.askChords) return;
  const label = v === 'capo' ? 'capo shapes' : 'real chords';
  const a = await ask({ title: `Always show ${label}?`, text: `Every song will open with ${label}. You can change this in your user settings.`,
    check: "Don't ask me again", buttons: [['Just this time', null, 'ghost'], [`Always show ${label}`, 'yes']] });
  if (a?.checked) prefs.askChords = false;
  if (a?.value === 'yes') { prefs.chords = v; toast(`Songs now open with ${label}`); }
}

/* Vertical drag and drop of the project's own contexts; the library reference stays on top. */
function moveCtx(cid, to) {
  const a = S.song.contexts, from = a.findIndex(c => c.id === cid);
  to = Math.max(0, Math.min(a.length - 1, to));
  if (to === from) return;
  a.splice(to, 0, a.splice(from, 1)[0]);
  drawAll();
}
document.addEventListener('pointerdown', e => {
  const grip = e.target.closest?.('.grip');
  if (!grip || e.button) return;
  if (!editing || demo.locked) return;   // the click handler asks for the editing flag
  e.preventDefault();
  const item = grip.closest('.ctx'), box = item.closest('[data-scroll]');
  const items = [...box.querySelectorAll('.ctx:not(.fixed)')], from = items.indexOf(item);
  const rects = items.map(x => x.getBoundingClientRect()), start = e.clientY, scroll0 = box.scrollTop, gap = 12;
  const maxScroll = box.scrollHeight - box.clientHeight;
  let y = start, to = from, frame;
  grip.setPointerCapture(e.pointerId);
  item.classList.add('drag');
  items.forEach(x => x !== item && x.classList.add('shift'));
  const step = () => {
    const b = box.getBoundingClientRect();
    if (y < b.top + 50) box.scrollTop -= 7; else if (y > b.bottom - 50) box.scrollTop = Math.min(maxScroll, box.scrollTop + 7);
    const dy = Math.max(rects[0].top - rects[from].top, Math.min(rects.at(-1).bottom - rects[from].bottom, y - start + box.scrollTop - scroll0));
    item.style.transform = `translateY(${dy}px)`;
    const top = rects[from].top + dy, bottom = rects[from].bottom + dy;
    to = from;
    items.forEach((x, i) => {
      const mid = rects[i].top + rects[i].height / 2;
      if (i < from && top < mid) to = Math.min(to, i);
      if (i > from && bottom > mid) to = Math.max(to, i);
    });
    items.forEach((x, i) => {
      if (i === from) return;
      const s = i >= to && i < from ? 1 : i <= to && i > from ? -1 : 0;
      x.style.transform = s ? `translateY(${s * (rects[from].height + gap)}px)` : '';
    });
    frame = requestAnimationFrame(step);
  };
  step();
  const move = ev => { y = ev.clientY; };
  const end = ev => {
    cancelAnimationFrame(frame);
    grip.removeEventListener('pointermove', move);
    ['pointerup', 'pointercancel'].forEach(t => grip.removeEventListener(t, end));
    items.forEach(x => { x.classList.remove('drag', 'shift'); x.style.transform = ''; });
    if (ev.type === 'pointerup') moveCtx(item.dataset.ctx, to);
  };
  grip.addEventListener('pointermove', move);
  ['pointerup', 'pointercancel'].forEach(t => grip.addEventListener(t, end));
});
document.addEventListener('keydown', async e => {
  const grip = e.target.closest?.('.grip');
  if (!grip || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  const cid = grip.closest('.ctx').dataset.ctx;
  if (await needFlag()) moveCtx(cid, S.song.contexts.findIndex(c => c.id === cid) + (e.key === 'ArrowUp' ? -1 : 1));
});

/* ---------- adding, copying and editing a context ---------- */
function openPicker() {
  const free = project.contexts.filter(p => !S.song.contexts.some(c => c.pc === p.id));
  openLayer({ label: 'Add a context', render: () => `<div class="head"><h2>Add a context</h2><p class="muted">${esc(S.song.title)}</p></div>
    <div class="body" data-scroll><section class="sec"><h3>From this project</h3>
      ${free.map(p => `<button class="card" style="margin-bottom:8px" data-a="pickPc" data-id="${p.id}">${esc(p.name)}${p.fields.length ? `<span class="muted" style="display:block">${p.fields.map(f => esc(f.name)).join(', ')}</span>` : ''}</button>`).join('') || '<p class="muted">This song already has all the contexts of the project.</p>'}
    </section><section class="sec"><button class="btn line full" data-a="pickPc">Create a new context</button></section></div>` });
}
async function copyLibrary(song) {
  const lib = song.library, pc = project.contexts.find(p => p.name === lib.name);
  const mine = pc && song.contexts.find(c => c.pc === pc.id);
  if (demo.locked) return takeFlag();
  const a = await ask(mine
    ? { title: `You already have a "${lib.name}" copy`, text: 'This one belongs to the community library and is read-only. Edit your own copy instead.' + (editing ? '' : ' This starts editing the project: others can only view it until you stop.'), buttons: [['Cancel', null, 'ghost'], ['Edit my copy', 'yes']] }
    : { title: 'Copy to edit?', text: `"${lib.name}" belongs to the community library and is read-only. Copying it adds a context to your project that you can change.` + (editing ? '' : ' This starts editing the project: others can only view it until you stop.'), buttons: [['Cancel', null, 'ghost'], ['Copy to edit', 'yes']] });
  if (a?.value !== 'yes' || !takeFlag()) return;
  if (mine) return openContext(mine);
  let target = pc;
  if (!target) project.contexts.push(target = { id: id(), name: lib.name, fields: [] });
  let code = song.codes.find(k => k.text === lib.code.text);
  if (!code) song.codes.push(code = { id: id(), label: `${lib.code.label} (${lib.name})`, text: lib.code.text });
  const copy = { id: id(), pc: target.id, key: lib.key, bpm: lib.bpm, capo: lib.capo, codeId: code.id, ref: false, values: {} };
  song.contexts.unshift(copy);
  drawAll();
  toast(`"${lib.name}" copied to your project`);
  openContext(copy);
}

const stepper = v => `<div class="stepper"><button data-a="bpm" data-v="-10" aria-label="10 slower">−10</button><button data-a="bpm" data-v="-1" aria-label="1 slower">−</button>
  <input type="number" id="bpm" inputmode="numeric" min="20" max="400" value="${v}" data-in="bpm" data-f="bpm"><button data-a="bpm" data-v="1" aria-label="1 faster">+</button><button data-a="bpm" data-v="10" aria-label="10 faster">+10</button></div>`;
const fieldRows = d => d.fields.map((f, i) => `<div class="cf"><div class="row"><input type="text" value="${esc(f.name)}" data-in="fname" data-i="${i}" data-f="fname-${f.id}" placeholder="Field name" aria-label="Field name">
    <button class="btn ghost mini" data-a="removeField" data-i="${i}">Remove</button></div>
    ${d.values ? `<input type="text" value="${esc(d.values[f.id])}" data-in="fvalue" data-i="${i}" data-f="fvalue-${f.id}" placeholder="Text for this song" aria-label="${esc(f.name || 'New field')}, text for this song">` : ''}</div>`).join('')
  + `<button class="btn line full" data-a="addField" data-f="addField">Add a field</button>`;

/* Form on one context of the open song. c: existing context; p: project context to add; neither: a new one. */
function openContext(c, p) {
  const song = S.song, pc = c ? pcById(c.pc) : p, base = c || ctxOf(song, S.ctxId) || refOf(song);
  const code0 = readSongCode(codeOf(song, base).text);
  const d = { kind: 'ctx', song, ctx: c, pc, name: pc?.name ?? '', fields: (pc?.fields ?? []).map(f => ({ ...f })), values: { ...(c?.values ?? {}) },
    key: base?.key ?? (code0.key ? mod(code0.key.pc + code0.capo) : 0), bpm: base?.bpm ?? 100, capo: base?.capo ?? code0.capo,
    ref: c ? c.ref : !refOf(song), codeId: localCodeOf(song, base).id };
  d.key0 = d.key; d.capo0 = d.capo;
  openForm(d, pc ? pc.name : 'New context', () => {
    const others = d.pc ? usedBy(d.pc.id) - (c ? 1 : 0) : 0;
    const minor = !!readSongCode(song.codes.find(k => k.id === d.codeId).text).key?.minor;
    const isOnlyRef = d.ref && !song.library && (c ? c.ref : !refOf(song));
    const diff = semitones(d.key - d.key0), moved = d.capo0 + diff;
    return `${nameField(d, others)}
      <div class="field"><label for="key">Key</label><select id="key" data-in="key" data-f="key">${(minor ? MINOR : MAJOR).map((_, i) => `<option value="${i}" ${i === d.key ? 'selected' : ''}>${keyName(i, minor)}</option>`).join('')}</select>
        ${diff && d.capo === d.capo0 && moved >= 0 && moved <= 8 ? `<div class="suggest"><span>Key moved by ${signed(diff)}. Keep the same shapes with capo ${moved}?</span><button class="btn mini" data-a="moveCapo" data-v="${moved}">Set capo ${moved}</button></div>` : ''}</div>
      <div class="field"><label for="bpm">Base BPM</label>${stepper(d.bpm)}</div>
      <div class="field"><span class="lab">Capo</span>${slider('capo', d.capo)}</div>
      <div class="field"><button class="switch" role="switch" aria-checked="${d.ref}" data-a="ref" data-f="ref" ${isOnlyRef ? 'disabled' : ''}><span class="lab" style="margin:0">Reference context</span><i></i></button>
        <p class="help">${isOnlyRef ? 'To change the reference, turn this on in another context.' : song.library ? "The other contexts are compared to it. It replaces the community library's reference in this project." : 'The other contexts are compared to it.'}</p></div>
      <fieldset class="field"><legend>SongCode</legend>${song.codes.map(k => `<div class="opt"><label><input type="radio" name="code" value="${k.id}" data-in="code" data-f="code-${k.id}" ${k.id === d.codeId ? 'checked' : ''}>${esc(k.label)}</label>
        <button class="btn ghost mini" data-a="editCode" data-id="${k.id}" aria-label="Edit the SongCode ${esc(k.label)}">Edit</button></div>`).join('')}
        <button class="btn line full" data-a="editCode">Create new</button></fieldset>
      <div class="field"><span class="lab">Custom fields</span>${others ? `<p class="help" style="margin:0 0 8px">Adding, renaming or removing a field changes "${esc(d.pc.name)}" in ${others} other song${others === 1 ? '' : 's'}.</p>` : ''}${fieldRows(d)}</div>`;
  });
}
/* Form on a context of the project's list: its name and its fields only. */
function openProjectContext(pc) {
  const d = { kind: 'pc', pc, name: pc?.name ?? '', fields: (pc?.fields ?? []).map(f => ({ ...f })) };
  openForm(d, pc ? pc.name : 'New context', () => `${nameField(d, pc ? usedBy(pc.id) : 0)}<div class="field"><span class="lab">Custom fields</span>${fieldRows(d)}</div>`);
}
const nameField = (d, n) => `<div class="field"><label for="name">Name</label><input type="text" id="name" value="${esc(d.name)}" data-in="name" data-f="name" autocomplete="off">
  ${d.error ? `<p class="err" role="alert">${esc(d.error)}</p>` : ''}${n ? `<p class="help">Renaming it also renames it in ${d.kind === 'ctx' ? `${n} other song${n === 1 ? '' : 's'}` : nSongs(n)}.</p>` : ''}</div>`;
const snapshot = d => JSON.stringify([d.name, d.fields, d.values, d.key, d.bpm, d.capo, d.ref, d.codeId]);
function openForm(d, title, body) {
  d.saved = snapshot(d);
  openLayer({ d, label: title, cls: 'side', focus: d.name ? null : '#name', dirty: () => snapshot(d) !== d.saved,
    render: () => `<div class="head"><h2>${esc(title)}</h2>${d.song ? `<p class="muted">${esc(d.song.title)}</p>` : ''}</div>
      <div class="body" data-scroll>${body()}</div><div class="foot"><button class="btn full" data-a="saveForm" data-f="save">Save</button></div>` });
}
async function saveForm(layer) {
  const d = layer.d, name = d.name.trim();
  const fail = msg => { d.error = msg; draw(layer); $('#name', layer.panel).focus(); };
  if (!name) return fail('Give this context a name.');
  if (project.contexts.some(p => p !== d.pc && p.name.toLowerCase() === name.toLowerCase())) return fail(`This project already has a context called "${name}".`);
  if (d.kind === 'ctx' && !(d.bpm >= 20 && d.bpm <= 400)) { toast('The base BPM must be between 20 and 400', true); $('#bpm', layer.panel).focus(); return; }
  const isNew = !d.pc, pc = d.pc || { id: id() };
  if (isNew) project.contexts.push(pc);
  pc.name = name;
  pc.fields = d.fields.filter(f => f.name.trim()).map(f => ({ id: f.id, name: f.name.trim() }));
  const keep = new Set(pc.fields.map(f => f.id));
  let close = 1;
  if (d.kind === 'ctx') {
    const song = d.song, c = d.ctx || { id: id(), pc: pc.id };
    if (!d.ctx) { song.contexts.push(c); close = 2; }   // also closes the "Add a context" drawer
    if (d.ref) song.contexts.forEach(x => { x.ref = false; });
    Object.assign(c, { key: d.key, bpm: d.bpm, capo: d.capo, ref: d.ref, codeId: d.codeId, values: d.values });
  }
  songs.forEach(s => s.contexts.forEach(c => { if (c.pc === pc.id) for (const k in c.values) if (!keep.has(k)) delete c.values[k]; }));
  refreshSong();
  await closeTop(close);
  drawAll();
  toast(d.kind === 'ctx' && !d.ctx ? `${name} added` : `${name} saved`);
}
async function removeField(layer, i) {
  const d = layer.d, f = d.fields[i], known = d.pc?.fields.some(x => x.id === f.id);
  if (known) {
    const n = usedBy(d.pc.id);
    const a = await ask({ title: `Remove "${f.name}"?`, text: n ? `The field and its text will be removed from all songs with the "${d.pc.name}" context (${nSongs(n)}) when you save.` : 'The field will be removed when you save.',
      buttons: [['Cancel', null, 'ghost'], ['Remove', 'yes', 'red']] });
    if (a?.value !== 'yes') return;
  }
  d.fields.splice(i, 1);
  draw(layer);
}

/* ---------- SongCode drawer ---------- */
function openSongCode(parent, code) {
  const d = { label: code?.label ?? '', text: code?.text ?? '@key C\n\nVerse\nC;G;Am;F\n' }, start = JSON.stringify(d), form = parent.d;
  openLayer({ label: 'SongCode', cls: 'wide', d, parent, code, dirty: () => JSON.stringify(d) !== start, focus: code ? null : '#label',
    render: () => `<div class="head"><h2>${code ? 'Edit SongCode' : 'New SongCode'}</h2><p class="muted">${esc(form.song.title)}</p></div>
      <div class="body" data-scroll style="display:flex;flex-direction:column;gap:12px"><div><label class="lab" for="label">Label</label><input type="text" id="label" value="${esc(d.label)}" data-in="label" placeholder="Original, Simplified…">
      ${d.error ? `<p class="err" role="alert">${esc(d.error)}</p>` : ''}</div>
      <textarea data-in="text" aria-label="SongCode" spellcheck="false" autocapitalize="off" style="flex:1;min-height:240px;resize:none;font:15px/1.6 ui-monospace,Menlo,Consolas,monospace">${esc(d.text)}</textarea></div>
      <div class="foot"><button class="btn full" data-a="saveCode">Save</button></div>` });
}
async function saveCode(layer) {
  const { d, code, parent } = layer, form = parent.d, song = form.song, label = d.label.trim();
  const clash = l => song.codes.some(k => k !== code && k.label.toLowerCase() === l.toLowerCase());
  if (!label || clash(label)) { layer.d.error = label ? `This song already has a SongCode called "${label}".` : 'Give this SongCode a label.'; draw(layer); $('#label', layer.panel).focus(); return; }
  let target = code;
  if (code) {
    const others = song.contexts.filter(c => c !== form.ctx && c.codeId === code.id);
    if (others.length && (d.text !== code.text || label !== code.label)) {
      const a = await ask({ title: 'Apply to all contexts, or just this one?',
        text: `"${code.label}" is also used by ${others.map(nameOf).join(', ')}. "Just this one" saves your changes as a new SongCode.`,
        buttons: [['Cancel', null, 'ghost'], ['Just this one', 'one', 'line'], ['All contexts', 'all']] });
      if (!a) return;
      if (a.value === 'one') target = null;
    }
  }
  if (target) Object.assign(target, { label, text: d.text });
  else {
    let l = label;
    if (code && label === code.label) { l = `${label} (${form.name.trim() || 'new context'})`; for (let n = 2; clash(l); n++) l = `${label} (${n})`; }
    song.codes.push(target = { id: id(), label: l, text: d.text });
  }
  /* The SongCode is saved now: keep the context pointing to it even if the form is then discarded. */
  const unchanged = snapshot(form) === form.saved;
  if (form.ctx) form.ctx.codeId = target.id;
  form.codeId = target.id;
  if (unchanged && form.ctx) form.saved = snapshot(form);
  refreshSong();
  await closeTop();
  drawAll();
  draw(parent);
  toast(`SongCode "${target.label}" saved`);
}
async function setKey() {
  if (!await needFlag() || !S) return;
  const song = S.song, code = codeOf(song, ctxOf(song, S.ctxId));
  const a = await ask({ title: 'Set the key', text: 'Which key is this chart written in? Go by the written chords, ignoring the capo.',
    html: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px"><select name="pc" aria-label="Key">${MAJOR.map((k, i) => `<option value="${i}">${k}${['Db','Eb','F#','Ab','Bb'].includes(k) ? ' / ' + ({ Db:'C#', Eb:'D#', 'F#':'Gb', Ab:'G#', Bb:'A#' })[k] : ''}</option>`).join('')}</select>
      <select name="mode" aria-label="Major or minor"><option value="">Major</option><option value="m">Minor</option></select></div>`,
    buttons: [['Cancel', null, 'ghost'], ['Set the key', 'yes']] });
  if (a?.value !== 'yes') return;
  const name = keyName(+a.form.pc, a.form.mode === 'm');
  code.text = `@key ${name}\n${code.text}`;
  drawAll();
  toast(`Key set to ${name}`);
}

/* ---------- menus and settings ---------- */
const sw = (label, on, action) => `<button class="switch" role="switch" aria-checked="${on}" data-a="${action}" data-f="${action}"><span>${label}</span><i></i></button>`;
function openNav() {
  openLayer({ live: true, label: 'Menu', cls: 'left side', render: () => `<div class="head"><h2>Livenotes</h2></div><nav class="body" data-scroll>
    <button class="menu-row" data-a="go" data-v="library">My Library</button>
    <button class="menu-row" disabled>Tags</button><button class="menu-row" data-a="go" data-v="contexts">Contexts</button>
    <button class="menu-row" disabled>Artists</button><button class="menu-row" disabled>Lists</button><div class="sep"></div>
    <div style="padding:8px 12px"><h3 style="color:var(--violet)">Prototype only</h3>${sw('Slow chord updates', demo.slow, 'slow')}${sw('Jessica is editing', demo.locked, 'locked')}
    <a class="muted" href="index.html" style="display:block;padding:12px 0">All prototypes</a></div></nav>` });
}
function openUserMenu() {
  openLayer({ live: true, label: 'Project menu', render: () => `<div class="body" data-scroll><p class="muted" style="padding:0 12px">Logged in as</p><p style="padding:0 12px 8px;font-weight:600">Sam Example</p>
    <button class="menu-row" data-a="settings">User settings</button><div class="sep"></div><p style="padding:8px 12px;font-weight:600">${esc(project.name)}</p>
    ${demo.locked ? '<p class="muted" style="padding:8px 12px">Jessica is editing</p>' : editing
      ? '<div class="menu-row" style="justify-content:space-between;color:var(--amber)">You are editing<button class="btn line mini" data-a="stopEdit">Stop editing</button></div>'
      : '<button class="menu-row" style="color:var(--blue-l)" data-a="startEdit">Start editing</button>'}</div>` });
}
function openSettings() {
  openLayer({ live: true, label: 'User settings', render: () => `<div class="head"><h2>User settings</h2></div><div class="body" data-scroll><section class="sec"><h3>Display</h3>
    <div class="card"><span class="lab">Show chords as</span>${chordSeg(prefs.chords, 'prefMode')}
    <p class="help" style="margin-bottom:12px">How every song opens. You can still switch inside a song.</p>
    ${sw('Offer to save it when I switch in a song', prefs.askChords, 'prefAsk')}</div></section></div>` });
}

/* ---------- events ---------- */
const actions = {
  nav: openNav, userMenu: openUserMenu, settings: openSettings, songMenu: openSongMenu, dockCapo, setKey,
  openSong: b => openSong(songs.find(s => s.id === b.dataset.id)),
  go: async b => { page = b.dataset.v; await closeTop(); drawPage(); },
  slow: () => { demo.slow = !demo.slow; drawAll(); },
  locked: () => { demo.locked = !demo.locked; if (demo.locked) editing = false; drawAll(); },
  startEdit: takeFlag,
  stopEdit: () => { editing = false; drawAll(); toast('You stopped editing'); },
  prefMode: b => { prefs.chords = b.dataset.v; drawAll(); },
  prefAsk: () => { prefs.askChords = !prefs.askChords; drawAll(); },
  mode: b => setMode(b.dataset.v),
  show: async b => { clearTimeout(capoTimer); const c = ctxOf(S.song, b.dataset.id); show(c.id); await closeTop(); drawAll(); toast(`${nameOf(c)} now showing`); },
  addCtx: async () => { if (await needFlag()) openPicker(); },
  pickPc: b => openContext(null, pcById(b.dataset.id)),
  editCtx: async b => {
    const c = ctxOf(S.song, b.dataset.id);
    if (c === S.song.library) return copyLibrary(S.song);
    if (await needFlag()) openContext(c);
  },
  editPc: async b => { if (await needFlag()) openProjectContext(pcById(b.dataset.id)); },
  bpm: (b, l) => { l.d.bpm = Math.max(20, Math.min(400, (l.d.bpm || 100) + +b.dataset.v)); $('#bpm', l.panel).value = l.d.bpm; },
  moveCapo: (b, l) => { l.d.capo = +b.dataset.v; draw(l); },
  ref: (b, l) => { l.d.ref = !l.d.ref; draw(l); },
  editCode: (b, l) => openSongCode(l, l.d.song.codes.find(k => k.id === b.dataset.id)),
  addField: (b, l) => { const f = { id: id(), name: '' }; l.d.fields.push(f); draw(l); $(`[data-f="fname-${f.id}"]`, l.panel).focus(); },
  removeField: (b, l) => removeField(l, +b.dataset.i),
  saveForm: (b, l) => saveForm(l), saveCode: (b, l) => saveCode(l),
};
document.addEventListener('click', async e => {
  if (pending) return;
  if (e.target.closest('.grip')) {
    if ((!editing || demo.locked) && await needFlag()) toast('You can now drag contexts to reorder them');
    return;
  }
  const b = e.target.closest('[data-a]');
  if (b) actions[b.dataset.a]?.(b, layers.at(-1));
});
const inputs = {
  liveCapo: v => setLiveCapo(+v), capo: (v, l) => { l.d.capo = +v; },
  key: (v, l) => { l.d.key = +v; draw(l); }, code: (v, l) => { l.d.codeId = v; draw(l); },
  bpm: (v, l) => { l.d.bpm = Math.round(+v); }, name: (v, l) => { l.d.name = v; },
  fname: (v, l, i) => { l.d.fields[i].name = v; }, fvalue: (v, l, i) => { l.d.values[l.d.fields[i].id] = v; },
  label: (v, l) => { l.d.label = v; }, text: (v, l) => { l.d.text = v; },
};
document.addEventListener('input', e => {
  const t = e.target;
  if (!t.dataset.in) return;
  inputs[t.dataset.in](t.value, layers.at(-1), +t.dataset.i);
  if (t.type === 'range') t.nextElementSibling.querySelectorAll('span').forEach((s, i) => s.classList.toggle('on', i === +t.value));
});
/* The capo slider decides whether the "move the capo too" suggestion still applies. */
document.addEventListener('change', e => { if (e.target.dataset.in === 'capo') draw(layers.at(-1)); });
drawPage();
