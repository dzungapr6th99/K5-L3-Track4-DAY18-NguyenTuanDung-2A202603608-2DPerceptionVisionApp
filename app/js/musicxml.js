// MusicXML (partwise) -> mô hình nội bộ: nốt (thời gian theo phách đen), ô nhịp, hợp âm, số ngón.
import { parseXml, kids, kid, txt, path, XmlError } from './xml.js';
import { extractMxl } from './zip.js';
import { midiOf, noteLabel, noteLabelVi, degreeOf, STEP_SEMI, describeChord, suffixFromKind } from './theory.js';

export class ScoreError extends Error {}

const r5 = (x) => Math.round(x * 1e5) / 1e5;
const accSign = (a) => (a > 0 ? '#' : a < 0 ? 'b' : '');

export function decodeBytes(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  return new TextDecoder('utf-8').decode(bytes);
}

// Nhận byte của .musicxml/.xml/.mxl (nhận dạng zip theo nội dung, không tin đuôi tệp).
export async function loadScoreBytes(bytes, fileName = '') {
  if (!bytes || bytes.length === 0) throw new ScoreError('Tệp rỗng, không có nội dung để mở.');
  let text;
  try {
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) text = await extractMxl(bytes);
    else if (/\.mxl$/i.test(fileName)) throw new ScoreError('Tệp .mxl bị hỏng hoặc không phải zip hợp lệ.');
    else text = decodeBytes(bytes);
  } catch (e) {
    if (e instanceof ScoreError) throw e;
    if (e instanceof XmlError) throw new ScoreError(`Không đọc được phần XML trong .mxl. ${e.message}`);
    throw new ScoreError(e.message || 'Không mở được tệp nhạc.');
  }
  return parseMusicXml(text);
}

export function parseMusicXml(text) {
  let root;
  try { root = parseXml(text); } catch (e) {
    if (e instanceof XmlError) throw new ScoreError(`${e.message} Hãy mở tệp .musicxml hoặc .mxl xuất từ phần mềm soạn nhạc.`);
    throw e;
  }
  if (root.name === 'score-timewise') throw new ScoreError('Bản nhạc dạng score-timewise chưa được hỗ trợ. Hãy xuất lại ở dạng partwise (MuseScore mặc định xuất partwise).');
  if (root.name !== 'score-partwise') throw new ScoreError(`Đây không phải MusicXML (gốc là <${root.name}>, cần <score-partwise>).`);
  const parts = kids(root, 'part');
  if (!parts.length) throw new ScoreError('Bản nhạc không có phần <part> nào.');

  const warnings = new Set();
  const notes = [];
  const harmonies = [];
  const measures = []; // theo part đầu tiên
  let tempo = null;
  let skippedUnpitched = 0, graces = 0, nid = 0;

  const setTempo = (v) => {
    const t = Number(v);
    if (!(t > 0)) return;
    if (tempo === null) tempo = t;
    else if (t !== tempo) warnings.add('Bản nhạc có đổi tempo: app chỉ dùng tempo đầu tiên.');
  };

  parts.forEach((part, pi) => {
    const clefs = {}; // staff -> dấu khoá
    let divisions = 1, measureStart = 0, staves = 1;
    const pendingTies = new Map();
    kids(part, 'measure').forEach((m, mIdx) => {
      const mi = mIdx + 1;
      let cursor = 0, maxCursor = 0, lastStart = 0;
      const at = (div) => r5(measureStart + div / divisions);
      for (const el of m.children) {
        switch (el.name) {
          case 'attributes': {
            const dText = txt(el, 'divisions');
            if (dText != null) {
              if (!(Number(dText) > 0)) throw new ScoreError(`Giá trị <divisions> sai ở ô nhịp ${mi}.`);
              divisions = Number(dText);
            }
            if (txt(el, 'staves')) staves = Number(txt(el, 'staves')) || 1;
            for (const c of kids(el, 'clef')) clefs[c.attrs.number || '1'] = txt(c, 'sign');
            if (kid(el, 'transpose')) warnings.add('Bản nhạc có <transpose>: app phát đúng cao độ ghi trên khuông, không dịch giọng.');
            break;
          }
          case 'sound': setTempo(el.attrs.tempo); break;
          case 'direction': setTempo(kid(el, 'sound')?.attrs.tempo); break;
          case 'barline':
            if (kid(el, 'repeat') || kid(el, 'ending')) warnings.add('Bản nhạc có dấu lặp hoặc ô nhịp 1./2.: app phát tuần tự một lần, không mở rộng đoạn lặp.');
            break;
          case 'backup': cursor -= Number(txt(el, 'duration')) || 0; break;
          case 'forward': cursor += Number(txt(el, 'duration')) || 0; maxCursor = Math.max(maxCursor, cursor); break;
          case 'harmony': {
            if (pi !== 0) break;
            const rootEl = kid(el, 'root');
            if (!rootEl) { warnings.add('Có ký hiệu hợp âm dạng bậc (function) hoặc không có nốt gốc: app bỏ qua.'); break; }
            const step = txt(rootEl, 'root-step');
            const kEl = kid(el, 'kind');
            const suffix = kEl ? suffixFromKind(txt(kEl), kEl.attrs.text) : '';
            const bs = kid(el, 'bass');
            let sym = `${step}${accSign(Number(txt(rootEl, 'root-alter')) || 0)}${suffix ?? ''}`;
            if (bs) sym += `/${txt(bs, 'bass-step')}${accSign(Number(txt(bs, 'bass-alter')) || 0)}`;
            if (suffix == null) {
              warnings.add(`Có hợp âm kiểu "${txt(kEl)}" app chưa nhận dạng: chỉ hiện tên nốt gốc.`);
              sym = `${step}${accSign(Number(txt(rootEl, 'root-alter')) || 0)}`;
            }
            const off = Number(txt(el, 'offset')) || 0;
            harmonies.push({ startQ: at(cursor + off), measure: mi, source: 'score', ...describeChord(sym) });
            break;
          }
          case 'note': {
            const isChord = !!kid(el, 'chord');
            const dur = Number(txt(el, 'duration')) || 0;
            if (kid(el, 'grace')) { graces++; break; }
            const startDiv = isChord ? lastStart : cursor;
            const advance = () => { if (!isChord) { lastStart = cursor; cursor += dur; maxCursor = Math.max(maxCursor, cursor); } };
            if (kid(el, 'rest')) { advance(); break; }
            const p = kid(el, 'pitch');
            if (!p) {
              if (kid(el, 'unpitched')) skippedUnpitched++;
              advance(); break;
            }
            const step = txt(p, 'step');
            const alter = Math.round(Number(txt(p, 'alter')) || 0);
            const octave = Number(txt(p, 'octave'));
            if (!(step in STEP_SEMI) || !Number.isInteger(octave) || octave < 0 || octave > 9) {
              throw new ScoreError(`Nốt có cao độ không hợp lệ ở ô nhịp ${mi} (${step ?? '?'}${txt(p, 'octave') ?? '?'}).`);
            }
            if (!(dur > 0)) throw new ScoreError(`Nốt ${step}${octave} ở ô nhịp ${mi} thiếu trường độ <duration>.`);
            const midi = midiOf(step, alter, octave);
            const staff = txt(el, 'staff') || '1';
            const voice = txt(el, 'voice') || '1';
            const sign = clefs[staff] ?? (staves === 1 || staff === '1' ? 'G' : 'F');
            const hand = sign === 'F' ? 'left' : 'right';
            const startQ = at(startDiv), durQ = r5(dur / divisions);
            const ties = kids(el, 'tie').map((t) => t.attrs.type);
            const tkey = `${pi}:${staff}:${voice}:${midi}`;
            let merged = false;
            if (ties.includes('stop') && pendingTies.has(tkey)) {
              const prev = pendingTies.get(tkey);
              prev.durQ = r5(prev.durQ + durQ);
              merged = true;
              if (!ties.includes('start')) pendingTies.delete(tkey);
            }
            if (!merged) {
              const ft = path(el, 'notations/technical/fingering');
              const fm = ft ? /^\s*([1-5])(?!\d)/.exec(ft.text) : null;
              const n = { id: nid++, part: pi, staff, voice, hand, step, alter, octave, midi, startQ, durQ, measure: mi, fingering: fm ? Number(fm[1]) : null };
              n.label = noteLabel(n); n.labelVi = noteLabelVi(n); n.degree = degreeOf(step, octave);
              notes.push(n);
              if (ties.includes('start')) pendingTies.set(tkey, n);
            }
            advance();
            break;
          }
          default:
        }
      }
      if (pi === 0) measures.push({ index: mi, number: m.attrs.number ?? String(mi), startQ: r5(measureStart), lengthQ: r5(maxCursor / divisions) });
      measureStart += maxCursor / divisions;
    });
  });

  if (skippedUnpitched) warnings.add(`Bỏ qua ${skippedUnpitched} nốt không có cao độ (nhạc cụ gõ).`);
  if (graces) warnings.add(`Bỏ qua ${graces} nốt trang trí (grace note).`);
  if (parts.length > 1) warnings.add(`Bản nhạc có ${parts.length} bè (part): app gộp tất cả, tay phải/trái chia theo khoá nhạc.`);
  if (!notes.length) {
    throw new ScoreError(skippedUnpitched
      ? 'Bản nhạc chỉ có nốt không cao độ (nhạc cụ gõ), ngoài phạm vi app piano.'
      : 'Bản nhạc không có nốt nào để phát hoặc tập.');
  }

  notes.sort((a, b) => a.startQ - b.startQ || a.midi - b.midi);
  harmonies.sort((a, b) => a.startQ - b.startQ);
  const title = txt(kid(root, 'work'), 'work-title') || txt(kid(root, 'movement-title'))
    || kids(root, 'credit').flatMap((c) => kids(c, 'credit-words')).map((w) => w.text.trim()).find(Boolean) || 'Bản nhạc không tên';
  const rights = kids(kid(root, 'identification'), 'rights').map((r) => r.text.trim())[0] ?? null;
  const last = measures[measures.length - 1];
  return {
    title, rights, tempo: tempo ?? 100, tempoFromScore: tempo !== null, measures, notes, harmonies,
    totalQ: last ? r5(last.startQ + last.lengthQ) : 0, warnings: [...warnings],
  };
}
