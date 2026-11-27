/**
 * audio.js — Sons et musique générés par synthèse (Web Audio API).
 * Aucun fichier audio : tout est calculé en code.
 *
 * Le navigateur n'autorise le son qu'après une interaction : unlock() est
 * appelé au premier clic / touche.
 */

const midiToHz = (m) => 440 * 2 ** ((m - 69) / 12);

// Petite boucle chiptune (16 pas, la mineur) : basse + mélodie
const BASS = [45, null, 45, null, 48, null, 48, null, 43, null, 43, null, 40, null, 43, null];
const LEAD = [69, null, 72, null, 76, null, 72, 69, 67, null, 71, null, 74, null, 71, null];
const STEP_MS = 170;

// Styles de musique : « game » (rythmée, en jeu) et « ambient » (lente et douce, landing page)
const STYLES = {
  game: { step: STEP_MS, bass: BASS, lead: LEAD, bassWave: 'triangle', leadWave: 'square', bassGain: 0.5, leadGain: 0.12, bassHold: 1.8, leadHold: 1.4 },
  ambient: {
    step: 430,
    bass: [45, null, null, null, 41, null, null, null, 43, null, null, null, 40, null, null, null],
    lead: [69, null, 72, null, 76, null, 72, null, 67, null, 71, null, 74, null, 71, null],
    bassWave: 'triangle', leadWave: 'sine', bassGain: 0.45, leadGain: 0.16, bassHold: 7, leadHold: 2.6,
  },
};

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.sound = true;
    this.music = true;
    this.volume = 0.7; // 0..1
    this.musicWanted = false;
    this.timer = null;
    this.step = 0;
    this.style = 'game';
  }

  /** Choisit la musique : 'game' (défaut) ou 'ambient'. */
  setMusicStyle(name) {
    if (!STYLES[name] || name === this.style) return;
    this.style = name;
    this.step = 0;
    if (this.timer) {
      this.#stopLoop();
      this.#startLoop();
    }
  }

  /** À appeler depuis un geste utilisateur (clic, touche). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return Promise.resolve();
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.35;
      this.sfxBus.gain.value = 0.9;
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.#applyVolume();
    }
    if (this.musicWanted) this.#startLoop();
    // Promesse résolue quand le son est réellement autorisé (utile pour jouer un effet dès le premier clic)
    return this.ctx.state === 'running' ? Promise.resolve() : this.ctx.resume().catch(() => {});
  }

  /** Applique les préférences du profil. */
  configure({ sound, music, volume }) {
    this.sound = !!sound;
    this.music = !!music;
    this.volume = Math.max(0, Math.min(1, volume / 100));
    this.#applyVolume();
    if (!this.music) this.#stopLoop();
    else if (this.musicWanted) this.#startLoop();
  }

  #applyVolume() {
    if (this.master) this.master.gain.value = this.volume * 0.5;
  }

  // ---- Effets sonores ------------------------------------------------------

  play(name) {
    if (!this.sound || !this.ctx || this.ctx.state !== 'running') return;
    switch (name) {
      case 'bomb': this.#tone(220, 140, 0.09, 'square', 0.25); break;
      case 'explode':
        this.#noise(0.45, 0.7, 900);
        this.#tone(110, 35, 0.4, 'sawtooth', 0.35);
        break;
      case 'pickup':
        [523, 659, 784].forEach((f, i) => this.#tone(f, f, 0.09, 'square', 0.2, i * 0.07));
        break;
      case 'kill': this.#tone(500, 140, 0.18, 'square', 0.25); break;
      case 'hurt': this.#tone(440, 70, 0.6, 'sawtooth', 0.3); break;
      case 'clear':
        [523, 659, 784, 1047].forEach((f, i) => this.#tone(f, f, 0.16, 'square', 0.22, i * 0.12));
        break;
      case 'gameover':
        [392, 330, 262, 196].forEach((f, i) => this.#tone(f, f, 0.3, 'triangle', 0.3, i * 0.22));
        break;
      case 'click': this.#tone(660, 660, 0.05, 'square', 0.15); break;
      case 'hover': this.#tone(980, 1240, 0.04, 'square', 0.05); break;
    }
  }

  #tone(from, to, dur, type, gain, delay = 0, bus = this.sfxBus) {
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  #noise(dur, gain, cutoff) {
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t0);
    filter.frequency.exponentialRampToValueAtTime(80, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(g).connect(this.sfxBus);
    src.start(t0);
  }

  // ---- Musique -------------------------------------------------------------

  /** Demande la musique de jeu (démarre dès que le son est débloqué). */
  startMusic() {
    this.musicWanted = true;
    if (this.music && this.ctx && this.ctx.state === 'running') this.#startLoop();
  }

  stopMusic() {
    this.musicWanted = false;
    this.#stopLoop();
  }

  #startLoop() {
    if (this.timer || !this.ctx) return;
    this.timer = setInterval(() => this.#musicStep(), STYLES[this.style].step);
  }

  #stopLoop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  #musicStep() {
    if (document.hidden || this.ctx.state !== 'running') return;
    const st = STYLES[this.style];
    const i = this.step++ % st.bass.length;
    const dur = st.step / 1000;
    if (st.bass[i]) this.#tone(midiToHz(st.bass[i]), midiToHz(st.bass[i]), dur * st.bassHold, st.bassWave, st.bassGain, 0, this.musicBus);
    if (st.lead[i]) this.#tone(midiToHz(st.lead[i]), midiToHz(st.lead[i]), dur * st.leadHold, st.leadWave, st.leadGain, 0, this.musicBus);
  }
}

export const audio = new AudioEngine();
