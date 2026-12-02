// ============================================================
// Staged Spatial Audio Engine for Cinematic Story Intro
// Combines real Public Domain / CC0 Wikimedia audio recordings
// (/audio/*.ogg) with normalized compressor mixing & distance
// attenuation driven strictly by live CinematicStoryState.
// ============================================================

import { Vector3 } from 'three';
import {
  CAMPFIRE_POS,
  EMBER_LANDING_POS,
  type CinematicStoryState,
} from './timeline';

const AUDIO_FILES = {
  campfire: '/audio/campfire_crackling.ogg',
  grass: '/audio/dry_grass_ignition.ogg',
  wildfire: '/audio/wildfire_roar.ogg',
  rotor: '/audio/helicopter_rotor.ogg',
  siren: '/audio/firetruck_siren.ogg',
} as const;

type AudioKey = keyof typeof AUDIO_FILES;

export class CinematicAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private campfireGain: GainNode | null = null;
  private grassFireGain: GainNode | null = null;
  private grassFireFilter: BiquadFilterNode | null = null;
  private wildfireGain: GainNode | null = null;
  private wildfireFilter: BiquadFilterNode | null = null;
  private rotorGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private sirenGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private buffers: Partial<Record<AudioKey, AudioBuffer>> = {};
  private loadedLoopsStarted = new Set<AudioKey>();
  private loadingStarted = false;
  private scheduledSources: AudioScheduledSourceNode[] = [];

  private disposed = false;
  private lastBirdTrigger = -10;
  private wasGrassIgnited = false;
  private campVec = new Vector3(...CAMPFIRE_POS);
  private grassVec = new Vector3(...EMBER_LANDING_POS);
  private wildfireVec = new Vector3(14.5, CAMPFIRE_POS[1], 74.0);

  private createPinkNoiseBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buffer = ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.045 * white) / 1.045;
      data[i] = last * 2.8;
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

      // Peak-limiting DynamicsCompressor prevents ANY audio clipping
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 8;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;

      const master = ctx.createGain();
      master.gain.value = 0.0;
      comp.connect(master).connect(ctx.destination);
      this.compressor = comp;
      this.masterGain = master;

      const noiseBuf = this.createPinkNoiseBuffer(ctx, 3.0);

      // 1. Forest Wind Gust Layer
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 1.1;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.0;
      windSrc.connect(windFilter).connect(windGain).connect(comp);
      windSrc.start();
      this.scheduledSources.push(windSrc);
      this.windFilter = windFilter;
      this.windGain = windGain;

      // 2. Stage A Campfire Channel (wired to campfire_crackling.ogg once decoded)
      const campfireGain = ctx.createGain();
      campfireGain.gain.value = 0.0;
      campfireGain.connect(comp);
      this.campfireGain = campfireGain;

      // 3. Stage B/C Synchronized Dry Grass Ignition & Spread Channel
      const grassFilter = ctx.createBiquadFilter();
      grassFilter.type = 'bandpass';
      grassFilter.frequency.value = 1850;
      grassFilter.Q.value = 0.65;
      const grassGain = ctx.createGain();
      grassGain.gain.value = 0.0;
      grassFilter.connect(grassGain).connect(comp);
      this.grassFireFilter = grassFilter;
      this.grassFireGain = grassGain;

      // Subtle grass crackle noise bed underneath real recording for crisp highs
      const grassBed = ctx.createBufferSource();
      grassBed.buffer = noiseBuf;
      grassBed.loop = true;
      const grassBedScale = ctx.createGain();
      grassBedScale.gain.value = 0.25;
      grassBed.connect(grassBedScale).connect(grassFilter);
      grassBed.start();
      this.scheduledSources.push(grassBed);

      // 4. Stage D Wildfire Crown Roar Channel
      const wildfireFilter = ctx.createBiquadFilter();
      wildfireFilter.type = 'lowpass';
      wildfireFilter.frequency.value = 650;
      const wildfireGain = ctx.createGain();
      wildfireGain.gain.value = 0.0;
      wildfireFilter.connect(wildfireGain).connect(comp);
      this.wildfireFilter = wildfireFilter;
      this.wildfireGain = wildfireGain;

      const roarBed = ctx.createBufferSource();
      roarBed.buffer = noiseBuf;
      roarBed.loop = true;
      const roarBedScale = ctx.createGain();
      roarBedScale.gain.value = 0.35;
      roarBed.connect(roarBedScale).connect(wildfireFilter);
      roarBed.start();
      this.scheduledSources.push(roarBed);

      // 5. Helicopter Rotor & Arrival Channel
      const rotorGain = ctx.createGain();
      rotorGain.gain.value = 0.0;
      rotorGain.connect(comp);
      this.rotorGain = rotorGain;

      // 6. Water Deluge & Fire Hose Pressurized Spray
      const waterSrc = ctx.createBufferSource();
      waterSrc.buffer = noiseBuf;
      waterSrc.loop = true;
      const waterFilter = ctx.createBiquadFilter();
      waterFilter.type = 'highpass';
      waterFilter.frequency.value = 880;
      const waterGain = ctx.createGain();
      waterGain.gain.value = 0.0;
      waterSrc.connect(waterFilter).connect(waterGain).connect(comp);
      waterSrc.start();
      this.scheduledSources.push(waterSrc);
      this.waterGain = waterGain;

      // 7. Distant Emergency Truck Siren
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0.0;
      sirenGain.connect(comp);
      this.sirenGain = sirenGain;

      // 8. Ending Calm Acoustic Pad (Scene 08)
      const padOsc = ctx.createOscillator();
      padOsc.type = 'sine';
      padOsc.frequency.value = 196;
      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.0;
      padOsc.connect(musicGain).connect(comp);
      padOsc.start();
      this.scheduledSources.push(padOsc);
      this.musicGain = musicGain;

      void this.preloadRealAudioBuffers();

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  private async preloadRealAudioBuffers(): Promise<void> {
    if (this.loadingStarted || !this.ctx || this.disposed) return;
    this.loadingStarted = true;
    const ctx = this.ctx;

    await Promise.all(
      (Object.keys(AUDIO_FILES) as AudioKey[]).map(async (key) => {
        try {
          const res = await fetch(AUDIO_FILES[key]);
          if (!res.ok || this.disposed) return;
          const ab = await res.arrayBuffer();
          if (this.disposed) return;
          const buf = await ctx.decodeAudioData(ab);
          if (this.disposed) return;
          this.buffers[key] = buf;
          this.attachDecodedLoop(key, buf);
        } catch {
          // Graceful fallback already wired on filtered noise buses
        }
      })
    );
  }

  private attachDecodedLoop(key: AudioKey, buf: AudioBuffer): void {
    if (!this.ctx || this.disposed || this.loadedLoopsStarted.has(key)) return;
    this.loadedLoopsStarted.add(key);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    // Normalize per recorded track RMS cleanly so no track overpowers or vanishes
    const norm = this.ctx.createGain();
    if (key === 'campfire') {
      norm.gain.value = 1.6;
      if (this.campfireGain) src.connect(norm).connect(this.campfireGain);
    } else if (key === 'grass') {
      norm.gain.value = 4.2; // dry_grass_ignition.ogg RMS ~0.0065
      if (this.grassFireFilter) src.connect(norm).connect(this.grassFireFilter);
    } else if (key === 'wildfire') {
      norm.gain.value = 2.0;
      if (this.wildfireFilter) src.connect(norm).connect(this.wildfireFilter);
    } else if (key === 'rotor') {
      norm.gain.value = 1.35;
      if (this.rotorGain) src.connect(norm).connect(this.rotorGain);
    } else if (key === 'siren') {
      norm.gain.value = 0.16; // siren RMS 0.38 -> tamed cleanly
      if (this.sirenGain) src.connect(norm).connect(this.sirenGain);
    }

    src.start();
    this.scheduledSources.push(src);
  }

  private triggerIgnitionTransient(): void {
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const grassBuf = this.buffers.grass;
    if (grassBuf) {
      const oneShot = this.ctx.createBufferSource();
      oneShot.buffer = grassBuf;
      oneShot.loop = false;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(3.6, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.01, now + 3.4);
      oneShot.connect(g).connect(this.compressor);
      oneShot.start(now, 0.25, 3.6);
      this.scheduledSources.push(oneShot);
    }
  }

  private triggerBirdChirp(): void {
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1850 + Math.random() * 650;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.38, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.032, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    osc.connect(g).connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private distAtten(camPos: Vector3, srcPos: Vector3, refDist: number, maxDist: number): number {
    const d = camPos.distanceTo(srcPos);
    if (d <= refDist) return 1.0;
    if (d >= maxDist) return 0.12;
    const t = (d - refDist) / Math.max(1, maxDist - refDist);
    return 1.0 - t * 0.88;
  }

  public update(
    tSec: number,
    story: CinematicStoryState,
    camPos: Vector3,
    heliPos: Vector3,
    muted: boolean,
    volume: number
  ): void {
    if (this.disposed) return;
    if (!muted && !this.ctx) {
      this.ensureInitialized();
    }
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const targetMaster = muted ? 0 : Math.max(0, Math.min(1, volume)) * 0.82;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.08);
    if (muted || targetMaster <= 0.001) return;

    // Gentle morning birdsong strictly in serene picnic Scenes 01–02
    if (story.sceneNumber <= 2 && tSec - this.lastBirdTrigger > 2.8) {
      this.lastBirdTrigger = tSec;
      this.triggerBirdChirp();
    }

    // Forest Wind Gusts synced with physical story.windIntensity
    const windVol = 0.06 + story.windIntensity * 0.22;
    this.windGain?.gain.setTargetAtTime(windVol, now, 0.16);
    this.windFilter?.frequency.setTargetAtTime(
      290 + story.windIntensity * 420,
      now,
      0.18
    );

    // Stage A: Cozy Campfire Crackle (attenuated by distance to stone campfire pit)
    const campAtten = this.distAtten(camPos, this.campVec, 5.5, 48.0);
    const campVol = story.campfireLevel * 0.22 * campAtten;
    this.campfireGain?.gain.setTargetAtTime(campVol, now, 0.14);

    // Stage B/C: Exact Ember Touchdown Dry Grass Ignition (strictly zero while ember airborne)
    if (story.grassIgnitionActive && !this.wasGrassIgnited) {
      this.wasGrassIgnited = true;
      this.triggerIgnitionTransient();
    } else if (!story.grassIgnitionActive && this.wasGrassIgnited) {
      // Allow clean backward scrub replay
      this.wasGrassIgnited = false;
    }

    const grassAtten = this.distAtten(camPos, this.grassVec, 6.0, 58.0);
    const grassVol = story.grassFireIntensity * 0.45 * grassAtten;
    this.grassFireGain?.gain.setTargetAtTime(grassVol, now, 0.12);
    this.grassFireFilter?.frequency.setTargetAtTime(
      1400 + story.grassFireIntensity * 1100,
      now,
      0.15
    );

    // Stage D: Wildfire Escalation Roar (tracks wildfireScale smoothly, drops on suppression!)
    const fireAtten = this.distAtten(camPos, this.wildfireVec, 18.0, 110.0);
    const roarVol = Math.pow(story.wildfireScale, 0.85) * 0.46 * fireAtten;
    this.wildfireGain?.gain.setTargetAtTime(roarVol, now, 0.18);
    this.wildfireFilter?.frequency.setTargetAtTime(
      480 + story.wildfireScale * 2900,
      now,
      0.22
    );

    // Aviation: Helicopter Rotor attenuated cleanly by 3D distance to camera
    const heliAtten = this.distAtten(camPos, heliPos, 22.0, 130.0);
    const rotorVol = story.heliActive ? 0.36 * heliAtten : 0.0;
    this.rotorGain?.gain.setTargetAtTime(rotorVol, now, 0.14);

    // Water Deluge + Ground Hose Jet Pressurized Spray
    const waterVol =
      (story.waterDropT > 0.02 && story.waterDropT < 0.96 ? 0.3 : 0.0) +
      story.hoseStreamLevel * 0.22;
    this.waterGain?.gain.setTargetAtTime(waterVol, now, 0.1);

    // Subtle Emergency Truck Siren while rolling in along lane
    const truckArriving =
      story.truckArrivalT > 0.02 && story.truckArrivalT < 0.95;
    this.sirenGain?.gain.setTargetAtTime(truckArriving ? 0.18 : 0.0, now, 0.18);

    // Calm Documentary Ending Pad (Scene 08)
    const endingPad = story.sceneNumber === 8 ? 0.075 * (1 - story.handoverFadeOut) : 0.0;
    this.musicGain?.gain.setTargetAtTime(endingPad, now, 0.3);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const s of this.scheduledSources) {
      try {
        s.stop();
        s.disconnect();
      } catch {}
    }
    this.scheduledSources = [];
    this.buffers = {};
    this.loadedLoopsStarted.clear();
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {}
      this.ctx = null;
    }
  }
}
