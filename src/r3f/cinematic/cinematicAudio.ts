// ============================================================
// Staged Spatial Audio Engine for Cinematic Story Intro
// Pure environmental, foley, vehicle, fire, aviation & subtle
// underscore audio engine — zero narration, dialogue, or radio.
// Combines real Public Domain / CC0 Wikimedia audio recordings
// (/audio/*.ogg) with normalized compressor mixing, procedural
// foley/ambience, and 3D distance attenuation driven by
// CinematicStoryState and optional CinematicAudioMotionCues.
// ============================================================

import { Vector3 } from 'three';
import { useSimulationStore } from '@/store/simulationStore';
import { FALLS_FRONT_Z, FALLS_X, distanceToRiverBank } from '@/r3f/environment/riverMath';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { LIMBS } from './limbMotion';
import {
  CAMPFIRE_POS,
  EMBER_LANDING_POS,
  PICNIC_CENTER_X,
  PICNIC_CENTER_Z,
  SUV_PARKED_POS,
  type CinematicStoryState,
} from './timeline';

const AUDIO_FILES: Record<AudioKey, { ogg: string; mp3: string }> = {
  campfire: {
    ogg: '/audio/campfire_crackling.ogg',
    mp3: '/audio/campfire_crackling.mp3',
  },
  grass: {
    ogg: '/audio/dry_grass_ignition.ogg',
    mp3: '/audio/dry_grass_ignition.mp3',
  },
  wildfire: {
    ogg: '/audio/wildfire_roar.ogg',
    mp3: '/audio/wildfire_roar.mp3',
  },
  rotor: {
    ogg: '/audio/helicopter_rotor.ogg',
    mp3: '/audio/helicopter_rotor.mp3',
  },
  siren: {
    ogg: '/audio/firetruck_siren.ogg',
    mp3: '/audio/firetruck_siren.mp3',
  },
};

function canPlayOggVorbis(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const audioEl = document.createElement('audio');
    const support =
      audioEl.canPlayType('audio/ogg; codecs="vorbis"') ||
      audioEl.canPlayType('audio/ogg');
    return support === 'probably' || support === 'maybe';
  } catch {
    return false;
  }
}

function decodeAudioBufferSafe(
  ctx: AudioContext,
  arrayBuffer: ArrayBuffer
): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    try {
      const maybePromise = ctx.decodeAudioData(
        arrayBuffer,
        (decoded) => resolve(decoded),
        (err) => reject(err ?? new Error('Audio decode failed'))
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    } catch (err) {
      reject(err);
    }
  });
}

type AudioKey = 'campfire' | 'grass' | 'wildfire' | 'rotor' | 'siren';

export interface CinematicAudioMotionCues {
  suvSpeedMps?: number;
  truckSpeedMps?: number;
  familyWalkingCount?: number;
  crewWalkingCount?: number;
  picnicHandling?: boolean;
  heliRotorRPM?: number;
  birdFlushActive?: boolean;
  wildlifeFleeIntensity?: number;
  peacefulWildlifeNearby?: boolean;
  /** Water bomber: loudness at the lens, Doppler factor, water coming down. */
  tankerLevel?: number;
  tankerDoppler?: number;
  tankerWater?: number;
}

export class CinematicAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  // Forest & Atmosphere
  private tankerGain: GainNode | null = null;
  private tankerOscs: OscillatorNode[] = [];
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private forestBedGain: GainNode | null = null;
  private cricketAirGain: GainNode | null = null;
  private picnicAmbienceGain: GainNode | null = null;

  // SUV & Fire Engine Movement
  private suvEngineGain: GainNode | null = null;
  private suvEngineOsc: OscillatorNode | null = null;
  private suvTireGain: GainNode | null = null;
  private suvTireFilter: BiquadFilterNode | null = null;
  private truckDieselGain: GainNode | null = null;
  private truckDieselOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenFallbackOsc: OscillatorNode | null = null;
  private sirenFallbackGain: GainNode | null = null;

  // Fire Progression
  private campfireGain: GainNode | null = null;
  private grassFireGain: GainNode | null = null;
  private grassFireFilter: BiquadFilterNode | null = null;
  private wildfireGain: GainNode | null = null;
  private wildfireFilter: BiquadFilterNode | null = null;

  // Aviation & Suppression
  private rotorGain: GainNode | null = null;
  private rotorSource: AudioBufferSourceNode | null = null;
  private delugeGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private fallsGain: GainNode | null = null;
  private hoseGain: GainNode | null = null;
  private steamGain: GainNode | null = null;
  private radioStaticGain: GainNode | null = null;

  // Subtle Cinematic Underscore
  private musicGain: GainNode | null = null;
  private musicOscA: OscillatorNode | null = null;
  private musicOscB: OscillatorNode | null = null;

  private buffers: Partial<Record<AudioKey, AudioBuffer>> = {};
  private loadedLoopsStarted = new Set<AudioKey>();
  private loadingStarted = false;
  private scheduledSources: AudioScheduledSourceNode[] = [];
  private persistentNodes: AudioNode[] = [];
  private activeOneShotSources = new Set<AudioScheduledSourceNode>();

  private noiseBuffer: AudioBuffer | null = null;
  private lastTSec: number | null = null;
  private disposed = false;

  private lastLimbT: number | null = null;
  private readonly limbVec = new Vector3();

  // Edge & cadence triggers (all reset cleanly in resetForSeek)
  private lastBirdTrigger = -10;
  private nextBirdInterval = 2.6;
  private lastFootstepT = -10;
  private lastCrewFootstepT = -10;
  private lastPicnicClinkT = -10;
  private lastBrushRustleT = -10;
  private wasGrassIgnited = false;
  private wasBirdFlushed = false;
  private prevSuvDoorsOpen = false;
  private prevTruckDoorsOpen = false;
  private wasDispatchRadioTriggered = false;
  private wasLiftoffRadioTriggered = false;
  private wasApproachRadioTriggered = false;
  private wasTruckHornTriggered = false;
  private wasTruckArrivalHornTriggered = false;

  private campVec = new Vector3(...CAMPFIRE_POS);
  private grassVec = new Vector3(...EMBER_LANDING_POS);
  private picnicVec = new Vector3(PICNIC_CENTER_X, CAMPFIRE_POS[1], PICNIC_CENTER_Z);
  private suvVec = new Vector3(...SUV_PARKED_POS);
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

  private trackNode<T extends AudioNode>(node: T): T {
    this.persistentNodes.push(node);
    return node;
  }

  private trackOneShot(
    src: AudioScheduledSourceNode,
    cleanupNodes: AudioNode[]
  ): void {
    this.activeOneShotSources.add(src);
    src.onended = () => {
      this.activeOneShotSources.delete(src);
      for (const n of cleanupNodes) {
        try {
          n.disconnect();
        } catch {}
      }
    };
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

      // Peak-limiting DynamicsCompressor prevents audio clipping
      const comp = this.trackNode(ctx.createDynamicsCompressor());
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 8;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;

      const master = this.trackNode(ctx.createGain());
      master.gain.value = 0.0;
      comp.connect(master);
      master.connect(ctx.destination);

      this.compressor = comp;
      this.masterGain = master;

      const noiseBuf = this.createPinkNoiseBuffer(ctx, 3.0);
      this.noiseBuffer = noiseBuf;

      // 1a. Forest Canopy Ambience Bed
      const forestSrc = ctx.createBufferSource();
      forestSrc.buffer = noiseBuf;
      forestSrc.loop = true;
      const forestFilter = this.trackNode(ctx.createBiquadFilter());
      forestFilter.type = 'lowpass';
      forestFilter.frequency.value = 520;
      const forestBedGain = this.trackNode(ctx.createGain());
      forestBedGain.gain.value = 0.0;
      forestSrc.connect(forestFilter).connect(forestBedGain).connect(comp);
      forestSrc.start();
      this.scheduledSources.push(forestSrc);
      this.persistentNodes.push(forestSrc);
      this.forestBedGain = forestBedGain;

      // 1b. Soft Woodland Cricket / High Air Texture
      const cricketSrc = ctx.createBufferSource();
      cricketSrc.buffer = noiseBuf;
      cricketSrc.loop = true;
      const cricketFilter = this.trackNode(ctx.createBiquadFilter());
      cricketFilter.type = 'bandpass';
      cricketFilter.frequency.value = 3900;
      cricketFilter.Q.value = 3.4;
      const cricketAirGain = this.trackNode(ctx.createGain());
      cricketAirGain.gain.value = 0.0;
      cricketSrc.connect(cricketFilter).connect(cricketAirGain).connect(comp);
      cricketSrc.start();
      this.scheduledSources.push(cricketSrc);
      this.persistentNodes.push(cricketSrc);
      this.cricketAirGain = cricketAirGain;

      // 1c. Modulated Forest Wind Gust Layer
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = this.trackNode(ctx.createBiquadFilter());
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 310;
      windFilter.Q.value = 1.1;
      const windGain = this.trackNode(ctx.createGain());
      windGain.gain.value = 0.0;
      windSrc.connect(windFilter).connect(windGain).connect(comp);
      windSrc.start();
      this.scheduledSources.push(windSrc);
      this.persistentNodes.push(windSrc);
      this.windFilter = windFilter;
      this.windGain = windGain;

      // 1d. Family Picnic Warm Outdoor Air
      const picnicSrc = ctx.createBufferSource();
      picnicSrc.buffer = noiseBuf;
      picnicSrc.loop = true;
      const picnicFilter = this.trackNode(ctx.createBiquadFilter());
      picnicFilter.type = 'bandpass';
      picnicFilter.frequency.value = 1120;
      picnicFilter.Q.value = 1.3;
      const picnicAmbienceGain = this.trackNode(ctx.createGain());
      picnicAmbienceGain.gain.value = 0.0;
      picnicSrc.connect(picnicFilter).connect(picnicAmbienceGain).connect(comp);
      picnicSrc.start();
      this.scheduledSources.push(picnicSrc);
      this.persistentNodes.push(picnicSrc);
      this.picnicAmbienceGain = picnicAmbienceGain;

      // 2a. SUV Engine Idle/Cruise Oscillator
      const suvOsc = ctx.createOscillator();
      suvOsc.type = 'sawtooth';
      suvOsc.frequency.value = 56;
      const suvEngFilter = this.trackNode(ctx.createBiquadFilter());
      suvEngFilter.type = 'lowpass';
      suvEngFilter.frequency.value = 145;
      const suvEngGain = this.trackNode(ctx.createGain());
      suvEngGain.gain.value = 0.0;
      suvOsc.connect(suvEngFilter).connect(suvEngGain).connect(comp);
      suvOsc.start();
      this.scheduledSources.push(suvOsc);
      this.persistentNodes.push(suvOsc);
      this.suvEngineOsc = suvOsc;
      this.suvEngineGain = suvEngGain;

      // 2b. SUV Granular Gravel / Dirt-Track Tire Crunch Loop
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = noiseBuf;
      tireSrc.loop = true;
      const tireFilter = this.trackNode(ctx.createBiquadFilter());
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 920;
      tireFilter.Q.value = 0.85;
      const tireGain = this.trackNode(ctx.createGain());
      tireGain.gain.value = 0.0;
      tireSrc.connect(tireFilter).connect(tireGain).connect(comp);
      tireSrc.start();
      this.scheduledSources.push(tireSrc);
      this.persistentNodes.push(tireSrc);
      this.suvTireFilter = tireFilter;
      this.suvTireGain = tireGain;

      // 3a. Heavy Fire Truck Diesel Rumble
      const truckOsc = ctx.createOscillator();
      truckOsc.type = 'sawtooth';
      truckOsc.frequency.value = 42;
      const truckFilter = this.trackNode(ctx.createBiquadFilter());
      truckFilter.type = 'lowpass';
      truckFilter.frequency.value = 130;
      const truckGain = this.trackNode(ctx.createGain());
      truckGain.gain.value = 0.0;
      truckOsc.connect(truckFilter).connect(truckGain).connect(comp);
      truckOsc.start();
      this.scheduledSources.push(truckOsc);
      this.persistentNodes.push(truckOsc);
      this.truckDieselOsc = truckOsc;
      this.truckDieselGain = truckGain;

      // 3b. Fire Engine Approach Siren (wired to firetruck_siren.ogg + Martinshorn fallback)
      const sirenGain = this.trackNode(ctx.createGain());
      sirenGain.gain.value = 0.0;
      sirenGain.connect(comp);
      this.sirenGain = sirenGain;

      const sirenFallbackOsc = ctx.createOscillator();
      sirenFallbackOsc.type = 'sawtooth';
      sirenFallbackOsc.frequency.value = 440;
      const sirenBand = this.trackNode(ctx.createBiquadFilter());
      sirenBand.type = 'bandpass';
      sirenBand.frequency.value = 1050;
      sirenBand.Q.value = 0.9;
      const sirenLow = this.trackNode(ctx.createBiquadFilter());
      sirenLow.type = 'lowpass';
      sirenLow.frequency.value = 2100;
      const sirenFallbackGain = this.trackNode(ctx.createGain());
      sirenFallbackGain.gain.value = 0.22;
      sirenFallbackOsc
        .connect(sirenBand)
        .connect(sirenLow)
        .connect(sirenFallbackGain)
        .connect(sirenGain);
      sirenFallbackOsc.start();
      this.scheduledSources.push(sirenFallbackOsc);
      this.persistentNodes.push(sirenFallbackOsc);
      this.sirenFallbackOsc = sirenFallbackOsc;
      this.sirenFallbackGain = sirenFallbackGain;

      // 4a. Campfire Crackle (wired to campfire_crackling.ogg)
      const campfireGain = this.trackNode(ctx.createGain());
      campfireGain.gain.value = 0.0;
      campfireGain.connect(comp);
      this.campfireGain = campfireGain;

      // 4b. Dry Grass Ignition & Spread (wired to dry_grass_ignition.ogg + crackle bed)
      const grassFilter = this.trackNode(ctx.createBiquadFilter());
      grassFilter.type = 'bandpass';
      grassFilter.frequency.value = 1850;
      grassFilter.Q.value = 0.65;
      const grassGain = this.trackNode(ctx.createGain());
      grassGain.gain.value = 0.0;
      grassFilter.connect(grassGain).connect(comp);
      this.grassFireFilter = grassFilter;
      this.grassFireGain = grassGain;

      const grassBed = ctx.createBufferSource();
      grassBed.buffer = noiseBuf;
      grassBed.loop = true;
      const grassBedScale = this.trackNode(ctx.createGain());
      grassBedScale.gain.value = 0.22;
      grassBed.connect(grassBedScale).connect(grassFilter);
      grassBed.start();
      this.scheduledSources.push(grassBed);
      this.persistentNodes.push(grassBed);

      // 4c. Wildfire Crown Roar (wired to wildfire_roar.ogg + roar bed)
      const wildfireFilter = this.trackNode(ctx.createBiquadFilter());
      wildfireFilter.type = 'lowpass';
      wildfireFilter.frequency.value = 650;
      const wildfireGain = this.trackNode(ctx.createGain());
      wildfireGain.gain.value = 0.0;
      wildfireFilter.connect(wildfireGain).connect(comp);
      this.wildfireFilter = wildfireFilter;
      this.wildfireGain = wildfireGain;

      const roarBed = ctx.createBufferSource();
      roarBed.buffer = noiseBuf;
      roarBed.loop = true;
      const roarBedScale = this.trackNode(ctx.createGain());
      roarBedScale.gain.value = 0.34;
      roarBed.connect(roarBedScale).connect(wildfireFilter);
      roarBed.start();
      this.scheduledSources.push(roarBed);
      this.persistentNodes.push(roarBed);

      // 5a. Helicopter Turbine / Rotor (wired to helicopter_rotor.ogg)
      const rotorGain = this.trackNode(ctx.createGain());
      rotorGain.gain.value = 0.0;
      rotorGain.connect(comp);
      this.rotorGain = rotorGain;

      // 5b. Pressurized Bambi Bucket Water Deluge Torrent
      const delugeSrc = ctx.createBufferSource();
      delugeSrc.buffer = noiseBuf;
      delugeSrc.loop = true;
      const delugeLow = this.trackNode(ctx.createBiquadFilter());
      delugeLow.type = 'lowpass';
      delugeLow.frequency.value = 1450;
      const delugeHigh = this.trackNode(ctx.createBiquadFilter());
      delugeHigh.type = 'highpass';
      delugeHigh.frequency.value = 220;
      const delugeGain = this.trackNode(ctx.createGain());
      delugeGain.gain.value = 0.0;
      delugeSrc
        .connect(delugeHigh)
        .connect(delugeLow)
        .connect(delugeGain)
        .connect(comp);
      delugeSrc.start();
      this.scheduledSources.push(delugeSrc);
      this.persistentNodes.push(delugeSrc);
      this.delugeGain = delugeGain;

      // River babble (brighter) & distant waterfall thunder (deep)
      const waterBed = (low: number, high: number, offset: number): GainNode => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        const lp = this.trackNode(ctx.createBiquadFilter());
        lp.type = 'lowpass';
        lp.frequency.value = low;
        const hp = this.trackNode(ctx.createBiquadFilter());
        hp.type = 'highpass';
        hp.frequency.value = high;
        const g = this.trackNode(ctx.createGain());
        g.gain.value = 0.0;
        src.connect(hp).connect(lp).connect(g).connect(comp);
        src.start(0, offset);
        this.scheduledSources.push(src);
        this.persistentNodes.push(src);
        return g;
      };
      // Two turboprops: slightly detuned blade tones that beat against each other
      const tankerGain = this.trackNode(ctx.createGain());
      tankerGain.gain.value = 0.0;
      const tankerLow = this.trackNode(ctx.createBiquadFilter());
      tankerLow.type = 'lowpass';
      tankerLow.frequency.value = 720;
      tankerLow.connect(tankerGain).connect(comp);
      this.tankerOscs = [79, 80.6, 158.7].map((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i === 2 ? 'triangle' : 'sawtooth';
        osc.frequency.value = f;
        const g = this.trackNode(ctx.createGain());
        g.gain.value = i === 2 ? 0.5 : 0.42;
        osc.connect(g).connect(tankerLow);
        osc.start();
        this.scheduledSources.push(osc);
        this.persistentNodes.push(osc);
        return osc;
      });
      this.tankerGain = tankerGain;

      this.riverGain = waterBed(1900, 420, 0.3);
      this.fallsGain = waterBed(620, 45, 0.9);

      // 5c. Ground Hose Pressurized Jet Spray
      const hoseSrc = ctx.createBufferSource();
      hoseSrc.buffer = noiseBuf;
      hoseSrc.loop = true;
      const hoseFilter = this.trackNode(ctx.createBiquadFilter());
      hoseFilter.type = 'highpass';
      hoseFilter.frequency.value = 1100;
      const hoseGain = this.trackNode(ctx.createGain());
      hoseGain.gain.value = 0.0;
      hoseSrc.connect(hoseFilter).connect(hoseGain).connect(comp);
      hoseSrc.start();
      this.scheduledSources.push(hoseSrc);
      this.persistentNodes.push(hoseSrc);
      this.hoseGain = hoseGain;

      // 5d. Suppression Steam Hiss
      const steamSrc = ctx.createBufferSource();
      steamSrc.buffer = noiseBuf;
      steamSrc.loop = true;
      const steamFilter = this.trackNode(ctx.createBiquadFilter());
      steamFilter.type = 'bandpass';
      steamFilter.frequency.value = 2600;
      steamFilter.Q.value = 0.8;
      const steamGain = this.trackNode(ctx.createGain());
      steamGain.gain.value = 0.0;
      steamSrc.connect(steamFilter).connect(steamGain).connect(comp);
      steamSrc.start();
      this.scheduledSources.push(steamSrc);
      this.persistentNodes.push(steamSrc);
      this.steamGain = steamGain;

      // 5e. VHF Walkie-Talkie ("Təlsiz") Band-Limited Carrier Static
      const radioSrc = ctx.createBufferSource();
      radioSrc.buffer = noiseBuf;
      radioSrc.loop = true;
      const radioHp = this.trackNode(ctx.createBiquadFilter());
      radioHp.type = 'highpass';
      radioHp.frequency.value = 750;
      const radioBp = this.trackNode(ctx.createBiquadFilter());
      radioBp.type = 'bandpass';
      radioBp.frequency.value = 1950;
      radioBp.Q.value = 2.2;
      const radioStaticGain = this.trackNode(ctx.createGain());
      radioStaticGain.gain.value = 0.0;
      radioSrc.connect(radioHp).connect(radioBp).connect(radioStaticGain).connect(comp);
      radioSrc.start();
      this.scheduledSources.push(radioSrc);
      this.persistentNodes.push(radioSrc);
      this.radioStaticGain = radioStaticGain;

      // 6. Subtle Cinematic Ambient Underscore Pad
      const padOscA = ctx.createOscillator();
      padOscA.type = 'sine';
      padOscA.frequency.value = 196;
      const padOscB = ctx.createOscillator();
      padOscB.type = 'triangle';
      padOscB.frequency.value = 293.66;
      const padFilter = this.trackNode(ctx.createBiquadFilter());
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 420;
      const musicGain = this.trackNode(ctx.createGain());
      musicGain.gain.value = 0.0;
      padOscA.connect(padFilter);
      padOscB.connect(padFilter);
      padFilter.connect(musicGain).connect(comp);
      padOscA.start();
      padOscB.start();
      this.scheduledSources.push(padOscA, padOscB);
      this.persistentNodes.push(padOscA, padOscB);
      this.musicOscA = padOscA;
      this.musicOscB = padOscB;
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

  public resetForSeek(tSec: number): void {
    this.lastLimbT = tSec;
    this.lastBirdTrigger = -10;
    this.nextBirdInterval = 2.4;
    this.lastFootstepT = -10;
    this.lastCrewFootstepT = -10;
    this.lastPicnicClinkT = -10;
    this.lastBrushRustleT = -10;
    this.wasGrassIgnited = tSec > 100.8;
    this.wasBirdFlushed = tSec > 106.5;
    this.prevSuvDoorsOpen = false;
    this.prevTruckDoorsOpen = false;
    this.wasDispatchRadioTriggered = tSec > 154.5;
    this.wasLiftoffRadioTriggered = tSec > 159.0;
    this.wasApproachRadioTriggered = tSec > 161.8;
    this.wasTruckHornTriggered = tSec > 147.8;
    this.wasTruckArrivalHornTriggered = tSec > 152.4;
    this.lastTSec = tSec;
  }

  private async preloadRealAudioBuffers(): Promise<void> {
    if (this.loadingStarted || !this.ctx || this.disposed) return;
    this.loadingStarted = true;
    const ctx = this.ctx;
    const preferOgg = canPlayOggVorbis();

    await Promise.all(
      (Object.keys(AUDIO_FILES) as AudioKey[]).map(async (key) => {
        const entry = AUDIO_FILES[key];
        const urls = preferOgg ? [entry.ogg, entry.mp3] : [entry.mp3, entry.ogg];
        for (const url of urls) {
          if (this.disposed) return;
          try {
            const res = await fetch(url);
            if (!res.ok || this.disposed) continue;
            const ab = await res.arrayBuffer();
            if (this.disposed) return;
            const buf = await decodeAudioBufferSafe(ctx, ab);
            if (this.disposed) return;
            this.buffers[key] = buf;
            this.attachDecodedLoop(key, buf);
            return;
          } catch {
            // Try fallback format next, then keep noise-bus procedural fallback
          }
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

    const norm = this.trackNode(this.ctx.createGain());
    if (key === 'campfire') {
      norm.gain.value = 1.6;
      if (this.campfireGain) src.connect(norm).connect(this.campfireGain);
    } else if (key === 'grass') {
      norm.gain.value = 4.2;
      if (this.grassFireFilter) src.connect(norm).connect(this.grassFireFilter);
    } else if (key === 'wildfire') {
      norm.gain.value = 2.0;
      if (this.wildfireFilter) src.connect(norm).connect(this.wildfireFilter);
    } else if (key === 'rotor') {
      norm.gain.value = 1.35;
      this.rotorSource = src;
      if (this.rotorGain) src.connect(norm).connect(this.rotorGain);
    } else if (key === 'siren') {
      norm.gain.value = 0.95;
      if (this.sirenGain) src.connect(norm).connect(this.sirenGain);
      if (this.sirenFallbackGain) {
        this.sirenFallbackGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
    }

    src.start();
    this.scheduledSources.push(src);
    this.persistentNodes.push(src);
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
      g.gain.linearRampToValueAtTime(3.4, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.01, now + 3.4);
      oneShot.connect(g).connect(this.compressor);
      this.trackOneShot(oneShot, [oneShot, g]);
      oneShot.start(now, 0.25, 3.5);
    } else if (this.noiseBuffer) {
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.noiseBuffer;
      whoosh.loop = false;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 0.35);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      whoosh.connect(filter).connect(g).connect(this.compressor);
      this.trackOneShot(whoosh, [whoosh, filter, g]);
      whoosh.start(now, 0, 1.15);
    }
  }

  private triggerRadioSquelch(variant: 'dispatch' | 'liftoff' | 'approach'): void {
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const emitBeep = (freqA: number, freqB: number, offsetSec: number, durSec: number, gainPeak: number) => {
      if (!this.ctx || !this.compressor) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const st = now + offsetSec;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqA, st);
      osc.frequency.setValueAtTime(freqB, st + durSec * 0.5);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(gainPeak, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + durSec);
      osc.connect(g).connect(this.compressor);
      this.trackOneShot(osc, [osc, g]);
      osc.start(st);
      osc.stop(st + durSec + 0.015);
    };

    const emitSquelch = (offsetSec: number, durSec: number, centerHz: number, gainPeak: number) => {
      if (!this.ctx || !this.compressor || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = false;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = centerHz;
      bp.Q.value = 1.9;
      const g = this.ctx.createGain();
      const st = now + offsetSec;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(gainPeak, st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, st + durSec);
      src.connect(bp).connect(g).connect(this.compressor);
      this.trackOneShot(src, [src, bp, g]);
      src.start(st, Math.random() * 1.4, durSec + 0.02);
    };

    // Opening VHF PTT click & squelch burst
    emitSquelch(0, 0.09, 2150, 0.095);

    if (variant === 'dispatch') {
      emitBeep(1480, 1975, 0.05, 0.14, 0.075);
      emitSquelch(0.24, 0.72, 1820, 0.045);
      emitSquelch(1.18, 0.1, 2300, 0.08);
    } else if (variant === 'liftoff') {
      emitBeep(1760, 2093, 0.05, 0.12, 0.085);
      emitSquelch(0.22, 0.85, 1950, 0.058);
      emitBeep(1320, 1046, 1.12, 0.15, 0.075);
      emitSquelch(1.28, 0.11, 2350, 0.09);
    } else {
      emitBeep(1850, 1480, 0.05, 0.12, 0.075);
      emitSquelch(0.22, 0.42, 2050, 0.05);
      emitSquelch(0.68, 0.09, 2350, 0.08);
    }
  }

  private triggerFireTruckHorn(durationSec = 0.65): void {
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    oscA.frequency.setValueAtTime(233, now);
    oscB.frequency.setValueAtTime(293.66, now);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1250, now);
    lp.Q.value = 1.4;

    const g = this.ctx.createGain();
    const holdUntil = Math.max(now + 0.06, now + durationSec - 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.19, now + 0.035);
    g.gain.setValueAtTime(0.19, holdUntil);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    oscA.connect(lp);
    oscB.connect(lp);
    lp.connect(g).connect(this.compressor);

    this.trackOneShot(oscA, [oscA, oscB, lp, g]);
    this.trackOneShot(oscB, []);
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + durationSec + 0.03);
    oscB.stop(now + durationSec + 0.03);
  }

  private triggerBirdChirp(sparse: boolean): void {
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const speciesRoll = Math.random();

    if (speciesRoll < 0.28) {
      // Soft distant wood-dove / owl coo in serene clearing
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const baseCoo = 430 + Math.random() * 55;
      osc.frequency.setValueAtTime(baseCoo, now);
      osc.frequency.exponentialRampToValueAtTime(baseCoo * 0.88, now + 0.34);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(sparse ? 0.014 : 0.02, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc.connect(g).connect(this.compressor);
      this.trackOneShot(osc, [osc, g]);
      osc.start(now);
      osc.stop(now + 0.4);
      return;
    }

    const noteCount = sparse ? 2 : 2 + Math.floor(Math.random() * 3);
    const base =
      speciesRoll < 0.65
        ? 1880 + Math.random() * 520
        : 2550 + Math.random() * 680;

    for (let i = 0; i < noteCount; i++) {
      const start = now + i * (0.095 + Math.random() * 0.055);
      const dur = 0.075 + Math.random() * 0.045;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const noteFreq = base * (1 + (i % 2 === 0 ? 0.04 : 0.24));
      osc.frequency.setValueAtTime(noteFreq, start);
      osc.frequency.exponentialRampToValueAtTime(
        noteFreq * (1.2 + Math.random() * 0.18),
        start + dur * 0.55
      );
      osc.frequency.exponentialRampToValueAtTime(noteFreq * 0.92, start + dur);

      const peak = (sparse ? 0.015 : 0.022) * (1 - i * 0.12);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(peak, start + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(g).connect(this.compressor);
      this.trackOneShot(osc, [osc, g]);
      osc.start(start);
      osc.stop(start + dur + 0.015);
    }
  }

  /** A thick limb tearing: creak, a run of sharp snaps, then the big crack. */
  private triggerLimbCrack(level: number): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const snap = (at: number, dur: number, freq: number, q: number, peak: number) => {
      if (!this.ctx || !this.compressor) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq, now + at);
      bp.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 0.45), now + at + dur);
      bp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * level), now + at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
      src.connect(bp).connect(g).connect(this.compressor);
      this.trackOneShot(src, [src, bp, g]);
      src.start(now + at, Math.random() * 1.2, dur + 0.02);
    };
    snap(0.0, 0.09, 2600, 0.8, 2.2);
    snap(0.0, 0.16, 620, 0.9, 2.4);
    for (let i = 0; i < 7; i++) {
      snap(0.07 + i * 0.062 + Math.random() * 0.03, 0.035 + Math.random() * 0.03, 1500 + Math.random() * 2200, 1.4, 0.7 + i * 0.1);
    }
    snap(0.56, 0.13, 3100, 0.7, 2.8);
    snap(0.56, 0.26, 480, 0.8, 3.0);
  }

  /** The limb hitting the ground: low thump, dull wood knock and falling debris. */
  private triggerLimbThud(level: number): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.3);
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(Math.max(0.001, 1.1 * level), now + 0.008);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    osc.connect(og).connect(this.compressor);
    this.trackOneShot(osc, [osc, og]);
    osc.start(now);
    osc.stop(now + 0.52);

    const layer = (at: number, dur: number, low: number, peak: number) => {
      if (!this.ctx || !this.compressor) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(low, now + at);
      lp.frequency.exponentialRampToValueAtTime(Math.max(90, low * 0.3), now + at + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * level), now + at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
      src.connect(lp).connect(g).connect(this.compressor);
      this.trackOneShot(src, [src, lp, g]);
      src.start(now + at, Math.random(), dur + 0.02);
    };
    layer(0, 0.34, 900, 1.5);
    for (let i = 0; i < 6; i++) {
      layer(0.12 + i * 0.09 + Math.random() * 0.05, 0.05, 2400 + Math.random() * 2600, 0.34 * Math.pow(0.82, i));
    }
  }

  private triggerBirdFlush(): void {
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Rapid startled wing-beat bursts from flushing woodland flock
    if (this.noiseBuffer) {
      for (let i = 0; i < 6; i++) {
        const st = now + i * 0.115;
        const flap = this.ctx.createBufferSource();
        flap.buffer = this.noiseBuffer;
        flap.loop = false;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 680 + (5 - i) * 90;
        bp.Q.value = 1.25;
        const g = this.ctx.createGain();
        const peak = 0.068 * Math.pow(0.84, i);
        g.gain.setValueAtTime(0.0001, st);
        g.gain.linearRampToValueAtTime(peak, st + 0.024);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.095);
        flap.connect(bp).connect(g).connect(this.compressor);
        this.trackOneShot(flap, [flap, bp, g]);
        flap.start(st, Math.random() * 1.4, 0.105);
      }
    }

    // Two brief sharp alarm calls tapering away cleanly
    for (let i = 0; i < 3; i++) {
      const st = now + 0.05 + i * 0.24;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const f = 2950 - i * 210;
      osc.frequency.setValueAtTime(f, st);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, st + 0.11);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.022 * Math.pow(0.76, i), st + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.12);
      osc.connect(g).connect(this.compressor);
      this.trackOneShot(osc, [osc, g]);
      osc.start(st);
      osc.stop(st + 0.13);
    }
  }

  private triggerWildlifeBrush(intensity: number): void {
    if (
      !this.ctx ||
      !this.compressor ||
      !this.noiseBuffer ||
      this.ctx.state !== 'running'
    )
      return;
    const gain = Math.min(0.045, Math.max(0, intensity) * 0.042);
    if (gain <= 0.003) return;
    const now = this.ctx.currentTime;

    const rustle = this.ctx.createBufferSource();
    rustle.buffer = this.noiseBuffer;
    rustle.loop = false;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450 + Math.random() * 550;
    bp.Q.value = 0.95;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    rustle.connect(bp).connect(g).connect(this.compressor);
    this.trackOneShot(rustle, [rustle, bp, g]);
    rustle.start(now, Math.random() * 1.8, 0.26);
  }

  private triggerDoorThud(heavy = false): void {
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Low body thump
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 105 : 142, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 32 : 38, now + 0.15);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(heavy ? 0.24 : 0.16, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc.connect(g).connect(this.compressor);
    this.trackOneShot(osc, [osc, g]);
    osc.start(now);
    osc.stop(now + 0.2);

    // Mechanical latch transient
    if (this.noiseBuffer) {
      const click = this.ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      click.loop = false;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = heavy ? 1350 : 1750;
      filter.Q.value = 1.6;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.linearRampToValueAtTime(heavy ? 0.06 : 0.04, now + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      click.connect(filter).connect(cg).connect(this.compressor);
      this.trackOneShot(click, [click, filter, cg]);
      click.start(now, Math.random() * 1.2, 0.065);
    }
  }

  private triggerFootstep(heavyBoots: boolean, gainScale: number): void {
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    if (gainScale <= 0.02) return;
    const now = this.ctx.currentTime;

    // Soft organic earth thump
    const osc = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavyBoots ? 88 : 108, now);
    osc.frequency.exponentialRampToValueAtTime(heavyBoots ? 36 : 48, now + 0.065);
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(
      (heavyBoots ? 0.055 : 0.032) * gainScale,
      now + 0.01
    );
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(thumpGain).connect(this.compressor);
    this.trackOneShot(osc, [osc, thumpGain]);
    osc.start(now);
    osc.stop(now + 0.085);

    // Grass / forest duff brush burst
    if (this.noiseBuffer) {
      const brush = this.ctx.createBufferSource();
      brush.buffer = this.noiseBuffer;
      brush.loop = false;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value =
        (heavyBoots ? 540 : 760) + (Math.random() - 0.5) * 140;
      filter.Q.value = 1.1;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(
        (heavyBoots ? 0.048 : 0.03) * gainScale,
        now + 0.014
      );
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      brush.connect(filter).connect(bg).connect(this.compressor);
      this.trackOneShot(brush, [brush, filter, bg]);
      brush.start(now, Math.random() * 2.0, 0.1);
    }
  }

  private triggerPicnicClink(gainScale: number): void {
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    if (gainScale <= 0.02) return;
    const now = this.ctx.currentTime;

    const partials = [1180 + Math.random() * 180, 1790 + Math.random() * 240];
    for (let i = 0; i < partials.length; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(partials[i], now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(
        (i === 0 ? 0.016 : 0.011) * gainScale,
        now + 0.006
      );
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(g).connect(this.compressor);
      this.trackOneShot(osc, [osc, g]);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }

  private distAtten(
    camPos: Vector3,
    srcPos: Vector3,
    refDist: number,
    maxDist: number
  ): number {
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
    volume: number,
    cues?: CinematicAudioMotionCues
  ): void {
    if (this.disposed) return;

    // Detect timeline jumps (seek / scrub / replay) regardless of mute state
    if (
      this.lastTSec !== null &&
      (tSec < this.lastTSec - 0.35 || tSec - this.lastTSec > 1.2)
    ) {
      this.resetForSeek(tSec);
    }
    this.lastTSec = tSec;

    if (muted) {
      // Keep edge-trigger and cadence trackers synced while muted so unmuting mid-scene
      // never fires stale queued doors, ignition, or footsteps.
      this.prevSuvDoorsOpen = story.suvDoorsOpenT > 0.35;
      this.prevTruckDoorsOpen = story.truckDoorsOpenT > 0.35;
      this.wasGrassIgnited = story.grassIgnitionActive;
      this.wasBirdFlushed =
        cues?.birdFlushActive ?? (tSec >= 100.5 && tSec <= 106.5);
      this.wasDispatchRadioTriggered = tSec >= 151.8;
      this.wasLiftoffRadioTriggered = tSec >= 156.9;
      this.wasApproachRadioTriggered = tSec >= 160.4;
      this.wasTruckHornTriggered = tSec >= 145.6;
      this.wasTruckArrivalHornTriggered = tSec >= 150.2;
      this.lastBirdTrigger = tSec;
      this.lastFootstepT = tSec;
      this.lastCrewFootstepT = tSec;
      this.lastPicnicClinkT = tSec;
      this.lastBrushRustleT = tSec;
      this.sirenGain?.gain.setTargetAtTime(0, this.ctx?.currentTime ?? 0, 0.04);
      this.radioStaticGain?.gain.setTargetAtTime(0, this.ctx?.currentTime ?? 0, 0.04);
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      return;
    }

    if (!this.ctx) {
      this.ensureInitialized();
    }
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const targetMaster = Math.max(0, Math.min(1, volume)) * 0.84;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.08);
    if (targetMaster <= 0.001) return;

    // ------------------------------------------------------------------
    // a) Forest Ambience & Wildlife
    // ------------------------------------------------------------------
    const peacefulFactor =
      story.sceneNumber <= 2 ? 1.0 : story.sceneNumber === 7 ? 0.55 : 0.25;
    const forestVol = 0.024 + peacefulFactor * 0.052;
    this.forestBedGain?.gain.setTargetAtTime(
      forestVol * (1 - story.handoverFadeOut),
      now,
      0.24
    );

    const cricketShimmer =
      0.7 + 0.3 * Math.sin(tSec * 2.7) * Math.cos(tSec * 1.1);
    const cricketVol =
      (story.sceneNumber <= 2 ? 0.014 : story.sceneNumber === 7 ? 0.007 : 0.0) *
      cricketShimmer *
      (1 - story.handoverFadeOut);
    this.cricketAirGain?.gain.setTargetAtTime(cricketVol, now, 0.28);

    const gustMod =
      0.78 +
      0.22 * (0.5 + 0.5 * Math.sin(tSec * 0.43 + Math.sin(tSec * 0.17) * 0.8));
    const windVol =
      (0.05 + story.windIntensity * 0.22) *
      gustMod *
      (1 - story.handoverFadeOut * 0.7);
    this.windGain?.gain.setTargetAtTime(windVol, now, 0.16);
    this.windFilter?.frequency.setTargetAtTime(
      275 + story.windIntensity * 430 * gustMod,
      now,
      0.18
    );

    const peacefulWildlife =
      (story.sceneNumber <= 2 ||
        story.sceneNumber === 7 ||
        Boolean(cues?.peacefulWildlifeNearby)) &&
      story.grassFireIntensity < 0.08 &&
      story.wildfireScale < 0.08 &&
      (story.sceneNumber <= 3 || story.sceneNumber >= 7);

    if (peacefulWildlife && tSec - this.lastBirdTrigger > this.nextBirdInterval) {
      this.lastBirdTrigger = tSec;
      this.nextBirdInterval =
        (story.sceneNumber === 7 ? 3.8 : 2.1) + Math.random() * 2.1;
      this.triggerBirdChirp(story.sceneNumber === 7);
    }

    const birdFlushingNow =
      cues?.birdFlushActive ?? (tSec >= 100.5 && tSec <= 106.5);
    if (birdFlushingNow && !this.wasBirdFlushed) {
      this.wasBirdFlushed = true;
      this.triggerBirdFlush();
    } else if (!birdFlushingNow && tSec < 100.2 && this.wasBirdFlushed) {
      this.wasBirdFlushed = false;
    }

    const fleeIntensity =
      cues?.wildlifeFleeIntensity ??
      (tSec >= 102.0 && tSec <= 124.0 ? 0.65 : 0.0);
    if (fleeIntensity > 0.12 && tSec - this.lastBrushRustleT >= 0.68) {
      this.lastBrushRustleT = tSec;
      this.triggerWildlifeBrush(fleeIntensity);
    }

    // Warm outdoor air around family picnic
    const picnicVol =
      story.familyAlpha > 0.2 && story.sceneNumber <= 3
        ? 0.028 * story.familyAlpha
        : 0.0;
    this.picnicAmbienceGain?.gain.setTargetAtTime(picnicVol, now, 0.22);

    // ------------------------------------------------------------------
    // b) SUV & Dirt-Track Movement
    // ------------------------------------------------------------------
    const fallbackSuvMoving =
      story.suvVisible &&
      ((story.carArrivalT > 0.005 && story.carArrivalT < 0.99) ||
        (story.carDepartureT > 0.01 && story.carDepartureT < 0.99));
    const suvSpeed = Math.max(
      0,
      cues?.suvSpeedMps ?? (fallbackSuvMoving ? 5.2 : 0)
    );
    const suvSpeedNorm = Math.min(1, suvSpeed / 7.5);
    const suvAtten = this.distAtten(camPos, this.suvVec, 8.0, 75.0);

    const suvEngVol =
      suvSpeed > 0.05
        ? (0.042 + suvSpeedNorm * 0.048) * suvAtten
        : story.suvVisible && story.sceneNumber === 2 && story.carArrivalT >= 0.99 && story.suvDoorsOpenT < 0.1
        ? 0.018 * suvAtten
        : 0.0;
    this.suvEngineGain?.gain.setTargetAtTime(suvEngVol, now, 0.14);
    this.suvEngineOsc?.frequency.setTargetAtTime(
      54 + suvSpeedNorm * 34,
      now,
      0.14
    );

    // Gravel / dirt-track tire crunch strictly scaled by suvSpeedMps (0 when parked)
    const gravelVol = suvSpeed > 0.05 ? suvSpeedNorm * 0.085 * suvAtten : 0.0;
    this.suvTireGain?.gain.setTargetAtTime(gravelVol, now, 0.1);
    this.suvTireFilter?.frequency.setTargetAtTime(
      760 + suvSpeedNorm * 520,
      now,
      0.12
    );

    // Car & Fire Engine Door Thuds
    const suvDoorsNow = story.suvDoorsOpenT > 0.35;
    if (suvDoorsNow !== this.prevSuvDoorsOpen) {
      this.prevSuvDoorsOpen = suvDoorsNow;
      this.triggerDoorThud(false);
    }
    const truckDoorsNow = story.truckDoorsOpenT > 0.35;
    if (truckDoorsNow !== this.prevTruckDoorsOpen) {
      this.prevTruckDoorsOpen = truckDoorsNow;
      this.triggerDoorThud(true);
    }

    // ------------------------------------------------------------------
    // c) Footsteps & Picnic Gear Handling
    // ------------------------------------------------------------------
    const fallbackFamilyWalking =
      story.familyVisible &&
      ((story.setupStageT > 0.02 && story.setupStageT < 0.96) ||
        (story.cleanupStageT > 0.02 && story.cleanupStageT < 0.96) ||
        (story.familyDepartureT > 0.02 && story.familyDepartureT < 0.96))
        ? 2
        : 0;
    const familyWalkingCount = Math.max(
      0,
      cues?.familyWalkingCount ?? fallbackFamilyWalking
    );
    if (familyWalkingCount > 0 && tSec - this.lastFootstepT >= 0.52) {
      this.lastFootstepT = tSec;
      const picnicAtten = this.distAtten(camPos, this.picnicVec, 6.0, 42.0);
      const countScale = Math.min(1.4, 0.78 + familyWalkingCount * 0.18);
      this.triggerFootstep(false, picnicAtten * countScale);
    }

    const fallbackCrewWalking =
      story.groundCrewsActive &&
      ((story.crewAdvanceT > 0.02 && story.crewAdvanceT < 0.96) ||
        (story.crewInspectT > 0.02 && story.crewInspectT < 0.96) ||
        (story.crewBoardT > 0.02 && story.crewBoardT < 0.96))
        ? 2
        : 0;
    const crewWalkingCount = Math.max(
      0,
      cues?.crewWalkingCount ?? fallbackCrewWalking
    );
    if (crewWalkingCount > 0 && tSec - this.lastCrewFootstepT >= 0.44) {
      this.lastCrewFootstepT = tSec;
      const crewAtten = this.distAtten(camPos, this.wildfireVec, 10.0, 62.0);
      const countScale = Math.min(1.4, 0.8 + crewWalkingCount * 0.16);
      this.triggerFootstep(true, crewAtten * countScale);
    }

    const fallbackPicnicHandling =
      story.familyVisible &&
      ((story.setupStageT > 0.12 && story.setupStageT < 0.92) ||
        (story.bbqActiveT > 0.1 && story.bbqActiveT < 0.92) ||
        (story.cleanupStageT > 0.05 && story.cleanupStageT < 0.85));
    const picnicHandling = cues?.picnicHandling ?? fallbackPicnicHandling;
    if (picnicHandling && tSec - this.lastPicnicClinkT >= 1.4) {
      this.lastPicnicClinkT = tSec;
      const picnicAtten = this.distAtten(camPos, this.picnicVec, 5.5, 36.0);
      this.triggerPicnicClink(picnicAtten);
    }

    // ------------------------------------------------------------------
    // d) Fire Progression
    // ------------------------------------------------------------------
    const campAtten = this.distAtten(camPos, this.campVec, 5.5, 48.0);
    const campVol = story.campfireLevel * 0.22 * campAtten;
    this.campfireGain?.gain.setTargetAtTime(campVol, now, 0.14);

    if (story.grassIgnitionActive && !this.wasGrassIgnited) {
      this.wasGrassIgnited = true;
      this.triggerIgnitionTransient();
    } else if (!story.grassIgnitionActive && this.wasGrassIgnited) {
      this.wasGrassIgnited = false;
    }

    const grassAtten = this.distAtten(camPos, this.grassVec, 6.0, 58.0);
    const grassVol = story.grassFireIntensity * 0.44 * grassAtten;
    this.grassFireGain?.gain.setTargetAtTime(grassVol, now, 0.12);
    this.grassFireFilter?.frequency.setTargetAtTime(
      1400 + story.grassFireIntensity * 1100,
      now,
      0.15
    );

    const liveFireNorm = Math.min(
      1,
      useSimulationStore.getState().metrics.activeBurningCount / 220
    );
    const effectiveFire = Math.max(story.wildfireScale, liveFireNorm * 0.9);
    const fireAtten = this.distAtten(camPos, this.wildfireVec, 18.0, 110.0);
    const roarVol = Math.pow(effectiveFire, 0.85) * 0.46 * fireAtten;
    this.wildfireGain?.gain.setTargetAtTime(roarVol, now, 0.18);
    this.wildfireFilter?.frequency.setTargetAtTime(
      480 + effectiveFire * 2900,
      now,
      0.22
    );

    // ------------------------------------------------------------------
    // e) Emergency Response & Aviation
    // ------------------------------------------------------------------
    const fallbackTruckMoving =
      story.truckArrivalT > 0.01 && story.truckArrivalT < 0.98;
    const truckSpeed = Math.max(
      0,
      cues?.truckSpeedMps ?? (fallbackTruckMoving ? 6.4 : 0)
    );
    const truckSpeedNorm = Math.min(1, truckSpeed / 9.0);
    const truckEngineActive =
      truckSpeed > 0.05
        ? 0.065 + truckSpeedNorm * 0.065
        : story.groundCrewsActive
        ? 0.022
        : 0.0;
    this.truckDieselGain?.gain.setTargetAtTime(truckEngineActive, now, 0.16);
    this.truckDieselOsc?.frequency.setTargetAtTime(
      38 + truckSpeedNorm * 20,
      now,
      0.15
    );

    const truckApproaching =
      story.sceneNumber === 6 &&
      tSec >= 143.6 &&
      tSec <= 153.6 &&
      story.truckArrivalT < 0.995;
    const sirenFadeIn = Math.min(1, Math.max(0, (tSec - 143.6) / 1.4));
    const sirenFadeOut =
      tSec > 152.2 ? Math.max(0, 1 - (tSec - 152.2) / 1.4) : 1.0;
    const sirenApproachCurve =
      0.45 + 0.55 * Math.min(1, story.truckArrivalT * 1.25);
    const targetSirenVol = truckApproaching
      ? 0.52 * sirenFadeIn * sirenFadeOut * sirenApproachCurve
      : 0.0;
    this.sirenGain?.gain.setTargetAtTime(
      targetSirenVol,
      now,
      truckApproaching ? 0.12 : 0.18
    );
    if (truckApproaching && !this.loadedLoopsStarted.has('siren')) {
      const martinshornHz =
        Math.floor(tSec * 1.8) % 2 === 0 ? 440 : 587.33;
      this.sirenFallbackOsc?.frequency.setTargetAtTime(
        martinshornHz,
        now,
        0.018
      );
    }
    if (tSec >= 145.6 && tSec < 147.8 && !this.wasTruckHornTriggered) {
      this.wasTruckHornTriggered = true;
      this.triggerFireTruckHorn(0.55);
    }
    if (tSec >= 150.2 && tSec < 152.4 && !this.wasTruckArrivalHornTriggered) {
      this.wasTruckArrivalHornTriggered = true;
      this.triggerFireTruckHorn(0.72);
    }

    // Mountain Station 112 & Helicopter VHF Walkie-Talkie ("Təlsiz") Transmissions
    if (tSec >= 151.8 && tSec < 155.0 && !this.wasDispatchRadioTriggered) {
      this.wasDispatchRadioTriggered = true;
      this.triggerRadioSquelch('dispatch');
    }
    if (
      tSec >= 156.9 &&
      tSec < 159.5 &&
      !this.wasLiftoffRadioTriggered
    ) {
      this.wasLiftoffRadioTriggered = true;
      this.triggerRadioSquelch('liftoff');
    }
    if (tSec >= 160.4 && tSec < 161.9 && !this.wasApproachRadioTriggered) {
      this.wasApproachRadioTriggered = true;
      this.triggerRadioSquelch('approach');
    }

    const radioWindowActive =
      (tSec >= 151.8 && tSec <= 153.6) ||
      (tSec >= 156.9 && tSec <= 159.2) ||
      (tSec >= 160.4 && tSec <= 161.6);
    const radioPulse = radioWindowActive
      ? 0.028 + 0.014 * (0.5 + 0.5 * Math.sin(tSec * 23.0))
      : 0.0;
    this.radioStaticGain?.gain.setTargetAtTime(radioPulse, now, 0.05);

    const heliRpm = Math.max(
      0,
      Math.min(1.25, cues?.heliRotorRPM ?? (story.heliActive ? 1.0 : 0.0))
    );
    const heliAtten = this.distAtten(camPos, heliPos, 22.0, 130.0);
    const emptyDepartureFade =
      story.heliWaterState === 'returning_empty'
        ? Math.max(0.05, 1.0 - Math.max(0, (story.heliFlightT - 0.55) / 0.45))
        : 1.0;
    const approachSwell =
      story.heliWaterState === 'staged'
        ? 0.65
        : story.heliWaterState === 'approaching_full'
        ? 0.8 + 0.42 * Math.min(1, Math.max(0, (tSec - 160.9) / 1.1))
        : 1.0;
    const rotorVol =
      story.heliActive && heliRpm > 0.01
        ? 0.36 * Math.min(1.1, 0.3 + heliRpm * 0.7) * heliAtten * approachSwell * emptyDepartureFade
        : 0.0;
    this.rotorGain?.gain.setTargetAtTime(rotorVol, now, 0.14);
    if (this.rotorSource) {
      this.rotorSource.playbackRate.setTargetAtTime(
        0.58 + heliRpm * 0.44,
        now,
        0.16
      );
    }

    this.tankerGain?.gain.setTargetAtTime(0.34 * (cues?.tankerLevel ?? 0), now, 0.08);
    this.tankerOscs.forEach((osc, i) =>
      osc.frequency.setTargetAtTime([79, 80.6, 158.7][i] * (cues?.tankerDoppler ?? 1), now, 0.06)
    );

    // Falling limbs: sound fires on the exact frame the limb cracks / lands
    const limbFrom = this.lastLimbT;
    this.lastLimbT = tSec;
    if (limbFrom !== null && tSec > limbFrom && tSec - limbFrom < 1.2) {
      for (const limb of LIMBS) {
        this.limbVec.set(limb.x, limb.y, limb.z);
        const atten = this.distAtten(camPos, this.limbVec, 12.0, 90.0);
        if (limb.tCrack > limbFrom && limb.tCrack <= tSec) this.triggerLimbCrack(atten);
        if (limb.tHit > limbFrom && limb.tHit <= tSec) this.triggerLimbThud(atten * 0.8);
        if (limb.tRest > limbFrom && limb.tRest <= tSec) this.triggerLimbThud(atten);
      }
    }

    // River & waterfall, by distance from the camera to the water
    const bank = Math.max(0, distanceToRiverBank(camPos.x, camPos.z));
    const above = Math.max(0, camPos.y - sampleTerrainHeight(camPos.x, camPos.z) - 2);
    const riverNear = Math.max(0, 1 - Math.hypot(bank, above * 0.8) / 40);
    const finale = 1 - Math.min(1, Math.max(0, (tSec - 189) / 5));
    this.riverGain?.gain.setTargetAtTime(0.085 * riverNear * riverNear * finale, now, 0.35);
    const fallsDist = Math.hypot(camPos.x - FALLS_X, camPos.z - FALLS_FRONT_Z);
    const fallsNear = Math.max(0.05, Math.min(1, 1 - (fallsDist - 300) / 900));
    this.fallsGain?.gain.setTargetAtTime(0.3 * fallsNear * fallsNear * finale, now, 0.35);

    // Water Deluge (cuts off cleanly when tank empties) + Ground Hose + Steam
    const tankReleasing =
      story.waterDropT > 0.02 &&
      story.waterDropT < 0.96 &&
      story.bucketFillLevel > 0.01;
    this.delugeGain?.gain.setTargetAtTime(
      Math.max(tankReleasing ? 0.34 : 0.0, 0.5 * (cues?.tankerWater ?? 0)),
      now,
      tankReleasing ? 0.09 : 0.045
    );
    this.hoseGain?.gain.setTargetAtTime(
      story.hoseStreamLevel * 0.24,
      now,
      0.1
    );
    this.steamGain?.gain.setTargetAtTime(
      story.suppressionSteam * 0.18,
      now,
      0.14
    );

    // ------------------------------------------------------------------
    // f) Subtle Cinematic Underscore
    // ------------------------------------------------------------------
    let targetPadVol = 0.0;
    let freqA = 196;
    let freqB = 293.66;
    if (story.sceneNumber <= 2) {
      targetPadVol = 0.028;
      freqA = 196;
      freqB = 293.66;
    } else if (story.sceneNumber === 4 || story.sceneNumber === 5) {
      targetPadVol = 0.04 * Math.max(0.4, story.wildfireScale);
      freqA = 146.83;
      freqB = 220.0;
    } else if (story.sceneNumber === 6) {
      targetPadVol = 0.036;
      freqA = 164.81;
      freqB = 246.94;
    } else if (story.sceneNumber >= 7) {
      targetPadVol = 0.056 * (1 - story.handoverFadeOut);
      freqA = 196;
      freqB = 293.66;
    }
    this.musicOscA?.frequency.setTargetAtTime(freqA, now, 0.45);
    this.musicOscB?.frequency.setTargetAtTime(freqB, now, 0.45);
    this.musicGain?.gain.setTargetAtTime(targetPadVol, now, 0.35);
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

    for (const s of this.activeOneShotSources) {
      try {
        s.onended = null;
        s.stop();
        s.disconnect();
      } catch {}
    }
    this.activeOneShotSources.clear();

    for (const n of this.persistentNodes) {
      try {
        n.disconnect();
      } catch {}
    }
    this.persistentNodes = [];

    this.rotorSource = null;
    this.sirenFallbackOsc = null;
    this.sirenFallbackGain = null;
    this.buffers = {};
    this.loadedLoopsStarted.clear();
    this.noiseBuffer = null;

    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {}
      this.ctx = null;
    }
  }
}
