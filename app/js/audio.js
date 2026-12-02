// Tiếng piano tổng hợp bằng Web Audio (cộng hưởng các hoạ âm hơi lệch tần, tắt dần theo cao độ). Không cần tệp mẫu âm thanh.
export class Piano {
  constructor() { this.ctx = null; this.out = null; }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('Trình duyệt không hỗ trợ Web Audio nên không phát được tiếng.');
      this.ctx = new AC();
      this.#newBus();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  #newBus() {
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    const gain = c.createGain(); gain.gain.value = 0.9;
    gain.connect(comp); comp.connect(c.destination);
    this.out = gain; this.comp = comp;
  }

  get now() { return this.ensure().currentTime; }

  // Phát một nốt: midi, thời điểm bắt đầu `when` (giây trên đồng hồ ctx), độ dài `dur` giây.
  note(midi, when, dur, velocity = 0.8) {
    const c = this.ensure();
    const f = 440 * 2 ** ((midi - 69) / 12);
    const hold = Math.max(0.12, dur);
    const amps = [1, 0.55, 0.32, 0.2, 0.12, 0.07, 0.04];
    const norm = amps.reduce((a, b) => a + b, 0);
    const env = c.createGain();       // tắt dần tự nhiên của dây đàn
    const rel = c.createGain();       // nhả phím khi hết trường độ
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(14000, 1200 + f * 9);
    const peak = (0.55 * velocity) / norm * 1.6;
    const tau = 0.9 + 2.2 * (261 / f) ** 0.6;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(peak, when + 0.006);
    env.gain.setTargetAtTime(peak * 0.0001, when + 0.02, tau / 3);
    rel.gain.setValueAtTime(1, when + hold);
    rel.gain.setTargetAtTime(0, when + hold, 0.07);
    amps.forEach((a, i) => {
      const k = i + 1;
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * k * Math.sqrt(1 + 0.0003 * k * k);
      const g = c.createGain(); g.gain.value = a;
      o.connect(g); g.connect(env);
      o.start(when); o.stop(when + hold + 0.6);
    });
    env.connect(lp); lp.connect(rel); rel.connect(this.out);
  }

  // Dừng ngay mọi âm đang vang và các nốt đã hẹn giờ.
  stopAll() {
    if (!this.ctx) return;
    const old = this.out;
    old.gain.cancelScheduledValues(0);
    old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
    setTimeout(() => { try { old.disconnect(); this.comp.disconnect(); } catch { /* đã ngắt */ } }, 150);
    this.#newBus();
  }
}
