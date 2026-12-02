// Gợi ý học: số ngón, thế tay, hợp âm. Mọi giá trị đều gắn nguồn để người học biết đâu là dữ liệu bản nhạc, đâu là app tự tính.
//
// Quy tắc nguồn:
//  - Số ngón: 'score' (ghi trong MusicXML) > 'annotated-position' (suy từ thế tay đã chú thích) > 'app-position' (app tự chia cửa sổ 5 nốt, chỉ tay phải, nốt đơn) > null.
//  - Thế tay: 'annotation' (tệp chú thích) > 'app' (cửa sổ 5 nốt tự tính, chỉ tay phải).
//  - Hợp âm: 'score' (<harmony>) hoặc 'annotation'; chỉ có hiệu lực đến hết ô nhịp chứa ký hiệu.
import { parseNoteName, describeChord, FINGER_NAME } from './theory.js';

export const SOURCE_VI = {
  score: 'ghi trong bản nhạc',
  annotation: 'chú thích của bài',
  'annotated-position': 'suy ra từ thế tay đã chú thích',
  'app-position': 'app tự gợi ý, chỉ để tham khảo',
  app: 'app tự gợi ý, chỉ để tham khảo',
};
export const HAND_VI = { right: 'tay phải', left: 'tay trái' };

const EPS = 1e-4;
const WINDOW = 5; // số bậc diatonic của một thế tay năm ngón
const CHORD_FINGERS = {
  3: { right: [1, 3, 5], left: [5, 3, 1] },
  4: { right: [1, 2, 3, 5], left: [5, 3, 2, 1] },
};

export function groupByStart(notes) {
  const groups = [];
  for (const n of notes) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(g.startQ - n.startQ) < EPS) g.notes.push(n);
    else groups.push({ startQ: n.startQ, notes: [n] });
  }
  return groups;
}

// ---- Tệp chú thích (JSON) ----
// { "source": "...", "handPositions": [{hand, measure, beat, thumb:"C4", label}], "chords": [{measure, beat, symbol}] }
// beat tính theo phách đen, bắt đầu từ 1.
export function parseAnnotations(text, score) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Tệp chú thích không phải JSON hợp lệ.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Tệp chú thích phải là một đối tượng JSON.');
  const warnings = [];
  const when = (e, what) => {
    const m = score.measures[Number(e.measure) - 1];
    if (!m) { warnings.push(`Bỏ qua ${what}: ô nhịp ${e.measure} không có trong bản nhạc.`); return null; }
    return m.startQ + (e.beat == null ? 0 : Number(e.beat) - 1);
  };
  const handPositions = [];
  for (const e of data.handPositions ?? []) {
    const thumb = parseNoteName(e.thumb);
    const startQ = when(e, 'thế tay');
    if (!thumb || startQ == null || !['right', 'left'].includes(e.hand)) {
      if (startQ != null) warnings.push(`Bỏ qua một thế tay sai định dạng (${JSON.stringify(e)}).`);
      continue;
    }
    handPositions.push({ hand: e.hand, startQ, measure: Number(e.measure), thumb, label: e.label ?? null });
  }
  handPositions.sort((a, b) => a.startQ - b.startQ);
  const chords = [];
  for (const e of data.chords ?? []) {
    const startQ = when(e, 'hợp âm');
    if (startQ == null || !e.symbol) continue;
    chords.push({ startQ, measure: Number(e.measure), source: 'annotation', ...describeChord(e.symbol) });
  }
  return { source: data.source ?? null, handPositions, chords, warnings };
}

// ---- Dựng dữ liệu dạy cho cả bài ----
export function buildTeaching(score, annotations = null) {
  const ann = annotations ?? { handPositions: [], chords: [], warnings: [] };
  const posByGroup = new Map(); // `${hand}@${startQ}` -> {position, changed}
  const fingerCache = new Map(); // note.id -> {finger, source}

  for (const hand of ['right', 'left']) {
    const groups = groupByStart(score.notes.filter((n) => n.hand === hand));
    const annList = ann.handPositions.filter((p) => p.hand === hand);
    const annAt = (t) => { let r = null; for (const p of annList) if (p.startQ <= t + EPS) r = p; return r; };
    // Lượt 1: gán thế tay đã chú thích; gom nốt đơn tay phải còn lại thành các cửa sổ 5 bậc.
    const resolved = groups.map(() => null);
    let seg = null;
    const segments = [];
    groups.forEach((g, i) => {
      const a = annAt(g.startQ);
      if (a) {
        resolved[i] = { key: `ann:${annList.indexOf(a)}`, source: 'annotation', thumb: a.thumb, label: a.label };
        seg = null;
        return;
      }
      if (hand !== 'right' || g.notes.length !== 1) { seg = null; return; }
      const n = g.notes[0];
      if (seg && Math.max(seg.hi, n.degree) - Math.min(seg.lo, n.degree) < WINDOW) {
        seg.lo = Math.min(seg.lo, n.degree); seg.hi = Math.max(seg.hi, n.degree); seg.members.push(i);
        if (n.degree < seg.thumbNote.degree) seg.thumbNote = n;
      } else {
        seg = { id: segments.length, lo: n.degree, hi: n.degree, thumbNote: n, members: [i] };
        segments.push(seg);
      }
    });
    for (const s of segments) {
      for (const i of s.members) {
        resolved[i] = { key: `app:${s.id}`, source: 'app', thumb: parseNoteName(s.thumbNote.label), label: null };
      }
    }
    let prevKey = null;
    groups.forEach((g, i) => {
      const r = resolved[i];
      if (r) {
        posByGroup.set(`${hand}@${g.startQ}`, { position: r, changed: r.key !== prevKey, first: prevKey === null });
        prevKey = r.key;
        for (const n of g.notes) {
          if (n.fingering) { fingerCache.set(n.id, { finger: n.fingering, source: 'score' }); continue; }
          const d = hand === 'right' ? n.degree - r.thumb.degree : r.thumb.degree - n.degree;
          if (d >= 0 && d < WINDOW) fingerCache.set(n.id, { finger: d + 1, source: r.source === 'annotation' ? 'annotated-position' : 'app-position' });
        }
      } else {
        prevKey = null;
      }
    });
  }
  for (const n of score.notes) if (n.fingering) fingerCache.set(n.id, { finger: n.fingering, source: 'score' });

  const chords = [...score.harmonies, ...ann.chords].sort((a, b) => a.startQ - b.startQ);
  const measureAt = (t) => {
    let r = null;
    for (const m of score.measures) if (m.startQ <= t + EPS) r = m; else break;
    return r;
  };

  return {
    annotations: ann,
    chordAt(t) {
      const m = measureAt(t);
      let r = null;
      for (const c of chords) if (c.startQ <= t + EPS) r = c; else break;
      return r && m && r.measure === m.index ? r : null;
    },
    fingerOf: (n) => fingerCache.get(n.id) ?? { finger: null, source: null },
    positionOf: (hand, startQ) => posByGroup.get(`${hand}@${startQ}`) ?? null,
  };
}

function chordKeys(chord, hand, anchor, range) {
  const fingers = CHORD_FINGERS[chord?.intervals?.length]?.[hand];
  if (!fingers || (chord.bass && chord.bass !== chord.root)) return [];

  const root = parseNoteName(`${chord.root}4`).midi;
  const span = chord.intervals.at(-1);
  const minOctave = Math.ceil((range.lo - root) / 12);
  const maxOctave = Math.floor((range.hi - root - span) / 12);
  if (minOctave > maxOctave) return [];
  const nearestOctave = Math.round((anchor - root) / 12);
  const lowest = root + 12 * Math.max(minOctave, Math.min(maxOctave, nearestOctave));

  return chord.intervals.map((interval, i) => {
    const midi = lowest + interval;
    return { midi, label: `${chord.tones[i]}${Math.floor(midi / 12) - 1}`, finger: fingers[i] };
  });
}

// ---- Nội dung nút Gợi ý cho một sự kiện (nhóm nốt cùng lúc) ----
export function hintFor(teaching, event, range = { lo: 21, hi: 108 }) {
  const chord = teaching.chordAt(event.startQ);
  const byHand = new Map();
  for (const n of event.notes) {
    if (!byHand.has(n.hand)) byHand.set(n.hand, []);
    byHand.get(n.hand).push(n);
  }
  const sections = [];
  for (const [hand, ns] of byHand) {
    const pos = teaching.positionOf(hand, event.startQ);
    const keys = ns.map((n) => {
      const f = teaching.fingerOf(n);
      return { midi: n.midi, label: n.label, labelVi: n.labelVi, finger: f.finger, fingerName: f.finger ? FINGER_NAME[f.finger] : null, fingerSource: f.source };
    });
    let positionText = null, positionNote = null;
    if (pos) {
      const side = hand === 'right' ? 'ngón cái' : 'ngón cái (nốt cao nhất của thế tay)';
      positionText = `${side} đặt ở ${pos.position.thumb.label}${pos.position.label ? ` · ${pos.position.label}` : ''}`;
      positionNote = pos.first ? 'Đặt tay vào thế này trước khi chơi.' : pos.changed ? 'Đổi thế tay ở nốt này.' : null;
    }
    sections.push({
      hand, handVi: HAND_VI[hand], keys, positionText, positionNote,
      positionSource: pos?.position.source ?? null,
      fingerMissing: keys.some((k) => k.finger == null),
      chordKeys: chordKeys(chord, hand, hand === 'right' && pos ? pos.position.thumb.midi : ns[0].midi, range),
    });
  }
  return {
    sections, chord: chord ? { symbol: chord.symbol, vi: chord.vi, tones: chord.tones, source: chord.source } : null,
  };
}

export function hintLines(hint) {
  const lines = [];
  for (const s of hint.sections) {
    for (const k of s.keys) {
      lines.push({ kind: 'pitch', text: `Phím: ${k.label} (${k.labelVi}) · ${s.handVi}` });
      lines.push({
        kind: 'finger',
        text: k.finger
          ? `Ngón ${k.finger} (${k.fingerName}) — ${SOURCE_VI[k.fingerSource]}`
          : 'Chưa có gợi ý ngón cho nốt này (bản nhạc không ghi và nốt nằm ngoài thế tay app xử lý).',
      });
    }
    lines.push({
      kind: 'position',
      text: s.positionText
        ? `Thế tay (${s.handVi}): ${s.positionText} — ${SOURCE_VI[s.positionSource]}${s.positionNote ? `. ${s.positionNote}` : ''}`
        : `Thế tay (${s.handVi}): chưa có thông tin thế tay cho đoạn này.`,
    });
  }
  lines.push({
    kind: 'chord',
    text: hint.chord
      ? `Hợp âm: ${hint.chord.symbol} — ${hint.chord.vi}${hint.chord.tones ? ` (${hint.chord.tones.join('–')})` : ''} — ${SOURCE_VI[hint.chord.source]}`
      : 'Hợp âm: bản nhạc chưa ghi hợp âm cho đoạn này.',
  });
  for (const s of hint.sections) {
    if (s.chordKeys.length === 0) continue;
    lines.push({ kind: 'chord-shape', text: `Thế tay hợp âm (${s.handVi}, thể gốc)`, handDiagram: s });
  }
  return lines;
}
