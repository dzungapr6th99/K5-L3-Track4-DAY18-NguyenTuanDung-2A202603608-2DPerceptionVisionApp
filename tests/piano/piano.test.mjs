import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadScoreBytes, parseMusicXml, ScoreError } from '../../app/js/musicxml.js';
import { parseXml } from '../../app/js/xml.js';
import { buildTeaching, parseAnnotations, hintFor, hintLines } from '../../app/js/teaching.js';
import { selectNotes, rangeBounds, buildEvents, Practice, activeAt, secPerQuarter } from '../../app/js/timeline.js';
import { describeChord, parseNoteName } from '../../app/js/theory.js';
import { readSample, readText, makeMxl, enc, miniScore, ODE, haveOde } from './helpers.mjs';

const demoXml = () => readText('c-position-demo.musicxml');
const demoAnn = () => readText('c-position-demo.annotations.json');
async function demo() {
  const score = await loadScoreBytes(readSample('c-position-demo.musicxml'), 'c-position-demo.musicxml');
  const teaching = buildTeaching(score, parseAnnotations(demoAnn(), score));
  return { score, teaching };
}
// Bước tập của tay phải ở ô nhịp m, nốt có nhãn label (lần xuất hiện đầu tiên).
function eventAt(score, measure, label, hand = 'right') {
  const ev = buildEvents(selectNotes(score, { from: 1, to: 8, hands: [hand] }));
  return ev.find((e) => e.notes[0].measure === measure && e.notes.some((n) => n.label === label));
}

test('xml: DOCTYPE, thuộc tính, thực thể, CDATA', () => {
  const r = parseXml('<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x "y">]><a k="1" j=\'2\'><!-- c --><b>x &amp; y</b><c/><d><![CDATA[<z>]]></d></a>');
  assert.equal(r.name, 'a'); assert.equal(r.attrs.j, '2');
  assert.equal(r.children[0].text, 'x & y'); assert.equal(r.children[2].text, '<z>');
});

test('mở .musicxml mẫu: ô nhịp, nốt, trường độ, tempo, hợp âm', async () => {
  const { score } = await demo();
  assert.equal(score.measures.length, 8);
  assert.equal(score.tempo, 80);
  assert.equal(score.totalQ, 32);
  const rh = score.notes.filter((n) => n.hand === 'right'), lh = score.notes.filter((n) => n.hand === 'left');
  assert.equal(rh.length, 24); assert.equal(lh.length, 8);
  assert.deepEqual(rh.slice(0, 4).map((n) => n.label), ['C4', 'D4', 'E4', 'F4']);
  assert.deepEqual(rh.slice(0, 4).map((n) => n.startQ), [0, 1, 2, 3]);
  const g = rh.find((n) => n.measure === 2 && n.label === 'G4');
  assert.equal(g.startQ, 4); assert.equal(g.durQ, 2);        // nốt trắng
  assert.equal(rh.filter((n) => n.fingering).length, 7);
  assert.deepEqual(score.harmonies.map((h) => `${h.measure}:${h.symbol}`), ['1:C', '2:C', '3:G7', '4:C', '8:G']);
  assert.equal(score.rights, 'CC0 1.0 - phát hành vào phạm vi công cộng');
});

test('mở .mxl (zip deflate và stored) cho kết quả giống .musicxml', async () => {
  const a = await loadScoreBytes(readSample('c-position-demo.musicxml'), 'a.musicxml');
  for (const method of [8, 0]) {
    const b = await loadScoreBytes(makeMxl(demoXml(), { method }), 'a.mxl');
    assert.deepEqual(b.notes.map((n) => [n.label, n.startQ, n.durQ]), a.notes.map((n) => [n.label, n.startQ, n.durQ]));
    assert.equal(b.measures.length, 8);
  }
});

test('bài MuseTrainer Ode to Joy: đối chiếu ô nhịp, tempo và vài nốt', { skip: !haveOde && 'chạy scripts/fetch_musetrainer_sample.py trước' }, async () => {
  const s = await loadScoreBytes(new Uint8Array(fs.readFileSync(ODE)), 'Ode_to_Joy_Easy_variation.mxl');
  assert.equal(s.title, 'Ode to Joy');
  assert.equal(s.measures.length, 17); assert.equal(s.tempo, 140);
  assert.equal(s.notes.length, 123);
  const rh = s.notes.filter((n) => n.hand === 'right');
  assert.deepEqual(rh.slice(0, 4).map((n) => [n.label, n.startQ, n.durQ]), [['B4', 0, 1], ['B4', 1, 1], ['C5', 2, 1], ['D5', 3, 1]]);
  const lh = s.notes.filter((n) => n.hand === 'left').slice(0, 3);
  assert.deepEqual(lh.map((n) => n.label), ['G3', 'B3', 'D4']);   // hợp âm tay trái cùng lúc
  assert.ok(lh.every((n) => n.startQ === 0 && n.durQ === 4));
  assert.equal(s.notes.find((n) => n.measure === 2 && n.hand === 'left').label, 'F#3');
});

test('Ode to Joy không có số ngón: app tự gợi ý thế tay Sol và nói rõ là app gợi ý', { skip: !haveOde }, async () => {
  const s = await loadScoreBytes(new Uint8Array(fs.readFileSync(ODE)), 'o.mxl');
  const t = buildTeaching(s);
  const ev = buildEvents(selectNotes(s, { from: 1, to: 1, hands: ['right'] }))[0]; // B4
  const h = hintFor(t, ev);
  assert.equal(h.sections[0].keys[0].finger, 3);                   // G4=1 A4=2 B4=3
  assert.equal(h.sections[0].keys[0].fingerSource, 'app-position');
  assert.match(h.sections[0].positionText, /G4/);
  assert.equal(h.chord, null);                                      // bản nhạc không ghi hợp âm
  assert.match(hintLines(h).at(-1).text, /chưa ghi hợp âm/);
  const lh = hintFor(t, buildEvents(selectNotes(s, { from: 1, to: 1, hands: ['left'] }))[0]);
  assert.equal(lh.sections[0].keys.length, 3);
  assert.ok(lh.sections[0].keys.every((k) => k.finger === null));  // tay trái không tự đoán ngón
});

test('gợi ý E4 trong thế tay Đô: tay phải, ngón 3, ngón cái ở C4', async () => {
  const { score, teaching } = await demo();
  // Ô nhịp 1: số ngón ghi trong bản nhạc.
  let h = hintFor(teaching, eventAt(score, 1, 'E4'));
  let s = h.sections[0];
  assert.equal(s.hand, 'right'); assert.equal(s.keys[0].label, 'E4'); assert.equal(s.keys[0].labelVi, 'Mi 4');
  assert.equal(s.keys[0].finger, 3); assert.equal(s.keys[0].fingerName, 'ngón giữa'); assert.equal(s.keys[0].fingerSource, 'score');
  assert.match(s.positionText, /ngón cái đặt ở C4/);
  assert.equal(s.positionNote, null);                              // chỉ báo ở nốt đầu đoạn
  assert.match(hintFor(teaching, eventAt(score, 1, 'C4')).sections[0].positionNote, /Đặt tay/);
  assert.equal(h.chord.symbol, 'C'); assert.deepEqual(h.chord.tones, ['C', 'E', 'G']); assert.equal(h.chord.source, 'score');
  assert.deepEqual(s.chordKeys.map((k) => [k.label, k.finger]), [['C4', 1], ['E4', 3], ['G4', 5]]);
  // Ô nhịp 3: bản nhạc không ghi ngón, app suy ra từ thế tay đã chú thích.
  h = hintFor(teaching, eventAt(score, 3, 'E4'));
  s = h.sections[0];
  assert.equal(s.keys[0].finger, 3); assert.equal(s.keys[0].fingerSource, 'annotated-position');
  assert.match(s.positionText, /C4/); assert.equal(s.positionNote, null);
  assert.equal(h.chord.symbol, 'G7'); assert.equal(h.chord.vi, 'Sol bảy (át)');
  assert.deepEqual(s.chordKeys.map((k) => [k.label, k.finger]), [['G3', 1], ['B3', 2], ['D4', 3], ['F4', 5]]);
  assert.ok(hintLines(h).some((l) => l.kind === 'finger' && /suy ra từ thế tay/.test(l.text)));
});

test('đổi thế tay được báo ở nốt đầu đoạn mới, đoạn thiếu chú thích báo chưa có hợp âm', async () => {
  const { score, teaching } = await demo();
  const h = hintFor(teaching, eventAt(score, 5, 'G4'));
  const s = h.sections[0];
  assert.match(s.positionText, /G4/); assert.match(s.positionNote, /Đổi thế tay/);
  assert.equal(s.keys[0].finger, 1);
  assert.equal(h.chord, null);                                     // ô nhịp 5–7 không ghi hợp âm
  assert.match(hintLines(h).at(-1).text, /chưa ghi hợp âm/);
  assert.equal(hintFor(teaching, eventAt(score, 6, 'D5')).sections[0].keys[0].finger, 5);
  assert.equal(hintFor(teaching, eventAt(score, 8, 'G4')).chord.symbol, 'G'); // chỉ ô nhịp có ký hiệu
});

test('tay trái: thiếu số ngón thì báo chưa có gợi ý, không đoán', async () => {
  const { score, teaching } = await demo();
  const h = hintFor(teaching, eventAt(score, 1, 'C3', 'left'));
  assert.equal(h.sections[0].hand, 'left');
  assert.equal(h.sections[0].keys[0].finger, null);
  assert.deepEqual(h.sections[0].chordKeys.map((k) => [k.label, k.finger]), [['C3', 5], ['E3', 3], ['G3', 1]]);
  const lines = hintLines(h).map((l) => l.text).join('\n');
  assert.match(lines, /Chưa có gợi ý ngón/); assert.match(lines, /chưa có thông tin thế tay/);
});

test('thế tay tự tính: cửa sổ 5 nốt, tách đoạn khi vượt tầm tay', async () => {
  const s = parseMusicXml(miniScore(['C4', 'E4', 'G4', 'D4', 'C5', 'E5']));
  const t = buildTeaching(s);
  const ev = buildEvents(s.notes);
  const f = (i) => t.fingerOf(ev[i].notes[0]);
  assert.deepEqual([0, 1, 2, 3].map((i) => f(i).finger), [1, 3, 5, 2]);
  assert.equal(f(0).source, 'app-position');
  assert.equal(f(4).finger, 1);                                    // C5 mở thế tay mới
  assert.equal(t.positionOf('right', ev[4].startQ).changed, true);
  assert.equal(t.positionOf('right', ev[1].startQ).changed, false);
});

test('ghi chú ngón trong MusicXML luôn thắng số tự tính', () => {
  const x = miniScore(['C4', 'D4']).replace('<octave>4</octave></pitch><duration>1</duration><voice>1</voice></note><note>',
    '<octave>4</octave></pitch><duration>1</duration><voice>1</voice><notations><technical><fingering>2</fingering></technical></notations></note><note>');
  const s = parseMusicXml(x);
  assert.equal(buildTeaching(s).fingerOf(s.notes[0]).finger, 2);
  assert.equal(buildTeaching(s).fingerOf(s.notes[0]).source, 'score');
});

test('chú thích hợp âm của bài bù cho bản nhạc không có <harmony>', async () => {
  const s = await loadScoreBytes(new TextEncoder().encode(miniScore(['C4', 'E4'])), 'a.musicxml');
  const ann = parseAnnotations(JSON.stringify({ chords: [{ measure: 1, beat: 1, symbol: 'Am7' }] }), s);
  const c = buildTeaching(s, ann).chordAt(0);
  assert.equal(c.symbol, 'Am7'); assert.equal(c.source, 'annotation'); assert.deepEqual(c.tones, ['A', 'C', 'E', 'G']);
  assert.equal(describeChord('Bb').vi, 'Si giáng trưởng');
  assert.deepEqual(describeChord('Bb').tones, ['Bb', 'D', 'F']);
  const inverted = parseAnnotations(JSON.stringify({ chords: [{ measure: 1, symbol: 'C/E' }] }), s);
  const hint = hintFor(buildTeaching(s, inverted), buildEvents(s.notes)[0]);
  assert.equal(hint.chord.symbol, 'C/E');
  assert.deepEqual(hint.sections[0].chordKeys, []);
});

test('tệp chú thích sai bị báo bằng tiếng Việt, ô nhịp ngoài phạm vi bị bỏ qua có cảnh báo', async () => {
  const { score } = await demo();
  assert.throws(() => parseAnnotations('{oops', score), /không phải JSON hợp lệ/);
  assert.throws(() => parseAnnotations('[]', score), /đối tượng JSON/);
  const a = parseAnnotations(JSON.stringify({ handPositions: [{ hand: 'right', measure: 99, thumb: 'C4' }] }), score);
  assert.equal(a.handPositions.length, 0); assert.match(a.warnings[0], /ô nhịp 99/);
});

test('phát: phím sáng đúng lúc và đúng trường độ, tốc độ chậm kéo dài thời gian', async () => {
  const { score } = await demo();
  const notes = selectNotes(score, { from: 1, to: 2 });
  const at = (q) => activeAt(notes, q).map((n) => n.label).sort();
  assert.deepEqual(at(0), ['C3', 'C4']);                           // tay trái giữ cả ô nhịp
  assert.deepEqual(at(1.5), ['C3', 'D4']);
  assert.deepEqual(at(4.5), ['C3', 'G4']);                         // G4 trắng: 4..6
  assert.deepEqual(at(5.9), ['C3', 'G4']);
  assert.deepEqual(at(6), ['C3', 'E4']);
  assert.equal(secPerQuarter(80, 1), 0.75);
  assert.equal(secPerQuarter(80, 0.5), 1.5);
  const r = rangeBounds(score, 2, 3);
  assert.deepEqual([r.startQ, r.endQ], [4, 12]);
  assert.equal(selectNotes(score, { from: 2, to: 3, hands: ['right'] }).length, 7);
});

test('tập từng nốt: Tiếp, Lùi, bấm đúng/sai, hợp âm cần đủ nốt', async () => {
  const { score } = await demo();
  const p = new Practice(buildEvents(selectNotes(score, { from: 1, to: 1, hands: ['right'] })));
  assert.equal(p.total, 4);
  assert.equal(p.press(62), 'wrong'); assert.equal(p.mistakes, 1);  // cần C4=60
  assert.equal(p.press(60), 'correct'); assert.equal(p.index, 1);
  p.next(); assert.equal(p.index, 2); p.prev(); assert.equal(p.index, 1);
  p.next(); p.next(); p.next();
  assert.equal(p.done, true); assert.equal(p.press(60), 'done');
  p.reset(); assert.equal(p.index, 0);

  const both = new Practice(buildEvents(selectNotes(score, { from: 1, to: 1 })));
  assert.equal(both.total, 4);
  assert.deepEqual(both.current.notes.map((n) => n.label), ['C3', 'C4']);
  assert.equal(both.press(60), 'partial'); assert.equal(both.index, 0);
  assert.equal(both.press(48), 'correct'); assert.equal(both.index, 1);
});

test('file hỏng: báo lỗi tiếng Việt, không ném lỗi lạ', async () => {
  const bad = {
    'rỗng': new Uint8Array(0),
    'văn bản thường': enc('xin chào, đây không phải nhạc'),
    'XML cụt': enc(demoXml().slice(0, 900)),
    'thẻ đóng sai': enc('<score-partwise><part id="P1"></measure></part></score-partwise>'),
    'không phải MusicXML': enc('<html><body>x</body></html>'),
    'timewise': enc('<score-timewise version="3.1"></score-timewise>'),
    'không có nốt': enc('<score-partwise><part-list/><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes></measure></part></score-partwise>'),
    'nốt sai cao độ': enc(miniScore(['H4'])),
    'nốt thiếu độ dài': enc(miniScore(['C4']).replace('<duration>1</duration>', '')),
    'chỉ nhạc cụ gõ': enc('<score-partwise><part-list/><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes><note><unpitched><display-step>C</display-step><display-octave>4</display-octave></unpitched><duration>1</duration></note></measure></part></score-partwise>'),
  };
  for (const [name, bytes] of Object.entries(bad)) {
    await assert.rejects(loadScoreBytes(bytes, 'x.musicxml'), (e) => e instanceof ScoreError && /[ạăâêôơưđáàảãéèíìóòúùý]/i.test(e.message), name);
  }
  const mxl = makeMxl(demoXml());
  await assert.rejects(loadScoreBytes(mxl.slice(0, mxl.length - 30), 'x.mxl'), ScoreError, '.mxl cụt');
  await assert.rejects(loadScoreBytes(enc('không phải zip'), 'x.mxl'), /\.mxl/, '.mxl rác');
  const garbage = new Uint8Array([0x50, 0x4b, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);
  await assert.rejects(loadScoreBytes(garbage, 'x.mxl'), ScoreError);
  await assert.rejects(loadScoreBytes(makeMxl('<a><b></a>'), 'x.mxl'), /XML/);
});

test('ký hiệu ngoài phạm vi được cảnh báo, không làm app dừng: lặp, grace, đổi tempo, nốt nối', () => {
  const x = `<score-partwise><part-list/><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>
    <direction><sound tempo="60"/></direction>
    <note><grace/><pitch><step>D</step><octave>4</octave></pitch></note>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><tie type="start"/></note>
    <note><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration></note>
    <barline><repeat direction="backward"/></barline></measure>
    <measure number="2"><direction><sound tempo="90"/></direction>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><tie type="stop"/></note></measure></part></score-partwise>`;
  const s = parseMusicXml(x);
  assert.equal(s.notes.length, 2);                                 // D4 trang trí bỏ, C4 nối thành một
  assert.equal(s.notes.find((n) => n.label === 'C4').durQ, 4);
  assert.equal(s.tempo, 60);
  assert.ok(s.warnings.some((w) => /dấu lặp/.test(w)));
  assert.ok(s.warnings.some((w) => /trang trí/.test(w)));
  assert.ok(s.warnings.some((w) => /đổi tempo/.test(w)));
});

test('tên nốt', () => {
  assert.equal(parseNoteName('F#4').midi, 66);
  assert.equal(parseNoteName('Bb3').midi, 58);
  assert.equal(parseNoteName('H4'), null);
});
