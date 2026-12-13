/**
 * てとらびふう - ポップなWeb Audio 効果音 & BGM
 */

class PuzzleSound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.bgmTimer = null;
    this.step = 0;
  }

  init() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  tone(freq, dur = 0.08, type = 'sine', vol = 0.1, delay = 0) {
    if (!this.enabled || !freq) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  chain(count) {
    // ドレミファソラシド♪と音階が上がる気持ちいい音
    const scale = [523, 587, 659, 698, 784, 880, 988, 1046, 1175, 1318];
    const freq = scale[Math.min(scale.length - 1, Math.max(0, count - 1))];
    this.tone(freq, 0.09, 'sine', 0.12);
    this.tone(freq * 1.5, 0.05, 'triangle', 0.05, 0.02);
  }

  pop(count) {
    const base = 440 + Math.min(count, 10) * 45;
    this.tone(base, 0.07, 'triangle', 0.12, 0);
    this.tone(base * 1.35, 0.1, 'sine', 0.12, 0.05);
  }

  bomb() {
    this.tone(180, 0.18, 'sawtooth', 0.14, 0);
    this.tone(110, 0.22, 'triangle', 0.14, 0.05);
    this.tone(784, 0.12, 'sine', 0.08, 0.08);
  }

  skill() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => {
      this.tone(f, 0.12, 'triangle', 0.12, i * 0.055);
    });
  }

  fever() {
    [587, 740, 880, 1175, 1480].forEach((f, i) => {
      this.tone(f, 0.14, 'square', 0.06, i * 0.06);
    });
  }

  shuffle() {
    [350, 480, 620].forEach((f, i) => this.tone(f, 0.06, 'sine', 0.08, i * 0.04));
  }

  timeUp() {
    [784, 659, 523, 392].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.11, i * 0.11));
  }

  startBGM(isFever = false) {
    this.stopBGM();
    if (!this.enabled) return;
    const notes = isFever
      ? [659, 784, 880, 1046, 880, 784, 659, 784, 880, 988, 1046, 1175, 1046, 880, 784, 0]
      : [523, 0, 659, 587, 523, 0, 392, 440, 523, 0, 659, 784, 659, 0, 587, 0];
    const tempo = isFever ? 135 : 195;
    this.step = 0;
    this.bgmTimer = setInterval(() => {
      if (!this.enabled) return;
      const f = notes[this.step % notes.length];
      if (f > 0) this.tone(f, tempo / 1100, 'triangle', 0.032);
      this.step++;
    }, tempo);
  }

  stopBGM() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const sound = new PuzzleSound();
