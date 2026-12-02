// Bàn phím piano ảo (DOM) và dải nốt rơi (canvas).
import { isBlack } from './theory.js';

const WHITE_IN_OCT = [0, 2, 4, 5, 7, 9, 11];

export class Keyboard {
  constructor(host, canvas, { onKey }) {
    this.host = host; this.canvas = canvas; this.onKey = onKey;
    this.keys = new Map();
    this.lit = new Map();      // midi -> hand (phát mẫu)
    this.target = new Set();   // phím gợi ý khi tập
    this.chordTarget = new Set();
    this.build(48, 84);
  }

  // Dựng phím phủ [lo, hi], làm tròn ra trọn quãng tám và tối thiểu 2 quãng tám.
  setRange(minMidi, maxMidi) {
    let lo = Math.floor(minMidi / 12) * 12;
    let hi = Math.floor(maxMidi / 12) * 12 + 12;
    while (hi - lo < 24) { hi += 12; if (hi - lo < 24) lo -= 12; }
    this.build(Math.max(24, lo), Math.min(108, hi));
  }

  build(lo, hi) {
    this.lo = lo; this.hi = hi;
    this.host.replaceChildren();
    this.keys.clear();
    const whites = [];
    for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
    this.whiteCount = whites.length;
    const w = 100 / whites.length;
    this.geom = new Map();
    whites.forEach((m, i) => this.geom.set(m, { x: i * w, w }));
    for (let m = lo; m <= hi; m++) {
      if (!isBlack(m)) continue;
      const left = this.geom.get(m - 1);
      if (left) this.geom.set(m, { x: left.x + left.w - w * 0.3, w: w * 0.6 });
    }
    const make = (m, black) => {
      const g = this.geom.get(m); if (!g) return;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `key ${black ? 'black' : 'white'}`;
      el.style.left = `${g.x}%`; el.style.width = `${g.w}%`;
      el.dataset.midi = m;
      const nm = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][m % 12] + (Math.floor(m / 12) - 1);
      el.setAttribute('aria-label', `Phím ${nm}`);
      if (!black && m % 12 === 0) el.innerHTML = `<span>${nm}</span>`;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.onKey?.(m); });
      this.host.append(el); this.keys.set(m, el);
    };
    for (const m of whites) make(m, false);
    for (let m = lo; m <= hi; m++) if (isBlack(m)) make(m, true);
    this.refresh();
  }

  refresh() {
    for (const [m, el] of this.keys) {
      const hand = this.lit.get(m);
      el.classList.toggle('lit-right', hand === 'right');
      el.classList.toggle('lit-left', hand === 'left');
      el.classList.toggle('target', this.target.has(m));
      el.classList.toggle('chord-target', this.chordTarget.has(m));
    }
  }

  setLit(activeNotes) {
    this.lit = new Map(activeNotes.map((n) => [n.midi, n.hand]));
    this.refresh();
  }
  setTarget(midis, chordMidis = []) {
    this.target = new Set(midis);
    this.chordTarget = new Set(chordMidis);
    this.refresh();
  }

  flash(midi, cls) {
    const el = this.keys.get(midi); if (!el) return;
    el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 220);
  }

  // Vẽ dải nốt rơi: qpos là vị trí hiện tại (phách đen); look là số phách nhìn trước.
  drawFalling(notes, qpos, look = 6) {
    const cv = this.canvas, dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (qpos == null) return;
    const css = getComputedStyle(cv);
    const col = { right: css.getPropertyValue('--right').trim() || '#2f7dd1', left: css.getPropertyValue('--left').trim() || '#d1862f' };
    for (const n of notes) {
      const end = n.startQ + n.durQ;
      if (end < qpos || n.startQ > qpos + look) continue;
      const k = this.geom.get(n.midi); if (!k) continue;
      const y1 = H - ((n.startQ - qpos) / look) * H, y0 = H - ((end - qpos) / look) * H;
      g.fillStyle = col[n.hand];
      g.globalAlpha = n.startQ <= qpos ? 1 : 0.8;
      const x = (k.x / 100) * W + 1, w = (k.w / 100) * W - 2;
      g.beginPath(); g.roundRect(x, Math.max(-4, y0), w, Math.max(4, Math.min(H + 4, y1) - Math.max(-4, y0) - 1), 3); g.fill();
    }
    g.globalAlpha = 1;
  }
}
