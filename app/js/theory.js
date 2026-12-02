// Tên nốt, số ngón và hợp âm bằng tiếng Việt.

export const STEP_INDEX = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
export const STEP_SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const VI_STEP = { C: 'Đô', D: 'Rê', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
export const FINGER_NAME = { 1: 'ngón cái', 2: 'ngón trỏ', 3: 'ngón giữa', 4: 'ngón áp út', 5: 'ngón út' };

const acc = (alter) => (alter > 0 ? '#'.repeat(alter) : alter < 0 ? 'b'.repeat(-alter) : '');
const viAcc = (alter) => (alter > 0 ? ' thăng'.repeat(alter) : alter < 0 ? ' giáng'.repeat(-alter) : '');

export const midiOf = (step, alter, octave) => 12 * (octave + 1) + STEP_SEMI[step] + alter;
export const degreeOf = (step, octave) => 7 * octave + STEP_INDEX[step]; // bậc trên khuông, bỏ qua dấu hoá

export const noteLabel = (n) => `${n.step}${acc(n.alter)}${n.octave}`;
export const noteLabelVi = (n) => `${VI_STEP[n.step]}${viAcc(n.alter)} ${n.octave}`;

export function parseNoteName(s) {
  const m = /^([A-G])(#{1,2}|b{1,2})?(-?\d)$/.exec(String(s ?? '').trim());
  if (!m) return null;
  const alter = !m[2] ? 0 : m[2][0] === '#' ? m[2].length : -m[2].length;
  const octave = Number(m[3]);
  const n = { step: m[1], alter, octave };
  return { ...n, midi: midiOf(n.step, alter, octave), degree: degreeOf(n.step, octave), label: noteLabel(n), labelVi: noteLabelVi(n) };
}

export function midiName(midi, flats = false) {
  const sharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const flat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  return (flats ? flat : sharp)[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}
export const isBlack = (midi) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);

// ---- Hợp âm ----
const KINDS = {
  '': { semis: [0, 4, 7], vi: 'trưởng' },
  m: { semis: [0, 3, 7], vi: 'thứ' },
  7: { semis: [0, 4, 7, 10], vi: 'bảy (át)' },
  maj7: { semis: [0, 4, 7, 11], vi: 'trưởng bảy' },
  m7: { semis: [0, 3, 7, 10], vi: 'thứ bảy' },
  dim: { semis: [0, 3, 6], vi: 'giảm' },
  aug: { semis: [0, 4, 8], vi: 'tăng' },
  sus4: { semis: [0, 5, 7], vi: 'sus4' },
  sus2: { semis: [0, 2, 7], vi: 'sus2' },
  6: { semis: [0, 4, 7, 9], vi: 'sáu' },
};
const KIND_SUFFIX = {
  major: '', minor: 'm', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7',
  diminished: 'dim', augmented: 'aug', 'suspended-fourth': 'sus4', 'suspended-second': 'sus2',
  'major-sixth': '6',
};
const SUFFIX_ALIAS = { maj: '', M: '', min: 'm', '-': 'm', 'Δ': 'maj7', M7: 'maj7', '°': 'dim', '+': 'aug' };

// Hậu tố ký hiệu từ <kind>. Thuộc tính text (nếu có) là chữ người soạn muốn in; text="" nghĩa là không in hậu tố.
// Trả về null nếu kiểu hợp âm chưa được hỗ trợ.
export function suffixFromKind(kind, text) {
  if (text != null && text !== '') return text;
  return KIND_SUFFIX[kind] ?? null;
}

// symbol: "C", "Am7", "G7", "F#dim", "Bb", "C/E"
export function describeChord(symbol) {
  const m = /^([A-G])(#|b)?([^/]*)(?:\/([A-G])(#|b)?)?$/.exec(String(symbol).trim());
  if (!m) return { symbol: String(symbol), valid: false, vi: String(symbol), tones: null };
  const rootAlter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  let suffix = m[3];
  if (suffix in SUFFIX_ALIAS) suffix = SUFFIX_ALIAS[suffix];
  const kind = KINDS[suffix];
  const rootName = `${m[1]}${m[2] ?? ''}`;
  const viRoot = VI_STEP[m[1]] + viAcc(rootAlter);
  let tones = null;
  if (kind) {
    const flats = m[2] === 'b' || (m[1] === 'F' && !m[2]);
    const root = STEP_SEMI[m[1]] + rootAlter + 60;
    tones = kind.semis.map((s) => midiName(root + s, flats).replace(/-?\d+$/, ''));
  }
  return {
    symbol: String(symbol).trim(), valid: true, root: rootName,
    bass: m[4] ? `${m[4]}${m[5] ?? ''}` : null, tones, intervals: kind?.semis ?? null,
    vi: kind ? `${viRoot} ${kind.vi}` : `${viRoot} (${suffix})`,
  };
}
