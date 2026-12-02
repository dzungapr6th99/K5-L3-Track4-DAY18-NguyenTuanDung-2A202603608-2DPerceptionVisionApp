// Logic thuần (không đụng Web Audio/DOM) để phát và tập, nhờ vậy test được bằng Node.
import { groupByStart } from './teaching.js';

const EPS = 1e-4;

// Lọc nốt trong khoảng ô nhịp [from, to] (chỉ số bắt đầu từ 1) và theo tay.
export function selectNotes(score, { from = 1, to = score.measures.length, hands = ['right', 'left'] } = {}) {
  const lo = Math.max(1, Math.min(from, to)), hi = Math.min(score.measures.length, Math.max(from, to));
  return score.notes.filter((n) => n.measure >= lo && n.measure <= hi && hands.includes(n.hand));
}

export function rangeBounds(score, from, to) {
  const lo = Math.max(1, Math.min(from, to)), hi = Math.min(score.measures.length, Math.max(from, to));
  const a = score.measures[lo - 1], b = score.measures[hi - 1];
  return { startQ: a.startQ, endQ: b.startQ + b.lengthQ, from: lo, to: hi };
}

export const secPerQuarter = (tempo, speed) => 60 / (tempo * speed);

// Các nốt có thời điểm bắt đầu trong [fromQ, toQ).
export function startingBetween(notes, fromQ, toQ) {
  return notes.filter((n) => n.startQ >= fromQ - EPS && n.startQ < toQ - EPS);
}

// Phím nào đang sáng tại vị trí qpos (đơn vị phách đen).
export function activeAt(notes, qpos) {
  return notes.filter((n) => n.startQ <= qpos + EPS && qpos < n.startQ + n.durQ - EPS);
}

// Chuỗi bước tập: mỗi bước là các nốt cùng lúc của (các) tay đã chọn.
export function buildEvents(notes) {
  return groupByStart([...notes].sort((a, b) => a.startQ - b.startQ || a.midi - b.midi));
}

export class Practice {
  constructor(events) { this.events = events; this.reset(); }
  reset() { this.index = 0; this.held = new Set(); this.hinted = false; this.mistakes = 0; }
  get done() { return this.index >= this.events.length; }
  get current() { return this.events[this.index] ?? null; }
  get total() { return this.events.length; }
  next() { if (!this.done) { this.index++; this.held = new Set(); this.hinted = false; this.mistakes = 0; } return this.current; }
  prev() { if (this.index > 0) { this.index--; this.held = new Set(); this.hinted = false; this.mistakes = 0; } return this.current; }
  // Người học bấm phím midi. Trả về 'correct' (đủ nốt, đã sang bước kế), 'partial', 'wrong', hoặc 'done'.
  press(midi) {
    const ev = this.current;
    if (!ev) return 'done';
    const need = new Set(ev.notes.map((n) => n.midi));
    if (!need.has(midi)) { this.mistakes++; return 'wrong'; }
    this.held.add(midi);
    if ([...need].every((m) => this.held.has(m))) { this.next(); return 'correct'; }
    return 'partial';
  }
}
