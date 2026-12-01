// ============================================================
// Procedural Web Audio Soundscape Engine for Cinematic Story Intro
// Zero external audio files required, browser-autoplay safe,
// clean GainNode scheduling & complete disposal on Skip/Complete.
// ============================================================

export class CinematicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private fireGain: GainNode | null = null;
  private rotorGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private musicGain: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private disposed = false;
  private lastBirdTrigger = -10;

  private createNoiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Pink/brownish smoothed noise for natural wind/fire texture
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  public ensureInitialized(): boolean {
    if (this.disposed || typeof window === 'undefined') return false;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return true;
    }

    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return false;

    try {
      const ctx = new AudioCtor();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);
      this.masterGain = master;

      const noiseBuf = this.createNoiseBuffer(ctx, 2.5);

      // 1. Forest Wind Layer
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.2;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.08;
      windSrc.connect(windFilter).connect(windGain).connect(master);
      windSrc.start();
      this.sources.push(windSrc);
      this.windFilter = windFilter;
      this.windGain = windGain;

      // 2. Crackling Wildfire Roar Layer
      const fireSrc = ctx.createBufferSource();
      fireSrc.buffer = noiseBuf;
      fireSrc.loop = true;
      const fireFilter = ctx.createBiquadFilter();
      fireFilter.type = 'lowpass';
      fireFilter.frequency.value = 780;
      const fireGain = ctx.createGain();
      fireGain.gain.value = 0.0;
      fireSrc.connect(fireFilter).connect(fireGain).connect(master);
      fireSrc.start();
      this.sources.push(fireSrc);
      this.fireGain = fireGain;

      // 3. Helicopter Rotor Pulse Layer (AM low-freq thump)
      const rotorSrc = ctx.createOscillator();
      rotorSrc.type = 'sawtooth';
      rotorSrc.frequency.value = 26;
      const rotorFilter = ctx.createBiquadFilter();
      rotorFilter.type = 'lowpass';
      rotorFilter.frequency.value = 135;
      const rotorGain = ctx.createGain();
      rotorGain.gain.value = 0.0;
      rotorSrc.connect(rotorFilter).connect(rotorGain).connect(master);
      rotorSrc.start();
      this.sources.push(rotorSrc);
      this.rotorGain = rotorGain;

      // 4. Water Deluge / High-Pressure Hose Layer
      const waterSrc = ctx.createBufferSource();
      waterSrc.buffer = noiseBuf;
      waterSrc.loop = true;
      const waterFilter = ctx.createBiquadFilter();
      waterFilter.type = 'highpass';
      waterFilter.frequency.value = 950;
      const waterGain = ctx.createGain();
      waterGain.gain.value = 0.0;
      waterSrc.connect(waterFilter).connect(waterGain).connect(master);
      waterSrc.start();
      this.sources.push(waterSrc);
      this.waterGain = waterGain;

      // 5. Distant Emergency Two-Tone Beacon Hum (subtle documentary feel)
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 540;
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0.0;
      sirenOsc.connect(sirenGain).connect(master);
      sirenOsc.start();
      this.sources.push(sirenOsc);
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenGain;

      // 6. Calm Ambient Acoustic Pad (Scene 8 ending)
      const padOsc = ctx.createOscillator();
      padOsc.type = 'sine';
      padOsc.frequency.value = 196; // G3 gentle warm sustain
      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.0;
      padOsc.connect(musicGain).connect(master);
      padOsc.start();
      this.sources.push(padOsc);
      this.musicGain = musicGain;

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  private triggerBirdChirp(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1850 + Math.random() * 650;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.38, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.035, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public update(tSec: number, muted: boolean): void {
    if (this.disposed) return;
    if (!muted && !this.ctx) {
      this.ensureInitialized();
    }
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.08);
    if (muted) return;

    // Gentle birdsong strictly in serene Scene 01 & 02
    if (tSec < 12 && tSec - this.lastBirdTrigger > 2.6) {
      this.lastBirdTrigger = tSec;
      this.triggerBirdChirp();
    }

    const windVol = tSec < 17 ? 0.09 : tSec < 35 ? 0.24 : 0.12;
    this.windGain?.gain.setTargetAtTime(windVol, now, 0.15);
    this.windFilter?.frequency.setTargetAtTime(tSec > 17 ? 560 : 320, now, 0.2);

    const fireVol =
      tSec < 17.5 ? 0.03 : tSec < 24 ? 0.11 : tSec < 34 ? 0.34 : 0.08;
    this.fireGain?.gain.setTargetAtTime(fireVol, now, 0.15);

    const heliActive = tSec >= 28.5 && tSec <= 42.5;
    const heliDistVol = heliActive
      ? 0.24 * Math.sin(Math.min(1, (tSec - 28.5) / 14) * Math.PI)
      : 0;
    this.rotorGain?.gain.setTargetAtTime(heliDistVol, now, 0.12);

    const waterVol =
      (tSec >= 31.3 && tSec <= 34.4 ? 0.28 : 0) +
      (tSec >= 36.6 && tSec <= 40.6 ? 0.18 : 0);
    this.waterGain?.gain.setTargetAtTime(waterVol, now, 0.1);

    const sirenActive = tSec >= 34.8 && tSec <= 39.2;
    this.sirenGain?.gain.setTargetAtTime(sirenActive ? 0.035 : 0.0, now, 0.12);
    if (sirenActive && this.sirenOsc) {
      this.sirenOsc.frequency.setTargetAtTime(
        Math.floor(tSec * 2) % 2 === 0 ? 520 : 660,
        now,
        0.04
      );
    }

    const endingPad = tSec >= 39.5 ? 0.08 : 0.0;
    this.musicGain?.gain.setTargetAtTime(endingPad, now, 0.35);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const s of this.sources) {
      try {
        s.stop();
        s.disconnect();
      } catch {}
    }
    this.sources = [];
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {}
      this.ctx = null;
    }
  }
}
