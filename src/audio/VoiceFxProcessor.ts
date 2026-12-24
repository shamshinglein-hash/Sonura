import { VoiceFxConfig } from '../types/studio';
import { createDriveCurve } from './SynthCore';

// Keep at most 1 pitch-shifted buffer per source AudioBuffer to cap RAM on 2GB devices
const lastPitchBufferCache = new WeakMap<
  AudioBuffer,
  { semitones: number; sampleRate: number; buffer: AudioBuffer }
>();

/**
 * Lightweight Hann-windowed Overlap-Add (OLA) pitch shifter.
 * Shifts pitch by `semitones` (-12..+12) while keeping exact audio duration.
 */
export function getPitchShiftedBuffer(
  ctx: BaseAudioContext,
  source: AudioBuffer,
  semitones: number
): AudioBuffer {
  const rounded = Math.round(semitones * 2) / 2;
  if (Math.abs(rounded) < 0.1 || source.duration > 60) return source;

  const cached = lastPitchBufferCache.get(source);
  if (
    cached &&
    cached.semitones === rounded &&
    cached.sampleRate === ctx.sampleRate
  ) {
    return cached.buffer;
  }

  const ratio = Math.pow(2, rounded / 12);
  const numChannels = source.numberOfChannels;
  const length = source.length;
  const out = ctx.createBuffer(numChannels, length, source.sampleRate);

  // Tuned for low-RAM mobile CPUs: 1024-sample grain with 256-sample hop
  const grainSize = 1024;
  const hopOut = 256;
  const hopIn = Math.max(32, Math.round(hopOut / ratio));

  const hann = new Float32Array(grainSize);
  for (let i = 0; i < grainSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (grainSize - 1)));
  }

  const targetStretchLen = Math.floor(length * ratio) + grainSize;
  const stretchedBuf = new Float32Array(targetStretchLen);
  const normBuf = new Float32Array(targetStretchLen);

  for (let ch = 0; ch < numChannels; ch++) {
    const input = source.getChannelData(ch);
    stretchedBuf.fill(0);
    normBuf.fill(0);

    let posIn = 0;
    let posOut = 0;

    while (posIn + grainSize < length && posOut + grainSize < targetStretchLen) {
      for (let i = 0; i < grainSize; i++) {
        const w = hann[i];
        stretchedBuf[posOut + i] += input[posIn + i] * w;
        normBuf[posOut + i] += w;
      }
      posIn += hopIn;
      posOut += hopOut;
    }

    for (let i = 0; i < targetStretchLen; i++) {
      const n = normBuf[i];
      if (n > 1e-4) {
        stretchedBuf[i] /= n;
      }
    }

    const output = out.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const idxFloat = i * ratio;
      const i0 = Math.floor(idxFloat);
      const i1 = i0 + 1 < targetStretchLen ? i0 + 1 : targetStretchLen - 1;
      const frac = idxFloat - i0;
      output[i] =
        i0 < targetStretchLen
          ? stretchedBuf[i0] * (1 - frac) + stretchedBuf[i1] * frac
          : 0;
    }
  }

  lastPitchBufferCache.set(source, {
    semitones: rounded,
    sampleRate: ctx.sampleRate,
    buffer: out,
  });
  return out;
}

export function buildVoiceFxChain(
  ctx: BaseAudioContext,
  sourceNode: AudioNode,
  destinationNode: AudioNode,
  fx: VoiceFxConfig,
  startTime: number,
  durationSec: number,
  reverbImpulse: AudioBuffer,
  sharedReverbInput?: AudioNode
): void {
  const safeDuration = Math.max(
    0.05,
    Number.isFinite(durationSec) ? durationSec : 0.5
  );
  let tail: AudioNode = sourceNode;

  if (fx.toneMode === 'clean') {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(90, startTime);
    const mudCut = ctx.createBiquadFilter();
    mudCut.type = 'peaking';
    mudCut.frequency.setValueAtTime(260, startTime);
    mudCut.Q.setValueAtTime(1.0, startTime);
    mudCut.gain.setValueAtTime(-1.8, startTime);
    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.setValueAtTime(3400, startTime);
    presence.Q.setValueAtTime(0.9, startTime);
    presence.gain.setValueAtTime(1.8, startTime);
    tail.connect(hp);
    hp.connect(mudCut);
    mudCut.connect(presence);
    tail = presence;
  } else if (fx.toneMode === 'warm') {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(105, startTime);
    const lowBoost = ctx.createBiquadFilter();
    lowBoost.type = 'lowshelf';
    lowBoost.frequency.setValueAtTime(220, startTime);
    lowBoost.gain.setValueAtTime(2.6, startTime);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5400, startTime);
    tail.connect(hp);
    hp.connect(lowBoost);
    lowBoost.connect(lp);
    tail = lp;
  } else if (fx.toneMode === 'bright') {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(100, startTime);
    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.setValueAtTime(4200, startTime);
    presence.Q.setValueAtTime(1.1, startTime);
    presence.gain.setValueAtTime(4.0, startTime);
    const air = ctx.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.setValueAtTime(9500, startTime);
    air.gain.setValueAtTime(3.0, startTime);
    tail.connect(hp);
    hp.connect(presence);
    presence.connect(air);
    tail = air;
  } else if (fx.toneMode === 'radio') {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(480, startTime);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2500, startTime);
    const mid = ctx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.setValueAtTime(1350, startTime);
    mid.Q.setValueAtTime(1.6, startTime);
    mid.gain.setValueAtTime(4.5, startTime);
    tail.connect(hp);
    hp.connect(lp);
    lp.connect(mid);
    tail = mid;
  } else if (fx.toneMode === 'megaphone') {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, startTime);
    bp.Q.setValueAtTime(2.1, startTime);
    const boost = ctx.createGain();
    boost.gain.setValueAtTime(1.45, startTime);
    tail.connect(bp);
    bp.connect(boost);
    tail = boost;
  }

  // Gentle studio vocal compressor for even, clear, glitch-free vocal level
  const vocalComp = ctx.createDynamicsCompressor();
  vocalComp.threshold.setValueAtTime(-16, startTime);
  vocalComp.knee.setValueAtTime(12, startTime);
  vocalComp.ratio.setValueAtTime(3.2, startTime);
  vocalComp.attack.setValueAtTime(0.008, startTime);
  vocalComp.release.setValueAtTime(0.14, startTime);
  tail.connect(vocalComp);
  tail = vocalComp;

  if (fx.driveAmount > 0.01) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = createDriveCurve(fx.driveAmount * 0.9);
    tail.connect(shaper);
    tail = shaper;
  }

  if (fx.robotAmount > 0.01) {
    const robotMix = ctx.createGain();
    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(1 - fx.robotAmount * 0.6, startTime);
    tail.connect(dryGain);
    dryGain.connect(robotMix);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(0, startTime);
    const modOsc = ctx.createOscillator();
    modOsc.type = 'triangle';
    modOsc.frequency.setValueAtTime(64, startTime);
    const modDepth = ctx.createGain();
    modDepth.gain.setValueAtTime(fx.robotAmount * 0.85, startTime);
    modOsc.connect(modDepth);
    modDepth.connect(modGain.gain);

    const robotSmooth = ctx.createBiquadFilter();
    robotSmooth.type = 'lowpass';
    robotSmooth.frequency.setValueAtTime(4400, startTime);

    tail.connect(modGain);
    modGain.connect(robotSmooth);
    robotSmooth.connect(robotMix);

    modOsc.start(startTime);
    modOsc.stop(startTime + safeDuration + 0.5);
    modOsc.onended = () => {
      modOsc.disconnect();
      modDepth.disconnect();
    };
    tail = robotMix;
  }

  if (fx.chorusAmount > 0.01) {
    const chorusMix = ctx.createGain();
    tail.connect(chorusMix);

    const delay = ctx.createDelay(0.1);
    delay.delayTime.setValueAtTime(0.022, startTime);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(1.8, startTime);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0.0045, startTime);
    lfo.connect(lfoDepth);
    lfoDepth.connect(delay.delayTime);

    const wet = ctx.createGain();
    wet.gain.setValueAtTime(fx.chorusAmount * 0.75, startTime);
    tail.connect(delay);
    delay.connect(wet);
    wet.connect(chorusMix);

    lfo.start(startTime);
    lfo.stop(startTime + safeDuration + 0.5);
    lfo.onended = () => {
      lfo.disconnect();
      lfoDepth.disconnect();
    };
    tail = chorusMix;
  }

  tail.connect(destinationNode);

  if (fx.echoAmount > 0.01) {
    const echoDelay = ctx.createDelay(1.0);
    echoDelay.delayTime.setValueAtTime(0.22, startTime);
    const echoFb = ctx.createGain();
    echoFb.gain.setValueAtTime(0.32, startTime);
    echoFb.gain.setTargetAtTime(0, startTime + safeDuration + 1.2, 0.15);
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.setValueAtTime(3200, startTime);
    const echoWet = ctx.createGain();
    echoWet.gain.setValueAtTime(fx.echoAmount * 0.58, startTime);

    tail.connect(echoDelay);
    echoDelay.connect(echoLp);
    echoLp.connect(echoFb);
    echoFb.connect(echoDelay);
    echoLp.connect(echoWet);
    echoWet.connect(destinationNode);
  }

  if (fx.reverbAmount > 0.01) {
    const revWet = ctx.createGain();
    revWet.gain.setValueAtTime(fx.reverbAmount * 0.72, startTime);
    tail.connect(revWet);
    if (sharedReverbInput) {
      // Reuse single global ConvolverNode in real-time SoundEngine to save native RAM
      revWet.connect(sharedReverbInput);
    } else {
      const conv = ctx.createConvolver();
      conv.buffer = reverbImpulse;
      revWet.connect(conv);
      conv.connect(destinationNode);
    }
  }
}
