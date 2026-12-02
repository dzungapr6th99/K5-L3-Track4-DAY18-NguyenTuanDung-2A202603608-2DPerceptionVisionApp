// Phát mẫu: hẹn giờ nốt theo đồng hồ Web Audio, cập nhật phím sáng theo cùng đồng hồ đó.
import { activeAt, secPerQuarter, startingBetween } from './timeline.js';

const LOOKAHEAD = 0.4; // giây hẹn trước
const LEAD_IN = 0.12;

export class Player {
  constructor(piano, { onFrame, onEnd }) {
    this.piano = piano; this.onFrame = onFrame; this.onEnd = onEnd;
    this.playing = false; this.timer = null; this.raf = null;
  }

  // notes: nốt đã lọc; range: {startQ,endQ}; speed: 1, 0.75, 0.5...
  play(notes, { startQ, endQ }, tempo, speed) {
    this.stop(false);
    const ctx = this.piano.ensure();
    const spq = secPerQuarter(tempo, speed);
    this.notes = notes; this.startQ = startQ; this.endQ = endQ; this.spq = spq;
    this.t0 = ctx.currentTime + LEAD_IN;
    this.scheduledUpTo = startQ;
    this.playing = true;
    const pump = () => {
      const horizonQ = startQ + (ctx.currentTime + LOOKAHEAD - this.t0) / spq;
      if (horizonQ > this.scheduledUpTo) {
        for (const n of startingBetween(notes, this.scheduledUpTo, horizonQ)) {
          const when = this.t0 + (n.startQ - startQ) * spq;
          this.piano.note(n.midi, Math.max(when, ctx.currentTime), n.durQ * spq * 0.97);
        }
        this.scheduledUpTo = horizonQ;
      }
    };
    pump();
    this.timer = setInterval(pump, 50);
    const frame = () => {
      if (!this.playing) return;
      const q = startQ + (ctx.currentTime - this.t0) / spq;
      if (q >= endQ + 0.25) { this.stop(true); return; }
      this.onFrame?.(Math.max(q, startQ), activeAt(notes, q));
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(finished = false) {
    const was = this.playing;
    this.playing = false;
    clearInterval(this.timer); cancelAnimationFrame(this.raf);
    if (was) {
      if (!finished) this.piano.stopAll();
      this.onFrame?.(null, []);
      this.onEnd?.(finished);
    }
  }
}
