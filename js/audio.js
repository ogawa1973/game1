/**
 * Web Audio API を使ったレトロチップチューンBGM＆効果音エンジン
 */

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.bgmTimer = null;
    this.currentTrack = null;
    this.step = 0;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (!flag) {
      this.stopBGM();
    } else if (this.currentTrack) {
      this.playBGM(this.currentTrack);
    }
  }

  playTone(freq, duration = 0.1, type = 'square', volume = 0.08, delay = 0) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx || !freq) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playSE(name) {
    if (!this.enabled) return;
    switch (name) {
      case 'click':
        this.playTone(880, 0.05, 'square', 0.06);
        break;
      case 'step':
        this.playTone(180, 0.04, 'triangle', 0.07);
        break;
      case 'encounter':
        [523, 392, 659, 440, 784].forEach((f, i) => {
          this.playTone(f, 0.07, 'square', 0.09, i * 0.055);
        });
        break;
      case 'attack':
        this.playTone(440, 0.05, 'sawtooth', 0.1, 0);
        this.playTone(220, 0.08, 'sawtooth', 0.1, 0.05);
        break;
      case 'hit':
        this.playTone(140, 0.12, 'sawtooth', 0.12, 0);
        this.playTone(95, 0.12, 'square', 0.1, 0.05);
        break;
      case 'heal':
        [523, 659, 784, 1046].forEach((f, i) => {
          this.playTone(f, 0.09, 'triangle', 0.1, i * 0.07);
        });
        break;
      case 'levelup':
        [523, 587, 659, 784, 1046].forEach((f, i) => {
          this.playTone(f, 0.13, 'square', 0.1, i * 0.09);
        });
        break;
      case 'victory':
        [523, 659, 784, 1046, 784, 1046].forEach((f, i) => {
          this.playTone(f, i === 5 ? 0.35 : 0.12, 'square', 0.09, i * 0.11);
        });
        break;
      case 'flee':
        [600, 480, 360].forEach((f, i) => {
          this.playTone(f, 0.06, 'triangle', 0.08, i * 0.05);
        });
        break;
    }
  }

  playBGM(trackName) {
    this.currentTrack = trackName;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (!this.enabled) return;

    const tracks = {
      field: {
        tempoMs: 210,
        notes: [392, 440, 494, 587, 523, 494, 440, 392, 330, 392, 440, 523, 494, 440, 392, 0],
        type: 'triangle',
      },
      battle: {
        tempoMs: 140,
        notes: [330, 330, 392, 440, 392, 330, 294, 330, 440, 494, 523, 494, 440, 392, 330, 294],
        type: 'square',
      },
      boss: {
        tempoMs: 125,
        notes: [220, 220, 262, 220, 294, 220, 330, 294, 220, 262, 330, 392, 349, 330, 294, 247],
        type: 'sawtooth',
      },
    };

    const track = tracks[trackName];
    if (!track) return;

    this.step = 0;
    this.bgmTimer = setInterval(() => {
      if (!this.enabled) return;
      const freq = track.notes[this.step % track.notes.length];
      if (freq > 0) {
        this.playTone(freq, track.tempoMs / 1200, track.type, 0.035);
      }
      this.step++;
    }, track.tempoMs);
  }

  stopBGM() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const audio = new RetroAudio();
