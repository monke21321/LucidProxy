// All sound is synthesized at runtime with WebAudio — no audio files.

export class GameAudio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noiseBuf!: AudioBuffer;
  private wind!: { gain: GainNode; filter: BiquadFilterNode };
  private carve!: { gain: GainNode; filter: BiquadFilterNode };
  private grind!: { gain: GainNode; osc: OscillatorNode };
  private musicTimer: number | null = null;
  private nextNote = 0;
  private step = 0;
  private vols = { master: 0.8, sfx: 0.9, music: 0.35 };
  musicEnabled = true;

  /** Must be called from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.build();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolumes(master: number, sfx: number, music: number) {
    this.vols = { master, sfx, music };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(master, t, 0.05);
    this.sfx.gain.setTargetAtTime(sfx, t, 0.05);
    this.music.gain.setTargetAtTime(music * 0.5, t, 0.05);
  }

  private build() {
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    this.setVolumes(this.vols.master, this.vols.sfx, this.vols.music);
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b = 0.97 * b + 0.03 * w; // slightly pink
      d[i] = w * 0.6 + b * 2.4;
    }
    const loop = (freq: number, q: number, type: BiquadFilterType) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.sfx);
      src.start();
      return { gain, filter };
    };
    this.wind = loop(700, 0.6, 'bandpass');
    this.carve = loop(2400, 0.9, 'bandpass');
    const g = loop(3600, 9, 'bandpass');
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 660;
    const og = ctx.createGain();
    og.gain.value = 0.04;
    osc.connect(og).connect(g.gain);
    osc.start();
    this.grind = { gain: g.gain, osc };
    this.startMusic();
  }

  /** Continuous sounds driven by the rider's state. */
  updateContinuous(speed: number, grounded: boolean, edge: number, skid: number, grinding: boolean, menu: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, speed / 26);
    this.wind.gain.gain.setTargetAtTime(menu ? 0.05 : 0.04 + s * s * 0.45, t, 0.15);
    this.wind.filter.frequency.setTargetAtTime(400 + s * 1500, t, 0.2);
    const carveAmt = grounded && !menu ? Math.min(1, s * 1.4) * (0.15 + edge * 0.5 + skid * 0.9) : 0;
    this.carve.gain.gain.setTargetAtTime(carveAmt * 0.32, t, 0.05);
    this.carve.filter.frequency.setTargetAtTime(1800 + skid * 1600 - edge * 400, t, 0.05);
    this.grind.gain.gain.setTargetAtTime(grinding && !menu ? 0.22 + s * 0.2 : 0, t, 0.03);
  }

  private env(g: GainNode, t: number, a: number, peak: number, d: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  private tone(freq: number, type: OscillatorType, start: number, dur: number, vol: number, dest: AudioNode = this.sfx, glideTo?: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, start + dur);
    const g = ctx.createGain();
    this.env(g, start, 0.008, vol, dur);
    o.connect(g).connect(dest);
    o.start(start);
    o.stop(start + dur + 0.05);
  }

  private burst(start: number, dur: number, vol: number, freq: number, type: BiquadFilterType = 'lowpass') {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    this.env(g, start, 0.005, vol, dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(start, Math.random());
    src.stop(start + dur + 0.05);
  }

  pop(perfect: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(150, 'sine', t, 0.12, 0.5, this.sfx, 70);
    this.burst(t, 0.08, 0.25, 1800, 'bandpass');
    if (perfect) this.tone(1320, 'triangle', t + 0.02, 0.18, 0.12);
  }

  land(impact: number, quality: string) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const v = Math.min(1, impact / 10);
    this.tone(90, 'sine', t, 0.18, 0.25 + v * 0.5, this.sfx, 45);
    this.burst(t, 0.25 + v * 0.2, 0.2 + v * 0.4, 900 + v * 1200);
    if (quality === 'perfect') this.chime([0, 7, 12], 0.06);
  }

  chime(semis: number[], gap = 0.07, base = 784, vol = 0.12) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    semis.forEach((s, i) => this.tone(base * Math.pow(2, s / 12), 'triangle', t + i * gap, 0.35, vol));
  }

  trick(score: number) {
    const steps = score > 3000 ? [0, 4, 7, 12, 16] : score > 1000 ? [0, 4, 7, 12] : [0, 7];
    this.chime(steps, 0.055, 659, 0.1);
  }

  bank(amount: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = amount > 10000 ? 523 : 440;
    for (const s of [0, 4, 7, 11]) this.tone(base * Math.pow(2, s / 12), 'sine', t, 0.7, 0.07);
    this.tone(base * 2, 'triangle', t + 0.12, 0.5, 0.08);
  }

  crash() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.6, 0.7, 700);
    this.tone(110, 'sawtooth', t, 0.3, 0.15, this.sfx, 40);
    this.burst(t + 0.15, 0.4, 0.35, 400);
  }

  click() {
    if (!this.ctx) return;
    this.tone(1046, 'sine', this.ctx.currentTime, 0.06, 0.08);
  }

  beep(high = false) {
    if (!this.ctx) return;
    this.tone(high ? 1318 : 659, 'square', this.ctx.currentTime, 0.15, 0.08);
  }

  // ------------------------------------------------------------------ music
  private startMusic() {
    if (this.musicTimer !== null) return;
    this.nextNote = this.ctx!.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.schedule(), 100);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.musicEnabled || this.vols.music <= 0.001) {
      if (ctx) this.nextNote = ctx.currentTime + 0.1;
      return;
    }
    const bpm = 94;
    const stepDur = 60 / bpm / 4;
    // Am - F - C - G (each 2 bars)
    const chords = [
      [57, 60, 64],
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62],
    ];
    const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    while (this.nextNote < ctx.currentTime + 0.4) {
      const t = this.nextNote;
      const st = this.step % 16;
      const bar = Math.floor(this.step / 16);
      const chord = chords[Math.floor(bar / 2) % 4];
      if (st === 0) {
        for (const n of chord) {
          for (const det of [-6, 6]) {
            const o = ctx.createOscillator();
            o.type = 'sawtooth';
            o.frequency.value = hz(n);
            o.detune.value = det;
            const f = ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = 900;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.025, t + 0.4);
            g.gain.exponentialRampToValueAtTime(0.0001, t + stepDur * 16);
            o.connect(f).connect(g).connect(this.music);
            o.start(t);
            o.stop(t + stepDur * 16 + 0.1);
          }
        }
        this.tone(hz(chord[0] - 12), 'triangle', t, stepDur * 6, 0.14, this.music);
      }
      if (st === 8) this.tone(hz(chord[0] - 12), 'triangle', t, stepDur * 6, 0.1, this.music);
      // kick on 1 and 3-and
      if (st === 0 || st === 10) this.tone(110, 'sine', t, 0.22, 0.32, this.music, 42);
      // snare-ish on 2 and 4
      if (st === 4 || st === 12) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 2200;
        const g = ctx.createGain();
        this.env(g, t, 0.003, 0.12, 0.16);
        src.connect(f).connect(g).connect(this.music);
        src.start(t, Math.random());
        src.stop(t + 0.25);
      }
      // hats
      if (st % 2 === 0) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 7500;
        const g = ctx.createGain();
        this.env(g, t, 0.002, st % 4 === 2 ? 0.05 : 0.025, 0.05);
        src.connect(f).connect(g).connect(this.music);
        src.start(t, Math.random());
        src.stop(t + 0.1);
      }
      // sparse arpeggio
      if (bar % 2 === 1 && st % 3 === 0) {
        const n = chord[(st / 3) % 3] + 12;
        this.tone(hz(n), 'sine', t, 0.25, 0.04, this.music);
      }
      this.nextNote += stepDur;
      this.step++;
    }
  }
}
