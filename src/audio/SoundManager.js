/**
 * 高效能音訊引擎：Web Audio API 互動音效 ＋ 實錄 MP3 循環背景音樂 (SoundManager)
 * - 背景音樂改用原生 HTML5 Audio 串流播放 `./assets/audio/bgm.mp3`（已完全移除舊合成背景音樂）
 * - 採延遲載入（preload="none"），開啟音樂時才載入音檔，絕不拖慢首屏速度且近乎零 CPU 佔用
 * - 支援平滑淡入淡出、一鍵靜音連動，以及切到背景分頁／鎖屏自動暫停
 */

const BGM_SRC = './assets/audio/bgm.mp3';
const BGM_TARGET_VOLUME = 0.36;

export class SoundManager {
  constructor(initialPrefs = {}) {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.sharedNoiseBuffer = null;

    // 延遲建立的新版 MP3 背景音樂播放器
    this.bgmAudio = null;
    this._fadeTimer = null;
    this._wasPlayingBeforeHide = false;

    this.muted = Boolean(initialPrefs.muted);
    this.lofiEnabled = Boolean(initialPrefs.lofi);
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx({ latencyHint: 'playback' });

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.5;
      this.sfxGain.connect(this.masterGain);

      // 預先建立 0.45 秒共用濾波噪音快取（供倒咖啡與洗手音效共用，零執行期記憶體分配）
      const len = Math.floor(this.ctx.sampleRate * 0.45);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.12 * w) / 1.12;
        ch[i] = last * 1.4;
      }
      this.sharedNoiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended' && !document.hidden) {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  _ensureBgmAudio() {
    if (this.bgmAudio) return this.bgmAudio;
    const audio = new Audio();
    audio.src = BGM_SRC;
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = 0;
    audio.muted = this.muted;
    this.bgmAudio = audio;
    return audio;
  }

  _clearFade() {
    if (this._fadeTimer) {
      clearInterval(this._fadeTimer);
      this._fadeTimer = null;
    }
  }

  _fadeBgmTo(targetVol, durationMs = 360, pauseOnZero = false) {
    if (!this.bgmAudio) return;
    this._clearFade();
    const audio = this.bgmAudio;
    const startVol = audio.volume;
    const steps = 12;
    const stepMs = Math.max(16, Math.round(durationMs / steps));
    let curStep = 0;

    this._fadeTimer = setInterval(() => {
      curStep += 1;
      const ratio = Math.min(1, curStep / steps);
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * ratio));
      if (ratio >= 1) {
        this._clearFade();
        if (pauseOnZero && targetVol <= 0.001) {
          audio.pause();
        }
      }
    }, stepMs);
  }

  _startBgm() {
    const audio = this._ensureBgmAudio();
    audio.muted = this.muted;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          this._fadeBgmTo(BGM_TARGET_VOLUME, 420, false);
        })
        .catch(() => {
          // 瀏覽器自動播放政策限制時靜默等待下次點擊手勢解鎖
        });
    } else {
      this._fadeBgmTo(BGM_TARGET_VOLUME, 420, false);
    }
  }

  _stopBgm() {
    if (!this.bgmAudio) return;
    this._fadeBgmTo(0, 240, true);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
    if (this.bgmAudio) {
      this.bgmAudio.muted = this.muted;
    }
  }

  setLofi(enabled) {
    this.lofiEnabled = Boolean(enabled);
    if (this.lofiEnabled) {
      this._startBgm();
    } else {
      this._stopBgm();
    }
  }

  handleVisibility(hidden) {
    if (this.ctx) {
      if (hidden) this.ctx.suspend().catch(() => {});
      else this.ctx.resume().catch(() => {});
    }
    if (this.bgmAudio) {
      if (hidden) {
        this._wasPlayingBeforeHide = !this.bgmAudio.paused;
        this._clearFade();
        this.bgmAudio.pause();
      } else if (this.lofiEnabled && this._wasPlayingBeforeHide) {
        this._wasPlayingBeforeHide = false;
        this._startBgm();
      }
    }
  }

  _tone(freq, startTime, duration, type = 'sine', peak = 0.18) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch { /* ignore */ }
    };
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  _noiseBurst(duration, freqStart, freqEnd, peak = 0.3) {
    if (!this.sharedNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.sharedNoiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.05, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch { /* ignore */ }
    };
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playCheckIn() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    this._tone(1046.5, now, 0.2, 'sine', 0.2);
    this._tone(1318.5, now + 0.09, 0.28, 'triangle', 0.18);
  }

  playMessage() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    this._tone(783.99, now, 0.11, 'sine', 0.14);
    this._tone(1046.5, now + 0.05, 0.13, 'sine', 0.12);
  }

  playCoffee() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    this._noiseBurst(0.5, 650, 1450, 0.3);
    this._tone(1680, now + 0.45, 0.1, 'sine', 0.1);
  }

  playSit() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    this._tone(210, now, 0.1, 'sine', 0.18);
  }

  playKeyboard() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    [0, 0.08, 0.16, 0.24].forEach((offset) => {
      this._tone(840 + Math.random() * 220, now + offset, 0.028, 'triangle', 0.075);
    });
  }

  playEmote() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    this._tone(659.25, now, 0.12, 'sine', 0.13);
    this._tone(987.77, now + 0.05, 0.16, 'sine', 0.13);
  }

  playNudge() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    this._tone(587.33, now, 0.09, 'triangle', 0.15);
    this._tone(783.99, now + 0.08, 0.13, 'triangle', 0.15);
  }

  playSnack() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    this._tone(783.99, now, 0.08, 'triangle', 0.12);
    this._tone(1046.5, now + 0.055, 0.11, 'sine', 0.12);
  }

  playPrint() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    this._tone(260, now, 0.18, 'triangle', 0.05);
    this._tone(390, now + 0.2, 0.18, 'triangle', 0.05);
    this._tone(987.77, now + 0.42, 0.12, 'sine', 0.09);
  }

  playTrash() {
    if (this.muted || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    this._tone(240, now, 0.07, 'sine', 0.14);
    this._tone(165, now + 0.06, 0.1, 'triangle', 0.12);
  }

  playWash() {
    if (this.muted || !this.ensureContext()) return;
    this._noiseBurst(0.55, 1020, 1340, 0.2);
  }
}
