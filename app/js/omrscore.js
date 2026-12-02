// Bản nháp nốt đọc từ ảnh (đã được người học rà) -> cùng cấu trúc score mà musicxml.js trả về,
// để dùng lại nguyên phần Phát, Tập từng nốt và Gợi ý.
import { midiOf, noteLabel, noteLabelVi, degreeOf, STEP_SEMI } from './theory.js';

export const DUR_NAME = { 1: 'đen (1 phách)', 2: 'trắng (2 phách)', 4: 'tròn (4 phách)' };
const r5 = (x) => Math.round(x * 1e5) / 1e5;

// Số phách mỗi ô nhịp phổ biến nhất (gợi ý mặc định cho ô nhập nhịp).
export function guessBeats(notes) {
  const sums = new Map();
  for (const n of notes) sums.set(n.measure, (sums.get(n.measure) ?? 0) + n.dur);
  const freq = new Map();
  for (const v of sums.values()) freq.set(v, (freq.get(v) ?? 0) + 1);
  let best = 4, bc = 0;
  for (const [v, c] of freq) if (c > bc || (c === bc && v > best)) { best = v; bc = c; }
  return best;
}

export function validateDraftNote(n) {
  if (!(n.step in STEP_SEMI)) return `Tên nốt “${n.step}” không hợp lệ.`;
  if (!Number.isInteger(n.octave) || n.octave < 2 || n.octave > 7) return `Quãng tám ${n.octave} ngoài khoảng 2–7.`;
  if (![1, 2, 4].includes(n.dur)) return 'Trường độ chỉ gồm đen (1), trắng (2), tròn (4).';
  if (!Number.isInteger(n.measure) || n.measure < 1) return 'Số ô nhịp phải là số nguyên từ 1.';
  return null;
}

// notes: [{step, octave, dur, measure}] theo thứ tự đọc. Chỉ nhận tay phải, đơn âm.
export function scoreFromDraft(notes, { beatsPerMeasure = 4, tempo = 80, title = 'Bản nhạc đọc từ ảnh' } = {}) {
  if (!notes.length) throw new Error('Chưa có nốt nào được giữ lại để phát.');
  for (const n of notes) { const e = validateDraftNote(n); if (e) throw new Error(e); }
  if (!(beatsPerMeasure >= 1 && beatsPerMeasure <= 12)) throw new Error('Số phách mỗi ô nhịp phải từ 1 đến 12.');
  if (!(tempo >= 20 && tempo <= 240)) throw new Error('Tempo phải từ 20 đến 240.');
  const order = [...new Set(notes.map((n) => n.measure))].sort((a, b) => a - b);   // đánh số lại liên tục
  const warnings = [];
  const out = [], measures = [];
  let start = 0, id = 0;
  order.forEach((m, mi) => {
    let q = 0;
    for (const n of notes.filter((x) => x.measure === m)) {   // giữ thứ tự nhập trong ô nhịp
      const midi = midiOf(n.step, 0, n.octave);
      const note = { id: id++, part: 0, staff: '1', voice: '1', hand: 'right', step: n.step, alter: 0, octave: n.octave, midi,
        startQ: r5(start + q), durQ: n.dur, measure: mi + 1, fingering: null };
      note.label = noteLabel(note); note.labelVi = noteLabelVi(note); note.degree = degreeOf(n.step, n.octave);
      out.push(note); q += n.dur;
    }
    if (q !== beatsPerMeasure) warnings.push(`Ô nhịp ${mi + 1} có ${q} phách, khác ${beatsPerMeasure} phách đã khai báo. Hãy rà lại nốt hoặc số phách.`);
    const len = Math.max(q, beatsPerMeasure);
    measures.push({ index: mi + 1, number: String(mi + 1), startQ: r5(start), lengthQ: len });
    start += len;
  });
  warnings.unshift('Bản nhạc này đọc từ ảnh bằng model và đã được bạn rà lại. App không đọc được dấu hoá, dấu lặng, nốt móc và hợp âm từ ảnh.');
  return { title, rights: null, tempo, tempoFromScore: true, measures, notes: out, harmonies: [], totalQ: r5(start), warnings, fromImage: true };
}
