import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreFromDraft, guessBeats, validateDraftNote } from '../../app/js/omrscore.js';
import { buildTeaching, hintFor } from '../../app/js/teaching.js';
import { selectNotes, buildEvents, Practice, activeAt } from '../../app/js/timeline.js';

const n = (step, octave, dur, measure) => ({ step, octave, dur, measure });
const draft = [n('E', 4, 1, 1), n('G', 4, 2, 1), n('A', 4, 1, 1), n('C', 5, 4, 2)];

test('bản nháp từ ảnh -> score: thời điểm, trường độ, MIDI, ô nhịp', () => {
  const s = scoreFromDraft(draft, { beatsPerMeasure: 4, tempo: 70, title: 'x' });
  assert.deepEqual(s.notes.map((x) => [x.label, x.startQ, x.durQ, x.midi, x.measure]),
    [['E4', 0, 1, 64, 1], ['G4', 1, 2, 67, 1], ['A4', 3, 1, 69, 1], ['C5', 4, 4, 72, 2]]);
  assert.deepEqual(s.measures.map((m) => [m.index, m.startQ, m.lengthQ]), [[1, 0, 4], [2, 4, 4]]);
  assert.equal(s.totalQ, 8); assert.equal(s.tempo, 70); assert.equal(s.fromImage, true);
  assert.ok(s.notes.every((x) => x.hand === 'right' && x.fingering === null));
  assert.ok(s.warnings.some((w) => /đọc từ ảnh/.test(w)));
});

test('ô nhịp sai số phách bị cảnh báo; ô nhịp thiếu số được đánh lại liên tục', () => {
  const s = scoreFromDraft([n('C', 4, 1, 3), n('D', 4, 1, 3), n('E', 4, 4, 7)], { beatsPerMeasure: 4 });
  assert.deepEqual(s.measures.map((m) => m.index), [1, 2]);
  assert.ok(s.warnings.some((w) => /Ô nhịp 1 có 2 phách/.test(w)));
  assert.equal(s.measures[1].startQ, 4);
});

test('score từ ảnh dùng được với Phát, Tập và Gợi ý', () => {
  const s = scoreFromDraft(draft, { beatsPerMeasure: 4 });
  assert.deepEqual(activeAt(selectNotes(s), 1.5).map((x) => x.label), ['G4']);
  const p = new Practice(buildEvents(selectNotes(s, { hands: ['right'] })));
  assert.equal(p.total, 4);
  assert.equal(p.press(64), 'correct');
  const t = buildTeaching(s);
  const h = hintFor(t, buildEvents(s.notes)[1]);                     // G4
  assert.equal(h.sections[0].keys[0].label, 'G4');
  assert.equal(h.sections[0].keys[0].finger, 3);                     // cửa sổ E4..C5: E=1 F=2 G=3
  assert.equal(h.sections[0].keys[0].fingerSource, 'app-position');
  assert.equal(h.chord, null);
});

test('kiểm tra đầu vào: nốt, trường độ, nhịp, tempo, rỗng', () => {
  assert.throws(() => scoreFromDraft([]), /Chưa có nốt/);
  assert.throws(() => scoreFromDraft([n('H', 4, 1, 1)]), /không hợp lệ/);
  assert.throws(() => scoreFromDraft([n('C', 4, 3, 1)]), /Trường độ/);
  assert.throws(() => scoreFromDraft([n('C', 4, 1, 0)]), /ô nhịp/);
  assert.throws(() => scoreFromDraft(draft, { beatsPerMeasure: 0 }), /phách/);
  assert.throws(() => scoreFromDraft(draft, { tempo: 5 }), /Tempo/);
  assert.equal(validateDraftNote(n('C', 4, 1, 1)), null);
});

test('đoán số phách mỗi ô nhịp theo ô nhịp phổ biến nhất', () => {
  assert.equal(guessBeats([n('C', 4, 2, 1), n('D', 4, 1, 1), n('E', 4, 4, 2), n('F', 4, 1, 3), n('G', 4, 2, 3), n('A', 4, 1, 3)]), 4);
  assert.equal(guessBeats([n('C', 4, 1, 1), n('D', 4, 2, 1), n('E', 4, 1, 2), n('F', 4, 2, 2)]), 3);
});
