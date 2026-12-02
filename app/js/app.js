import { loadScoreBytes } from './musicxml.js';
import { buildTeaching, parseAnnotations, hintFor, hintLines } from './teaching.js';
import { selectNotes, rangeBounds, buildEvents, Practice } from './timeline.js';
import { Piano } from './audio.js';
import { Player } from './player.js';
import { Keyboard } from './keyboard.js';
import { createHandDiagram } from './hand-diagram.js';
import { initOmr } from './omr.js';

const $ = (id) => document.getElementById(id);
const piano = new Piano();
const state = { score: null, teaching: null, annName: null, fileName: null, practice: null, playNotes: [] };

const keyboard = new Keyboard($('piano'), $('falling'), { onKey: (m) => onKeyPressed(m) });
const player = new Player(piano, {
  onFrame: (q, active) => {
    keyboard.setLit(active);
    keyboard.drawFalling(state.playNotes, q);
    $('pos').textContent = q == null || !state.score ? '' : `Ô nhịp ${measureAt(q)}`;
  },
  onEnd: () => { $('play').disabled = !state.score; $('stop').disabled = true; },
});

const measureAt = (q) => { let r = 1; for (const m of state.score.measures) if (m.startQ <= q + 1e-4) r = m.index; return r; };

// ---------- thông báo ----------
function setStatus(msg, ok = false) {
  const el = $('status');
  el.hidden = !msg; el.textContent = msg ?? ''; el.classList.toggle('ok', ok);
}

// ---------- mở bản nhạc ----------
async function openScore(bytes, name, ann = null) {
  let score, teaching = null, annotations = null;
  try {
    score = await loadScoreBytes(bytes, name);
    if (ann) annotations = parseAnnotations(ann.text, score);
    teaching = buildTeaching(score, annotations);
  } catch (e) {
    // Giữ nguyên bản đang tập khi mở lỗi.
    setStatus(`Không mở được “${name}”. ${e.message}${state.score ? ` Bản đang tập (“${state.score.title}”) vẫn được giữ nguyên.` : ''}`);
    return false;
  }
  return commitScore(score, teaching, name, ann);
}

// Đưa một score đã dựng sẵn (từ MusicXML hoặc từ ảnh đã rà) vào trình phát và phần tập.
function commitScore(score, teaching, name, ann = null) {
  player.stop(false);
  Object.assign(state, { score, teaching, fileName: name, annName: ann?.name ?? null });
  keyboard.setRange(Math.min(...score.notes.map((n) => n.midi)), Math.max(...score.notes.map((n) => n.midi)));
  $('from').max = $('to').max = score.measures.length;
  $('from').value = 1; $('to').value = Math.min(8, score.measures.length);
  for (const id of ['from', 'to', 'speed', 'play', 'ann', 'autolisten']) $(id).disabled = false;
  document.querySelectorAll('input[name=hand]').forEach((r) => { r.disabled = false; });
  $('ann-label').removeAttribute('aria-disabled');
  renderInfo();
  setStatus(`Đã mở “${score.title}” (${name}).`, true);
  startPractice();
  return true;
}

function renderInfo() {
  const { score, teaching } = state;
  $('info').hidden = false;
  $('title').textContent = score.title;
  const count = (h) => score.notes.filter((n) => n.hand === h).length;
  const fing = score.notes.filter((n) => n.fingering).length;
  const ann = teaching.annotations;
  const facts = [
    `${score.measures.length} ô nhịp`, `${score.notes.length} nốt (phải ${count('right')}, trái ${count('left')})`,
    `Tempo ${score.tempo}${score.tempoFromScore ? '' : ' (mặc định, bản nhạc không ghi)'} ♩/phút`,
    `Số ngón ghi trong bản nhạc: ${fing ? `${fing} nốt` : 'không có'}`,
    `Hợp âm ghi trong bản nhạc: ${score.harmonies.length || 'không có'}`,
    `Chú thích thế tay/hợp âm: ${ann.handPositions.length + ann.chords.length ? `${ann.handPositions.length} thế tay, ${ann.chords.length} hợp âm` : 'không có'}`,
  ];
  $('facts').replaceChildren(...facts.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  $('warnings').replaceChildren(...[...score.warnings, ...ann.warnings].map((t) => Object.assign(document.createElement('li'), { textContent: `Lưu ý: ${t}` })));
  $('ann-state').textContent = state.annName ? `Đang dùng: ${state.annName}` : '';
}

// ---------- phát mẫu ----------
function currentRange() {
  const from = Math.max(1, Math.round(Number($('from').value) || 1));
  const to = Math.max(1, Math.round(Number($('to').value) || from));
  return rangeBounds(state.score, from, to);
}
function play() {
  if (!state.score) return;
  const r = currentRange();
  const notes = selectNotes(state.score, { from: r.from, to: r.to });
  state.playNotes = notes;
  try {
    player.play(notes, r, state.score.tempo, Number($('speed').value));
  } catch (e) { setStatus(e.message); return; }
  $('play').disabled = true; $('stop').disabled = false;
}

// ---------- tập từng nốt ----------
const handsOf = () => {
  const v = document.querySelector('input[name=hand]:checked').value;
  return v === 'both' ? ['right', 'left'] : [v];
};
function startPractice() {
  if (!state.score) return;
  const r = currentRange();
  const events = buildEvents(selectNotes(state.score, { from: r.from, to: r.to, hands: handsOf() }));
  state.practice = new Practice(events);
  for (const id of ['listen', 'hint', 'prev', 'next', 'restart']) $(id).disabled = events.length === 0;
  onStep(true);
}
function clearHint() { $('hint-box').hidden = true; $('hint-box').replaceChildren(); keyboard.setTarget([]); }
function onStep(silent = false) {
  clearHint();
  $('feedback').textContent = ''; $('feedback').className = 'feedback';
  const p = state.practice;
  if (!p || p.total === 0) { $('step').textContent = 'Đoạn và tay đã chọn không có nốt để tập.'; return; }
  if (p.done) {
    $('step').textContent = `Hoàn thành đoạn tập (${p.total} bước). Bấm “Tập lại từ đầu” để luyện lại.`;
    return;
  }
  const ev = p.current;
  $('step').textContent = `Bước ${p.index + 1}/${p.total} · ô nhịp ${ev.notes[0].measure}${ev.notes.length > 1 ? ` · ${ev.notes.length} nốt cùng lúc` : ''}`;
  if (!silent && $('autolisten').checked) listen();
}
function listen() {
  const ev = state.practice?.current; if (!ev) return;
  try {
    const t = piano.now + 0.03;
    for (const n of ev.notes) piano.note(n.midi, t, 0.9);
  } catch (e) { setStatus(e.message); }
}
function showHint() {
  const p = state.practice, ev = p?.current; if (!ev) return;
  const hint = hintFor(state.teaching, ev, keyboard);
  const lines = hintLines(hint);
  $('hint-box').replaceChildren(...lines.map((line) => {
    const item = Object.assign(document.createElement('li'), { className: line.kind, textContent: line.text });
    if (line.handDiagram) item.append(createHandDiagram(line.handDiagram));
    return item;
  }));
  $('hint-box').hidden = false;
  keyboard.setTarget(ev.notes.map((n) => n.midi), hint.sections.flatMap((s) => s.chordKeys.map((key) => key.midi)));
  p.hinted = true;
}
function onKeyPressed(midi) {
  try { piano.note(midi, piano.now + 0.01, 0.7); } catch (e) { setStatus(e.message); return; }
  const p = state.practice;
  if (!p || p.done || !p.total) return;
  const res = p.press(midi);
  const fb = $('feedback');
  if (res === 'correct') {
    keyboard.flash(midi, 'ok');
    onStep(true);
    fb.textContent = p.done ? 'Đúng! Bạn đã hoàn thành đoạn tập.' : 'Đúng! Sang nốt tiếp theo.';
    fb.className = 'feedback good';
    if (!p.done && $('autolisten').checked) setTimeout(listen, 450);
  } else if (res === 'partial') {
    keyboard.flash(midi, 'ok');
    fb.textContent = 'Đúng một nốt, còn nốt khác trong cụm này.'; fb.className = 'feedback good';
  } else if (res === 'wrong') {
    keyboard.flash(midi, 'bad');
    fb.textContent = p.mistakes >= 2 ? 'Chưa đúng. Bấm “Gợi ý” để xem phím cần bấm.' : 'Chưa đúng, thử lại. Bấm “Nghe nốt” để nghe lại.';
    fb.className = 'feedback bad';
  }
}

// ---------- sự kiện ----------
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  await openScore(new Uint8Array(await f.arrayBuffer()), f.name);
});
$('ann').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || !state.score) return;
  try {
    const ann = parseAnnotations(await f.text(), state.score);
    state.teaching = buildTeaching(state.score, ann); state.annName = f.name;
    renderInfo(); startPractice();
    setStatus(`Đã áp dụng chú thích “${f.name}”.`, true);
  } catch (err) { setStatus(`Không dùng được “${f.name}”. ${err.message}`); }
});
$('open-sample').addEventListener('click', async () => {
  const s = samples.find((x) => x.id === $('samples').value); if (!s) return;
  try {
    const res = await fetch(s.file);
    if (!res.ok) throw new Error(s.fetchHint ?? `Không tải được ${s.file} (HTTP ${res.status}).`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    let ann = null;
    if (s.annotations) {
      const ar = await fetch(s.annotations);
      if (ar.ok) ann = { text: await ar.text(), name: s.annotations.split('/').pop() };
    }
    await openScore(bytes, s.file.split('/').pop(), ann);
  } catch (e) { setStatus(e.message); }
});
$('play').addEventListener('click', play);
$('stop').addEventListener('click', () => player.stop(false));
for (const id of ['from', 'to']) $(id).addEventListener('change', () => { player.stop(false); startPractice(); });
document.querySelectorAll('input[name=hand]').forEach((r) => r.addEventListener('change', startPractice));
$('listen').addEventListener('click', listen);
$('hint').addEventListener('click', showHint);
$('next').addEventListener('click', () => { state.practice?.next(); onStep(); });
$('prev').addEventListener('click', () => { state.practice?.prev(); onStep(); });
$('restart').addEventListener('click', startPractice);
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!state.practice?.total) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowright') $('next').click(); else if (k === 'arrowleft') $('prev').click();
  else if (k === 'h') $('hint').click(); else if (k === 'l') $('listen').click();
});

// ---------- danh sách bài mẫu ----------
let samples = [];
(async () => {
  try {
    samples = await (await fetch('samples/index.json')).json();
    $('samples').replaceChildren(...samples.map((s) => Object.assign(document.createElement('option'), { value: s.id, textContent: s.title })));
  } catch {
    $('open-sample').disabled = true; $('samples').disabled = true;
  }
})();

initOmr({
  onConfirm: (score, name) => {   // bản nháp từ ảnh đã được người học rà và xác nhận
    commitScore(score, buildTeaching(score, null), name);
  },
});

window.__pianoApp = { state, openScore, piano }; // để kiểm thử thủ công trong trình duyệt
