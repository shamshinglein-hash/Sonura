import {
  DrumLane,
  InstrumentConfig,
  MasteringConfig,
  MixerChannelState,
  StudioProject,
  StudioSettings,
  VoiceFxConfig,
} from '../types/studio';
import { DEFAULT_MASTERING } from '../data/presets';
import {
  ActiveVoiceHandle,
  createDriveCurve,
  createNoiseBuffer,
  createReverbImpulse,
  triggerDrumSynthesis,
  triggerInstrumentNote,
  triggerMetronomeClick,
} from './SynthCore';
import { buildVoiceFxChain, getPitchShiftedBuffer } from './VoiceFxProcessor';

interface ChannelAudioNodes {
  input: GainNode;
  drive: WaveShaperNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  panner: StereoPannerNode;
  fader: GainNode;
  revSend: GainNode;
  delSend: GainNode;
  analyser: AnalyserNode;
  meterBuffer: Uint8Array<ArrayBuffer>;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private reverbImpulse: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private masterHighPass: BiquadFilterNode | null = null;
  private masterLowShelf: BiquadFilterNode | null = null;
  private masterMudCut: BiquadFilterNode | null = null;
  private masterClarityPeak: BiquadFilterNode | null = null;
  private masterAirShelf: BiquadFilterNode | null = null;
  private masterTapeDrive: WaveShaperNode | null = null;
  private masterGlueComp: DynamicsCompressorNode | null = null;
  private masterMakeupGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private masterMeterBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private lastMasterSig = '';

  private reverbNode: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayFilter: BiquadFilterNode | null = null;
  private delayReturn: GainNode | null = null;

  private channelNodes = new Map<string, ChannelAudioNodes>();
  private lastChannelSync = new Map<string, string>();
  private lastBpmSynced = -1;
  private audioBuffers = new Map<string, AudioBuffer>();
  private activeLiveVoices = new Map<number, ActiveVoiceHandle>();
  private activeScheduledVoices: { handle: ActiveVoiceHandle; endAt: number }[] = [];
  private activeSongAudioSources = new Set<{ src: AudioBufferSourceNode; gain: GainNode }>();
  private previewSource: AudioBufferSourceNode | null = null;
  private pendingUiTimers = new Set<number>();
  private micMonitorSource: MediaStreamAudioSourceNode | null = null;
  private micMonitorGain: GainNode | null = null;
  private masterAirGuard: BiquadFilterNode | null = null;
  private masterSafetyClipper: WaveShaperNode | null = null;
  private lastLatencyHint: AudioContextLatencyCategory = 'balanced';

  // Transport scheduler state
  private isPlaying = false;
  private schedulerTimer: number | null = null;
  private nextTickTime = 0;
  private current16thIndex = 0; // global 16th-note counter from 0
  private projectRef: StudioProject | null = null;
  private settingsRef: StudioSettings | null = null;
  private onTickCallback: ((beat: number, step: number, bar: number) => void) | null = null;
  private scheduledAudioClipTriggers = new Set<string>();
  private audioUnlocked = false;
  private unlockListenersBound = false;
  private pendingReleaseKeys = new Set<number>();

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindGestureUnlock();
    }
  }

  private bindGestureUnlock(): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;
    const onGesture = () => {
      this.unlockAudio();
      if (this.ctx && this.ctx.state === 'running' && this.audioUnlocked) {
        window.removeEventListener('pointerdown', onGesture, true);
        window.removeEventListener('pointerup', onGesture, true);
        window.removeEventListener('touchstart', onGesture, true);
        window.removeEventListener('touchend', onGesture, true);
        window.removeEventListener('click', onGesture, true);
        window.removeEventListener('keydown', onGesture, true);
        this.unlockListenersBound = false;
      }
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('pointerup', onGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
    window.addEventListener('touchend', onGesture, { capture: true, passive: true });
    window.addEventListener('click', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  }

  private playSilentUnlockBuffer(ctx: AudioContext): void {
    try {
      const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
      src.onended = () => {
        try {
          src.disconnect();
        } catch {
          // ignore
        }
      };
      if (ctx.state === 'running') {
        this.audioUnlocked = true;
      }
    } catch {
      // ignore
    }
  }

  public unlockAudio(): Promise<void> {
    try {
      const ctx = this.ensureContext(this.settingsRef?.audioLatencyMode || 'balanced');
      if (ctx.state === 'running') {
        if (!this.audioUnlocked) {
          this.playSilentUnlockBuffer(ctx);
        }
        return Promise.resolve();
      }
      return ctx
        .resume()
        .then(() => {
          this.playSilentUnlockBuffer(ctx);
        })
        .catch(() => {
          // Ignore if browser blocks resume prior to valid user gesture
        });
    } catch {
      return Promise.resolve();
    }
  }

  public ensureContext(latencyHint: AudioContextLatencyCategory = this.settingsRef?.audioLatencyMode || 'balanced'): AudioContext {
    if (this.ctx && this.ctx.state !== 'closed' && this.lastLatencyHint !== latencyHint && !this.isPlaying && this.activeLiveVoices.size === 0 && !this.micMonitorSource) {
      const oldCtx = this.ctx;
      this.ctx = null;
      void oldCtx.close().catch(() => {});
    }
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.lastLatencyHint = latencyHint;
      try {
        this.ctx = new AudioCtx({ latencyHint });
      } catch {
        this.ctx = new AudioCtx();
      }
      this.channelNodes.clear();
      this.lastChannelSync.clear();
      this.lastMasterSig = '';
      this.lastBpmSynced = -1;
      this.audioUnlocked = false;
      this.setupMasterGraph();
    }
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
      this.bindGestureUnlock();
    }
    return this.ctx;
  }

  public getContext(): AudioContext {
    return this.ensureContext();
  }

  public getAudioBuffersMap(): Map<string, AudioBuffer> {
    return this.audioBuffers;
  }

  public setAudioBuffer(assetId: string, buffer: AudioBuffer): void {
    this.audioBuffers.set(assetId, buffer);
  }

  public getAudioBuffer(assetId: string): AudioBuffer | undefined {
    return this.audioBuffers.get(assetId);
  }

  public async loadAudioBlobIntoCache(assetId: string, blob: Blob): Promise<AudioBuffer> {
    const existing = this.audioBuffers.get(assetId);
    if (existing) return existing;
    const ctx = this.ensureContext();
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    this.audioBuffers.set(assetId, buf);
    return buf;
  }

  public pruneAudioBuffers(keepAssetIds: Set<string>): void {
    for (const key of this.audioBuffers.keys()) {
      if (!keepAssetIds.has(key)) {
        this.audioBuffers.delete(key);
      }
    }
  }

  private setupMasterGraph(): void {
    if (!this.ctx) return;
    this.noiseBuffer = createNoiseBuffer(this.ctx, 2.0);
    const t = this.ctx.currentTime;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.86, t);

    // Master Clarity & Mastering Chain: rumble HP -> Low Warmth -> Mud Cut -> Clarity Peak -> Air Shelf -> Tape Drive -> Glue Comp -> Makeup -> Ceiling Limiter
    this.masterHighPass = this.ctx.createBiquadFilter();
    this.masterHighPass.type = 'highpass';
    this.masterHighPass.frequency.setValueAtTime(28, t);
    this.masterHighPass.Q.setValueAtTime(0.7, t);

    this.masterLowShelf = this.ctx.createBiquadFilter();
    this.masterLowShelf.type = 'lowshelf';
    this.masterLowShelf.frequency.setValueAtTime(85, t);
    this.masterLowShelf.gain.setValueAtTime(DEFAULT_MASTERING.lowBoostDb, t);

    this.masterMudCut = this.ctx.createBiquadFilter();
    this.masterMudCut.type = 'peaking';
    this.masterMudCut.frequency.setValueAtTime(270, t);
    this.masterMudCut.Q.setValueAtTime(0.9, t);
    this.masterMudCut.gain.setValueAtTime(-1.5, t);

    this.masterClarityPeak = this.ctx.createBiquadFilter();
    this.masterClarityPeak.type = 'peaking';
    this.masterClarityPeak.frequency.setValueAtTime(3200, t);
    this.masterClarityPeak.Q.setValueAtTime(0.85, t);
    this.masterClarityPeak.gain.setValueAtTime(DEFAULT_MASTERING.clarityDb, t);

    this.masterAirShelf = this.ctx.createBiquadFilter();
    this.masterAirShelf.type = 'highshelf';
    this.masterAirShelf.frequency.setValueAtTime(8800, t);
    this.masterAirShelf.gain.setValueAtTime(DEFAULT_MASTERING.airDb, t);

    this.masterTapeDrive = this.ctx.createWaveShaper();
    this.masterTapeDrive.curve = createDriveCurve(DEFAULT_MASTERING.warmthDrive);
    this.masterTapeDrive.oversample = DEFAULT_MASTERING.warmthDrive > 0.02 ? '2x' : 'none';

    this.masterGlueComp = this.ctx.createDynamicsCompressor();
    this.masterGlueComp.threshold.setValueAtTime(DEFAULT_MASTERING.compThreshold, t);
    this.masterGlueComp.knee.setValueAtTime(8, t);
    this.masterGlueComp.ratio.setValueAtTime(DEFAULT_MASTERING.compRatio, t);
    this.masterGlueComp.attack.setValueAtTime(0.012, t);
    this.masterGlueComp.release.setValueAtTime(0.18, t);

    this.masterMakeupGain = this.ctx.createGain();
    this.masterMakeupGain.gain.setValueAtTime(DEFAULT_MASTERING.makeupGain, t);

    this.masterAirGuard = this.ctx.createBiquadFilter();
    this.masterAirGuard.type = 'lowpass';
    this.masterAirGuard.frequency.setValueAtTime(17500, t);
    this.masterAirGuard.Q.setValueAtTime(0.7, t);

    this.masterLimiter = this.ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.setValueAtTime(DEFAULT_MASTERING.limiterCeilingDb, t);
    this.masterLimiter.knee.setValueAtTime(1.5, t);
    this.masterLimiter.ratio.setValueAtTime(18, t);
    this.masterLimiter.attack.setValueAtTime(0.001, t);
    this.masterLimiter.release.setValueAtTime(0.085, t);

    // Zero-overshoot safety soft-clipper so no transient ever exceeds +/-0.98 at OS mixer
    this.masterSafetyClipper = this.ctx.createWaveShaper();
    const safetySamples = 1024;
    const safetyCurve = new Float32Array(new ArrayBuffer(safetySamples * 4));
    const safetyNorm = Math.tanh(1.15);
    for (let i = 0; i < safetySamples; i++) {
      const x = (i * 2) / (safetySamples - 1) - 1;
      safetyCurve[i] = (Math.tanh(x * 1.15) / safetyNorm) * 0.98;
    }
    this.masterSafetyClipper.curve = safetyCurve;

    this.masterAnalyser = this.ctx.createAnalyser();
    this.masterAnalyser.fftSize = 256;
    this.masterAnalyser.smoothingTimeConstant = 0.72;
    this.masterMeterBuffer = new Uint8Array(new ArrayBuffer(this.masterAnalyser.frequencyBinCount));

    this.masterGain.connect(this.masterHighPass);
    this.masterHighPass.connect(this.masterLowShelf);
    this.masterLowShelf.connect(this.masterMudCut);
    this.masterMudCut.connect(this.masterClarityPeak);
    this.masterClarityPeak.connect(this.masterAirShelf);
    this.masterAirShelf.connect(this.masterTapeDrive);
    this.masterTapeDrive.connect(this.masterGlueComp);
    this.masterGlueComp.connect(this.masterMakeupGain);
    this.masterMakeupGain.connect(this.masterAirGuard);
    this.masterAirGuard.connect(this.masterLimiter);
    this.masterLimiter.connect(this.masterSafetyClipper);
    this.masterSafetyClipper.connect(this.masterAnalyser);
    this.masterAnalyser.connect(this.ctx.destination);

    // Global Reverb Bus (clean damped hall sized for smooth mobile CPU usage)
    this.reverbImpulse = createReverbImpulse(this.ctx, 1.15, 3.1);
    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = this.reverbImpulse;
    this.reverbReturn = this.ctx.createGain();
    this.reverbReturn.gain.setValueAtTime(0.4, t);
    this.reverbNode.connect(this.reverbReturn);
    this.reverbReturn.connect(this.masterGain);

    // Global Delay Bus
    this.delayNode = this.ctx.createDelay(2.0);
    this.delayNode.delayTime.setValueAtTime(0.35, t);
    this.delayFeedback = this.ctx.createGain();
    this.delayFeedback.gain.setValueAtTime(0.32, t);
    this.delayFilter = this.ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.setValueAtTime(2900, t);
    this.delayReturn = this.ctx.createGain();
    this.delayReturn.gain.setValueAtTime(0.36, t);

    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(this.delayReturn);
    this.delayReturn.connect(this.masterGain);
  }

  public syncMastering(mastering?: MasteringConfig): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterLowShelf || !this.masterClarityPeak || !this.masterAirShelf || !this.masterTapeDrive || !this.masterGlueComp || !this.masterMakeupGain || !this.masterLimiter) {
      return;
    }
    const cfg = mastering || DEFAULT_MASTERING;
    const active = cfg.enabled;
    const sig = `${active ? 1 : 0}:${cfg.lowBoostDb.toFixed(1)}:${cfg.clarityDb.toFixed(1)}:${cfg.airDb.toFixed(1)}:${cfg.warmthDrive.toFixed(2)}:${cfg.compThreshold.toFixed(1)}:${cfg.compRatio.toFixed(1)}:${cfg.makeupGain.toFixed(2)}:${cfg.limiterCeilingDb.toFixed(1)}`;
    if (this.lastMasterSig === sig) return;
    this.lastMasterSig = sig;

    const now = ctx.currentTime;
    this.masterLowShelf.gain.setTargetAtTime(active ? cfg.lowBoostDb : 0, now, 0.02);
    this.masterClarityPeak.gain.setTargetAtTime(active ? cfg.clarityDb : 0, now, 0.02);
    this.masterAirShelf.gain.setTargetAtTime(active ? cfg.airDb : 0, now, 0.02);
    this.masterTapeDrive.curve = createDriveCurve(active ? cfg.warmthDrive : 0);
    this.masterTapeDrive.oversample = active && cfg.warmthDrive > 0.02 ? '2x' : 'none';
    this.masterGlueComp.threshold.setTargetAtTime(active ? cfg.compThreshold : 0, now, 0.02);
    this.masterGlueComp.ratio.setTargetAtTime(active ? cfg.compRatio : 1.0, now, 0.02);
    this.masterMakeupGain.gain.setTargetAtTime(active ? cfg.makeupGain : 1.0, now, 0.02);
    this.masterLimiter.threshold.setTargetAtTime(active ? cfg.limiterCeilingDb : -1.0, now, 0.02);
  }

  public syncMixer(channels: MixerChannelState[], bpm: number): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const masterState = channels.find((c) => c.isMaster);
    if (this.masterGain && masterState) {
      const mSig = `${masterState.muted ? 1 : 0}:${masterState.volume.toFixed(3)}`;
      if (this.lastChannelSync.get('master') !== mSig) {
        this.lastChannelSync.set('master', mSig);
        this.masterGain.gain.setTargetAtTime(
          masterState.muted ? 0 : masterState.volume,
          now,
          0.015
        );
      }
    }

    if (this.delayNode && this.lastBpmSynced !== bpm) {
      this.lastBpmSynced = bpm;
      const secPerBeat = 60 / Math.max(40, bpm);
      this.delayNode.delayTime.setTargetAtTime(Math.min(1.5, secPerBeat * 0.75), now, 0.03);
    }

    const anySolo = channels.some((c) => !c.isMaster && c.solo);

    for (const ch of channels) {
      if (ch.isMaster) continue;
      let nodes = this.channelNodes.get(ch.id);
      if (!nodes) {
        nodes = this.createChannelNodes(ctx);
        this.channelNodes.set(ch.id, nodes);
        this.lastChannelSync.delete(ch.id);
      }

      const isAudible = !ch.muted && (!anySolo || ch.solo);
      const sig = `${isAudible ? 1 : 0}:${ch.volume.toFixed(2)}:${ch.pan.toFixed(2)}:${ch.eqLow.toFixed(1)}:${ch.eqMid.toFixed(1)}:${ch.eqHigh.toFixed(1)}:${ch.reverbSend.toFixed(2)}:${ch.delaySend.toFixed(2)}:${ch.drive.toFixed(2)}`;
      if (this.lastChannelSync.get(ch.id) === sig) continue;
      this.lastChannelSync.set(ch.id, sig);

      nodes.fader.gain.setTargetAtTime(isAudible ? ch.volume : 0, now, 0.015);
      nodes.panner.pan.setTargetAtTime(ch.pan, now, 0.015);
      nodes.eqLow.gain.setTargetAtTime(ch.eqLow, now, 0.02);
      nodes.eqMid.gain.setTargetAtTime(ch.eqMid, now, 0.02);
      nodes.eqHigh.gain.setTargetAtTime(ch.eqHigh, now, 0.02);
      nodes.revSend.gain.setTargetAtTime(isAudible ? ch.reverbSend : 0, now, 0.02);
      nodes.delSend.gain.setTargetAtTime(isAudible ? ch.delaySend : 0, now, 0.02);
      nodes.drive.curve = createDriveCurve(ch.drive);
    }
  }

  private createChannelNodes(ctx: AudioContext): ChannelAudioNodes {
    const input = ctx.createGain();
    const drive = ctx.createWaveShaper();
    drive.curve = createDriveCurve(0);

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.setValueAtTime(110, ctx.currentTime);

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.setValueAtTime(1100, ctx.currentTime);
    eqMid.Q.setValueAtTime(1.0, ctx.currentTime);

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.setValueAtTime(7500, ctx.currentTime);

    const panner = ctx.createStereoPanner();
    const fader = ctx.createGain();
    const revSend = ctx.createGain();
    const delSend = ctx.createGain();

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;
    const meterBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    input.connect(drive);
    drive.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(panner);
    panner.connect(fader);
    fader.connect(analyser);

    if (this.masterGain) analyser.connect(this.masterGain);
    if (this.reverbNode) {
      fader.connect(revSend);
      revSend.connect(this.reverbNode);
    }
    if (this.delayNode) {
      fader.connect(delSend);
      delSend.connect(this.delayNode);
    }

    return {
      input,
      drive,
      eqLow,
      eqMid,
      eqHigh,
      panner,
      fader,
      revSend,
      delSend,
      analyser,
      meterBuffer,
    };
  }

  private getDestinationNode(channelId: string): AudioNode {
    const nodes = this.channelNodes.get(channelId);
    if (nodes) return nodes.input;
    if (this.masterGain) return this.masterGain;
    return this.ensureContext().destination;
  }

  public getChannelPeakLevel(channelId: string): number {
    if (!this.ctx || this.ctx.state !== 'running') return 0;
    let analyser: AnalyserNode | null = null;
    let buf: Uint8Array<ArrayBuffer> | null = null;
    if (channelId === 'master') {
      analyser = this.masterAnalyser;
      buf = this.masterMeterBuffer;
    } else {
      const ch = this.channelNodes.get(channelId);
      if (ch) {
        analyser = ch.analyser;
        buf = ch.meterBuffer;
      }
    }
    if (!analyser || !buf) return 0;
    analyser.getByteTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) {
      const val = Math.abs((buf[i] - 128) / 128);
      if (val > peak) peak = val;
    }
    return Math.min(1, peak * 1.45);
  }

  public auditionDrum(lane: DrumLane): void {
    const ctx = this.ensureContext(this.settingsRef?.audioLatencyMode || 'balanced');
    const fire = () => {
      if (!this.noiseBuffer) this.noiseBuffer = createNoiseBuffer(ctx, 2.0);
      if (this.projectRef) {
        this.syncMixer(this.projectRef.mixerChannels, this.projectRef.bpm);
      }
      triggerDrumSynthesis(
        ctx,
        this.getDestinationNode('ch_drums'),
        lane.id,
        ctx.currentTime + 0.005,
        lane.volume,
        lane.pitch,
        lane.decay,
        this.noiseBuffer
      );
    };

    if (ctx.state === 'running') {
      fire();
    } else {
      void this.unlockAudio().then(fire);
    }
  }

  public auditionNoteOn(inst: InstrumentConfig, pitchMidi: number, velocity = 0.85): void {
    this.pendingReleaseKeys.delete(pitchMidi);
    const ctx = this.ensureContext(this.settingsRef?.audioLatencyMode || 'balanced');
    const fire = () => {
      const releasedEarly = this.pendingReleaseKeys.has(pitchMidi);
      this.pendingReleaseKeys.delete(pitchMidi);
      if (!this.noiseBuffer) this.noiseBuffer = createNoiseBuffer(ctx, 2.0);
      if (this.projectRef) {
        this.syncMixer(this.projectRef.mixerChannels, this.projectRef.bpm);
      }
      this.auditionNoteOff(pitchMidi);

      // Cap live polyphony to 8 voices on low-RAM mobile devices
      if (this.activeLiveVoices.size >= 8) {
        const oldestKey = this.activeLiveVoices.keys().next().value;
        if (oldestKey !== undefined) this.auditionNoteOff(oldestKey);
      }

      const handle = triggerInstrumentNote(
        ctx,
        this.getDestinationNode(inst.mixerChannelId),
        inst,
        pitchMidi,
        ctx.currentTime + 0.004,
        releasedEarly ? 0.16 : null,
        velocity,
        this.noiseBuffer
      );
      if (!releasedEarly) {
        this.activeLiveVoices.set(pitchMidi, handle);
      }
    };

    if (ctx.state === 'running') {
      fire();
    } else {
      void this.unlockAudio().then(fire);
    }
  }

  public auditionNoteOff(pitchMidi: number): void {
    const handle = this.activeLiveVoices.get(pitchMidi);
    if (handle && this.ctx) {
      handle.stop(this.ctx.currentTime + 0.004);
      this.activeLiveVoices.delete(pitchMidi);
    } else {
      this.pendingReleaseKeys.add(pitchMidi);
    }
  }

  public stopAllLiveVoices(): void {
    this.pendingReleaseKeys.clear();
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.004;
    this.activeLiveVoices.forEach((handle) => handle.stop(t));
    this.activeLiveVoices.clear();
    this.activeScheduledVoices.forEach((v) => v.handle.stop(t));
    this.activeScheduledVoices = [];
  }

  public auditionOneShotNote(inst: InstrumentConfig, pitchMidi: number, durationSec = 0.28, velocity = 0.85): void {
    const ctx = this.ensureContext(this.settingsRef?.audioLatencyMode || 'balanced');
    const fire = () => {
      if (!this.noiseBuffer) this.noiseBuffer = createNoiseBuffer(ctx, 2.0);
      if (this.projectRef) {
        this.syncMixer(this.projectRef.mixerChannels, this.projectRef.bpm);
      }
      triggerInstrumentNote(
        ctx,
        this.getDestinationNode(inst.mixerChannelId),
        inst,
        pitchMidi,
        ctx.currentTime + 0.004,
        durationSec,
        velocity,
        this.noiseBuffer
      );
    };

    if (ctx.state === 'running') {
      fire();
    } else {
      void this.unlockAudio().then(fire);
    }
  }

  public auditionChord(
    inst: InstrumentConfig,
    pitches: number[],
    strumSec = 0.032,
    durationSec = 0.85,
    velocity = 0.8
  ): void {
    const ctx = this.ensureContext(this.settingsRef?.audioLatencyMode || 'balanced');
    const fire = () => {
      if (!this.noiseBuffer) this.noiseBuffer = createNoiseBuffer(ctx, 2.0);
      if (this.projectRef) {
        this.syncMixer(this.projectRef.mixerChannels, this.projectRef.bpm);
        this.syncMastering(this.projectRef.mastering);
      }
      const baseTime = ctx.currentTime + 0.006;
      const polyAtten = Math.max(0.55, 1 / Math.sqrt(Math.max(1, pitches.length) * 0.55));
      pitches.forEach((pitch, idx) => {
        const offset = idx * strumSec;
        triggerInstrumentNote(
          ctx,
          this.getDestinationNode(inst.mixerChannelId),
          inst,
          pitch,
          baseTime + offset,
          Math.max(0.18, durationSec - offset * 0.5),
          velocity * polyAtten,
          this.noiseBuffer!
        );
      });
    };

    if (ctx.state === 'running') {
      fire();
    } else {
      void this.unlockAudio().then(fire);
    }
  }

  public stopPreviewAudioClip(): void {
    if (this.previewSource) {
      try {
        this.previewSource.stop();
      } catch {
        // already stopped
      }
      this.previewSource = null;
    }
  }

  public previewAudioClipWithVoiceFx(
    assetId: string,
    fx?: VoiceFxConfig,
    trimStartSec = 0,
    trimEndSec?: number,
    clipGain = 1.0,
    onEnded?: () => void
  ): void {
    this.stopPreviewAudioClip();
    const rawBuf = this.audioBuffers.get(assetId);
    if (!rawBuf) return;
    const ctx = this.ensureContext(this.settingsRef?.audioLatencyMode || 'balanced');

    const startPreview = () => {
      if (!this.reverbImpulse) this.reverbImpulse = createReverbImpulse(ctx, 1.15, 3.1);
      if (this.projectRef) {
        this.syncMixer(this.projectRef.mixerChannels, this.projectRef.bpm);
      }

      const processedBuf =
        fx && Math.abs(fx.pitchSemitones) >= 0.1
          ? getPitchShiftedBuffer(ctx, rawBuf, fx.pitchSemitones)
          : rawBuf;

      const src = ctx.createBufferSource();
      src.buffer = processedBuf;
      const safeStart = Math.max(0, Math.min(processedBuf.duration - 0.05, trimStartSec));
      const endSec = trimEndSec ?? processedBuf.duration;
      const playDur = Math.max(0.05, Math.min(processedBuf.duration - safeStart, endSec - safeStart));

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(clipGain, ctx.currentTime);

      const dest = this.getDestinationNode('ch_audio');
      if (fx && this.reverbImpulse) {
        src.connect(gain);
        buildVoiceFxChain(
          ctx,
          gain,
          dest,
          fx,
          ctx.currentTime,
          playDur,
          this.reverbImpulse,
          this.reverbNode ?? undefined
        );
      } else {
        src.connect(gain);
        gain.connect(dest);
      }

      src.start(ctx.currentTime + 0.015, safeStart, playDur);
      this.previewSource = src;
      src.onended = () => {
        if (this.previewSource === src) this.previewSource = null;
        try {
          src.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
        if (onEnded) onEnded();
      };
    };

    if (ctx.state === 'running') {
      startPreview();
    } else {
      void this.unlockAudio().then(startPreview);
    }
  }

  public startMicMonitorWithFx(stream: MediaStream, fx: VoiceFxConfig): void {
    this.stopMicMonitor();
    const ctx = this.ensureContext(this.settingsRef?.audioLatencyMode || 'interactive');
    if (!this.reverbImpulse) this.reverbImpulse = createReverbImpulse(ctx, 1.6, 2.8);

    const src = ctx.createMediaStreamSource(stream);
    const monGain = ctx.createGain();
    monGain.gain.setValueAtTime(0.75, ctx.currentTime);
    src.connect(monGain);

    const dest = this.getDestinationNode('ch_audio');
    buildVoiceFxChain(
      ctx,
      monGain,
      dest,
      fx,
      ctx.currentTime,
      180,
      this.reverbImpulse,
      this.reverbNode ?? undefined
    );

    this.micMonitorSource = src;
    this.micMonitorGain = monGain;
  }

  public stopMicMonitor(): void {
    if (this.micMonitorSource) {
      try {
        this.micMonitorSource.disconnect();
      } catch {
        // ignore
      }
      this.micMonitorSource = null;
    }
    if (this.micMonitorGain) {
      try {
        this.micMonitorGain.disconnect();
      } catch {
        // ignore
      }
      this.micMonitorGain = null;
    }
  }

  public updateProjectSnapshot(project: StudioProject, settings: StudioSettings): void {
    this.projectRef = project;
    this.settingsRef = settings;
    if (this.ctx) {
      this.syncMixer(project.mixerChannels, project.bpm);
      this.syncMastering(project.mastering);
    }
  }

  private clearPendingUiTimers(): void {
    this.pendingUiTimers.forEach((id) => window.clearTimeout(id));
    this.pendingUiTimers.clear();
  }

  private trackScheduledVoice(handle: ActiveVoiceHandle, noteTime: number, durSec: number, releaseSec: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Prune expired voices
    while (this.activeScheduledVoices.length > 0 && this.activeScheduledVoices[0].endAt <= now) {
      this.activeScheduledVoices.shift();
    }
    // Cap concurrent scheduled synth voices at 18 so mobile audio threads never stutter on chord runs
    while (this.activeScheduledVoices.length >= 18) {
      const oldest = this.activeScheduledVoices.shift();
      oldest?.handle.stop(Math.max(now, noteTime - 0.004));
    }
    this.activeScheduledVoices.push({
      handle,
      endAt: noteTime + durSec + releaseSec + 0.05,
    });
  }

  public startPlayback(
    project: StudioProject,
    settings: StudioSettings,
    from16thStep = 0,
    onTick: (beat: number, step: number, bar: number) => void
  ): void {
    const ctx = this.ensureContext(settings.audioLatencyMode);
    if (!this.noiseBuffer) this.noiseBuffer = createNoiseBuffer(ctx, 2.0);
    this.projectRef = project;
    this.settingsRef = settings;
    this.onTickCallback = onTick;
    this.syncMixer(project.mixerChannels, project.bpm);
    this.syncMastering(project.mastering);

    // Pre-warm any pitch-shifted vocal/audio buffers so scheduler never blocks mid-song
    if (project.playbackMode === 'song') {
      for (const clip of project.clips) {
        if (clip.kind === 'audio' && clip.voiceFx && Math.abs(clip.voiceFx.pitchSemitones) >= 0.1) {
          const rawBuf = this.audioBuffers.get(clip.sourceId);
          if (rawBuf) {
            getPitchShiftedBuffer(ctx, rawBuf, clip.voiceFx.pitchSemitones);
          }
        }
      }
    }

    this.clearPendingUiTimers();
    this.stopAudioClipSources();
    {
      const stopT = ctx.currentTime + 0.004;
      this.activeScheduledVoices.forEach((v) => v.handle.stop(stopT));
      this.activeScheduledVoices = [];
    }
    this.scheduledAudioClipTriggers.clear();
    this.isPlaying = true;
    this.current16thIndex = Math.max(0, from16thStep);

    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }

    const startScheduler = () => {
      if (!this.isPlaying || !this.ctx) return;
      this.nextTickTime = this.ctx.currentTime + 0.032;
      this.schedulerLoop();
      if (this.schedulerTimer !== null) {
        window.clearInterval(this.schedulerTimer);
      }
      this.schedulerTimer = window.setInterval(() => this.schedulerLoop(), 24);
    };

    if (ctx.state === 'running') {
      void this.unlockAudio();
      startScheduler();
    } else {
      let begun = false;
      const beginOnce = () => {
        if (begun || !this.isPlaying) return;
        begun = true;
        startScheduler();
      };
      void this.unlockAudio().then(beginOnce);
      // Fallback timer in case resume promise takes longer; schedulerLoop pauses until ctx.state === 'running'
      window.setTimeout(beginOnce, 120);
    }
  }

  public pausePlayback(): void {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.clearPendingUiTimers();
    this.stopAudioClipSources();
    if (this.ctx) {
      const t = this.ctx.currentTime + 0.004;
      this.activeScheduledVoices.forEach((v) => v.handle.stop(t));
    }
    this.activeScheduledVoices = [];
  }

  public stopPlayback(): void {
    this.pausePlayback();
    this.stopAllLiveVoices();
    this.current16thIndex = 0;
    this.scheduledAudioClipTriggers.clear();
  }

  private stopAudioClipSources(): void {
    const now = this.ctx?.currentTime ?? 0;
    this.activeSongAudioSources.forEach(({ src, gain }) => {
      try {
        if (this.ctx) {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setTargetAtTime(0.0001, now, 0.004);
          src.stop(now + 0.018);
        } else {
          src.stop();
        }
      } catch {
        // already stopped
      }
    });
    this.activeSongAudioSources.clear();
  }

  private schedulerLoop(): void {
    if (!this.isPlaying || !this.ctx || !this.projectRef || !this.settingsRef) return;

    // Wait until AudioContext clock is actively running so UI playhead & audio never drift or run silent
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
      return;
    }

    const project = this.projectRef;
    const settings = this.settingsRef;
    const scheduleAheadSec =
      settings.audioLatencyMode === 'playback'
        ? 0.42
        : settings.audioLatencyMode === 'balanced'
          ? 0.34
          : 0.24;
    const secPerBeat = 60 / Math.max(40, project.bpm);
    const secPer16th = secPerBeat / 4;
    const beatsPerBar = project.timeSignatureNumerator || 4;
    const stepsPerBar = beatsPerBar * 4;

    // Cleanly realign clock without clumping multiple delayed steps at identical timestamps
    if (this.nextTickTime < this.ctx.currentTime + 0.004) {
      this.nextTickTime = this.ctx.currentTime + 0.018;
    }

    while (this.nextTickTime < this.ctx.currentTime + scheduleAheadSec) {
      const safeTime = this.nextTickTime;
      try {
        this.scheduleStep(
          this.current16thIndex,
          safeTime,
          project,
          settings,
          secPerBeat,
          secPer16th,
          stepsPerBar
        );
      } catch (err) {
        console.error('Scheduler step error:', err);
      }

      const stepInBar = this.current16thIndex % 16;
      const currentBeat = this.current16thIndex / 4;
      const currentBar = Math.floor(this.current16thIndex / stepsPerBar) + 1;

      const uiDelayMs = Math.max(0, (safeTime - this.ctx.currentTime) * 1000);
      const cb = this.onTickCallback;
      if (cb) {
        const tid = window.setTimeout(() => {
          this.pendingUiTimers.delete(tid);
          if (this.isPlaying) {
            cb(currentBeat, stepInBar, currentBar);
          }
        }, uiDelayMs);
        this.pendingUiTimers.add(tid);
      }

      // Advance step and handle looping
      this.nextTickTime += secPer16th;
      this.current16thIndex += 1;

      if (project.playbackMode === 'pattern') {
        const activeMidi = project.midiPatterns.find((p) => p.id === project.activeMidiPatternId);
        const patternSteps = Math.max(16, (activeMidi?.lengthBeats || 4) * 4);
        if (this.current16thIndex >= patternSteps) {
          this.current16thIndex = 0;
        }
      } else {
        const loopEndSteps = Math.max(16, Math.round(project.loopEndBar * stepsPerBar));
        const loopStartSteps = Math.max(0, Math.round(project.loopStartBar * stepsPerBar));
        const totalSteps = Math.max(16, Math.round(project.totalBars * stepsPerBar));

        if (project.loopEnabled && this.current16thIndex >= loopEndSteps) {
          this.current16thIndex = loopStartSteps;
          this.scheduledAudioClipTriggers.clear();
        } else if (this.current16thIndex >= totalSteps) {
          this.current16thIndex = 0;
          this.scheduledAudioClipTriggers.clear();
        }
      }
    }
  }

  private scheduleStep(
    globalStep: number,
    time: number,
    project: StudioProject,
    settings: StudioSettings,
    secPerBeat: number,
    secPer16th: number,
    stepsPerBar: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;

    // Metronome on quarter notes
    if (settings.metronomeEnabled && globalStep % 4 === 0) {
      const isDownbeat = globalStep % stepsPerBar === 0;
      triggerMetronomeClick(
        this.ctx,
        this.masterGain || this.ctx.destination,
        time,
        isDownbeat,
        settings.metronomeVolume
      );
    }

    if (project.playbackMode === 'pattern') {
      // 1. Active Drum Pattern
      const dp = project.drumPatterns.find((p) => p.id === project.activeDrumPatternId);
      if (dp) {
        const stepIdx = globalStep % 16;
        const swingOffset = stepIdx % 2 === 1 ? dp.swing * secPer16th : 0;
        const anyLaneSolo = dp.lanes.some((l) => l.solo);
        for (const lane of dp.lanes) {
          const laneAudible = !lane.muted && (!anyLaneSolo || lane.solo);
          if (!laneAudible) continue;
          const step = lane.steps[stepIdx];
          if (step?.active) {
            triggerDrumSynthesis(
              this.ctx,
              this.getDestinationNode('ch_drums'),
              lane.id,
              time + swingOffset,
              step.velocity * lane.volume,
              lane.pitch + (step.pitchOffset || 0),
              lane.decay,
              this.noiseBuffer
            );
          }
        }
      }

      // 2. Active MIDI Pattern
      const mp = project.midiPatterns.find((p) => p.id === project.activeMidiPatternId);
      if (mp) {
        const inst = project.instruments.find((i) => i.id === mp.instrumentId);
        if (inst) {
          const patternSteps = Math.max(16, mp.lengthBeats * 4);
          const localStep = globalStep % patternSteps;
          const stepStartBeat = localStep / 4;
          const stepEndBeat = (localStep + 1) / 4;

          for (const note of mp.notes) {
            if (note.startBeat >= stepStartBeat && note.startBeat < stepEndBeat) {
              const fineOffset = (note.startBeat - stepStartBeat) * secPerBeat;
              const noteDur = note.durationBeats * secPerBeat;
              const handle = triggerInstrumentNote(
                this.ctx,
                this.getDestinationNode(inst.mixerChannelId),
                inst,
                note.pitch,
                time + fineOffset,
                noteDur,
                note.velocity,
                this.noiseBuffer
              );
              this.trackScheduledVoice(handle, time + fineOffset, noteDur, inst.release);
            }
          }
        }
      }
      return;
    }

    // SONG MODE (Playlist multitrack arrangement)
    const anyTrackSolo = project.tracks.some((t) => t.solo);
    const currentBarFloat = globalStep / stepsPerBar;
    const nextBarFloat = (globalStep + 1) / stepsPerBar;

    for (const clip of project.clips) {
      const track = project.tracks.find((t) => t.id === clip.trackId);
      if (track) {
        const trackAudible = !track.muted && (!anyTrackSolo || track.solo);
        if (!trackAudible) continue;
      }

      const clipEndBar = clip.startBar + clip.lengthBars;
      if (currentBarFloat < clip.startBar || currentBarFloat >= clipEndBar) {
        continue;
      }

      const localStepInClip = globalStep - Math.round(clip.startBar * stepsPerBar);

      if (clip.kind === 'drum') {
        const dp = project.drumPatterns.find((p) => p.id === clip.sourceId);
        if (!dp) continue;
        const stepIdx = ((localStepInClip % 16) + 16) % 16;
        const swingOffset = stepIdx % 2 === 1 ? dp.swing * secPer16th : 0;
        const anyLaneSolo = dp.lanes.some((l) => l.solo);
        for (const lane of dp.lanes) {
          const laneAudible = !lane.muted && (!anyLaneSolo || lane.solo);
          if (!laneAudible) continue;
          const step = lane.steps[stepIdx];
          if (step?.active) {
            triggerDrumSynthesis(
              this.ctx,
              this.getDestinationNode(track?.mixerChannelId || 'ch_drums'),
              lane.id,
              time + swingOffset,
              step.velocity * lane.volume,
              lane.pitch + (step.pitchOffset || 0),
              lane.decay,
              this.noiseBuffer
            );
          }
        }
      } else if (clip.kind === 'midi') {
        const mp = project.midiPatterns.find((p) => p.id === clip.sourceId);
        if (!mp) continue;
        const inst = project.instruments.find((i) => i.id === mp.instrumentId);
        if (!inst) continue;
        const patternSteps = Math.max(16, mp.lengthBeats * 4);
        const localStep = ((localStepInClip % patternSteps) + patternSteps) % patternSteps;
        const stepStartBeat = localStep / 4;
        const stepEndBeat = (localStep + 1) / 4;

        for (const note of mp.notes) {
          if (note.startBeat >= stepStartBeat && note.startBeat < stepEndBeat) {
            const fineOffset = (note.startBeat - stepStartBeat) * secPerBeat;
            const noteDur = note.durationBeats * secPerBeat;
            const handle = triggerInstrumentNote(
              this.ctx,
              this.getDestinationNode(track?.mixerChannelId || inst.mixerChannelId),
              inst,
              note.pitch,
              time + fineOffset,
              noteDur,
              note.velocity,
              this.noiseBuffer
            );
            this.trackScheduledVoice(handle, time + fineOffset, noteDur, inst.release);
          }
        }
      } else if (clip.kind === 'audio') {
        // Trigger audio buffer when entering clip start (or resuming inside an unscheduled clip)
        const loopEpoch = project.loopEnabled
          ? Math.floor(
              Math.max(0, globalStep - Math.round(project.loopStartBar * stepsPerBar)) /
                Math.max(16, Math.round((project.loopEndBar - project.loopStartBar) * stepsPerBar))
            )
          : 0;
        const triggerKey = `${clip.id}_${loopEpoch}`;
        const isClipStartStep = clip.startBar >= currentBarFloat && clip.startBar < nextBarFloat;
        const isInsideClip =
          !this.scheduledAudioClipTriggers.has(triggerKey) &&
          currentBarFloat >= clip.startBar &&
          currentBarFloat < clipEndBar;

        if (isClipStartStep || isInsideClip) {
          if (this.scheduledAudioClipTriggers.has(triggerKey)) continue;
          this.scheduledAudioClipTriggers.add(triggerKey);

          const rawBuf = this.audioBuffers.get(clip.sourceId);
          if (!rawBuf) continue;

          const buf =
            clip.voiceFx && Math.abs(clip.voiceFx.pitchSemitones) >= 0.1
              ? getPitchShiftedBuffer(this.ctx, rawBuf, clip.voiceFx.pitchSemitones)
              : rawBuf;

          const secPerBar = secPerBeat * (project.timeSignatureNumerator || 4);
          const offsetFromClipStartSec = Math.max(0, (currentBarFloat - clip.startBar) * secPerBar);
          const trimStart = Math.max(0, (clip.trimStartSec || 0) + offsetFromClipStartSec);
          const trimEnd = Math.min(buf.duration, clip.trimEndSec || buf.duration);
          const maxRemainingBarsSec = Math.max(0, (clipEndBar - currentBarFloat) * secPerBar);
          const playDur = Math.min(trimEnd - trimStart, maxRemainingBarsSec);
          if (trimStart >= buf.duration - 0.02 || playDur <= 0.04) continue;

          const src = this.ctx.createBufferSource();
          src.buffer = buf;

          const gain = this.ctx.createGain();
          const clipGain = Math.max(0.01, clip.gain ?? 1.0);
          const fadeIn = Math.min(playDur * 0.4, Math.max(0.012, clip.fadeInSec || 0.012));
          const fadeOut = Math.min(playDur * 0.4, Math.max(0.02, clip.fadeOutSec || 0.025));
          gain.gain.setValueAtTime(0.0001, time);
          gain.gain.linearRampToValueAtTime(clipGain, time + fadeIn);
          gain.gain.setValueAtTime(clipGain, Math.max(time + fadeIn, time + playDur - fadeOut));
          gain.gain.linearRampToValueAtTime(0.0001, time + playDur);

          const dest = this.getDestinationNode(track?.mixerChannelId || 'ch_audio');
          src.connect(gain);
          if (clip.voiceFx && this.reverbImpulse) {
            buildVoiceFxChain(
              this.ctx,
              gain,
              dest,
              clip.voiceFx,
              time,
              playDur,
              this.reverbImpulse,
              this.reverbNode ?? undefined
            );
          } else {
            gain.connect(dest);
          }
          src.start(time, trimStart, playDur);
          const entry = { src, gain };
          this.activeSongAudioSources.add(entry);
          src.onended = () => {
            this.activeSongAudioSources.delete(entry);
            try {
              src.disconnect();
              gain.disconnect();
            } catch {
              // ignore
            }
          };
        }
      }
    }
  }
}

export const soundEngine = new SoundEngine();
