/**
 * テトリス用 Web Audio 効果音 & チップチューンBGM
 */

class TetrisSound {
  constructor() {
    this.ctx = null;
    this.bgmEnabled = true;
    this.seEnabled = true;
    this.bgmTimer = null;
    this.noteIndex = 0;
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

  tone(freq, dur = 0.06, type = 'square', vol = 0.08, delay = 0) {
    if (!this.seEnabled || !freq) return;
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

  move() { this.tone(320, 0.03, 'triangle', 0.06); }
  rotate() { this.tone(520, 0.045, 'sine', 0.08); }
  drop() { this.tone(160, 0.07, 'sawtooth', 0.1); }
  hold() { this.tone(420, 0.04, 'triangle', 0.07); this.tone(560, 0.05, 'triangle', 0.07, 0.04); }

  clear(lines) {
    const notes = lines >= 4 ? [523, 659, 784, 1046, 1318] : [440, 587, 740];
    notes.forEach((f, i) => this.tone(f, 0.09, 'square', 0.08, i * 0.055));
  }

  gameOver() {
    [392, 349, 311, 261].forEach((f, i) => this.tone(f, 0.16, 'sawtooth', 0.09, i * 0.14));
  }

  startBGM() {
    this.stopBGM();
    if (!this.bgmEnabled) return;
    // コロブチカ風の軽快な8bitメロディ
    const melody = [
      659, 0, 494, 523, 587, 0, 523, 494,
      440, 0, 440, 523, 659, 0, 587, 523,
      494, 0, 494, 523, 587, 0, 659, 0,
      523, 0, 440, 0, 440, 0, 0, 0,
    ];
    this.noteIndex = 0;
    this.bgmTimer = setInterval(() => {
      if (!this.bgmEnabled) return;
      const freq = melody[this.noteIndex % melody.length];
      if (freq > 0) {
        this.tone(freq, 0.13, 'triangle', 0.032);
      }
      this.noteIndex++;
    }, 175);
  }

  stopBGM() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const sound = new TetrisSound();
