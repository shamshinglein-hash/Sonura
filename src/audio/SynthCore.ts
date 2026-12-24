import { DrumLaneId, InstrumentConfig } from '../types/studio';

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const driveCurveCache = new Map<number, Float32Array<ArrayBuffer>>();

export function createDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = Math.round(Math.max(0, Math.min(1, amount)) * 50);
  const existing = driveCurveCache.get(key);
  if (existing) return existing;

  const drive = 1 + (key / 50) * 5.5;
  const nSamples = 1024;
  const buffer = new ArrayBuffer(nSamples * 4);
  const curve = new Float32Array(buffer);
  const norm = key === 0 ? 1 : Math.tanh(drive);
  for (let i = 0; i < nSamples; i++) {
    const x = (i * 2) / (nSamples - 1) - 1;
    curve[i] = key === 0 ? x : Math.tanh(x * drive) / norm;
  }
  driveCurveCache.set(key, curve);
  return curve;
}

export function createNoiseBuffer(ctx: BaseAudioContext, durationSec = 2.0): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export function createReverbImpulse(
  ctx: BaseAudioContext,
  durationSec = 1.6,
  decay = 2.8
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  // Gentle 1-pole lowpass damping on tail for warm, clean, non-metallic reverb
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const white = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
      lp = lp * 0.38 + white * 0.62;
      data[i] = lp * 0.85;
    }
  }
  return impulse;
}

function disconnectOnEnded(
  triggerNode: AudioScheduledSourceNode,
  nodes: AudioNode[]
): void {
  triggerNode.onended = () => {
    for (let i = 0; i < nodes.length; i++) {
      try {
        nodes[i].disconnect();
      } catch {
        // already disconnected
      }
    }
  };
}

export function triggerMetronomeClick(
  ctx: BaseAudioContext,
  destination: AudioNode,
  time: number,
  isDownbeat: boolean,
  volume: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(isDownbeat ? 1560 : 1040, time);
  osc.frequency.exponentialRampToValueAtTime(isDownbeat ? 980 : 720, time + 0.035);

  const amp = Math.max(0.002, volume * 0.36);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(amp, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

  osc.connect(gain);
  gain.connect(destination);
  disconnectOnEnded(osc, [osc, gain]);
  osc.start(time);
  osc.stop(time + 0.052);
}

export function triggerDrumSynthesis(
  ctx: BaseAudioContext,
  destination: AudioNode,
  laneId: DrumLaneId,
  time: number,
  velocity: number,
  pitchOffset: number,
  decayMult: number,
  noiseBuffer: AudioBuffer
): void {
  const pitchFactor = Math.max(0.25, Math.min(4, Math.pow(2, pitchOffset / 12)));
  const v = Math.max(0.04, Math.min(1.05, velocity));
  const d = Math.max(0.25, Math.min(2.2, decayMult));
  const noiseStartOffset = Math.random() * Math.max(0.1, (noiseBuffer?.duration || 2.0) - 1.0);

  switch (laneId) {
    case 'kick': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(Math.max(20, 148 * pitchFactor), time);
      osc.frequency.exponentialRampToValueAtTime(Math.max(16, 52 * pitchFactor), time + 0.06);
      osc.frequency.exponentialRampToValueAtTime(Math.max(16, 36 * pitchFactor), time + 0.27 * d);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(v * 0.92, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.00005, time + 0.31 * d);

      // Tight punch transient with anti-click ramp
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(340 * pitchFactor, time);
      clickOsc.frequency.exponentialRampToValueAtTime(90, time + 0.022);
      clickGain.gain.setValueAtTime(0.0001, time);
      clickGain.gain.linearRampToValueAtTime(v * 0.28, time + 0.002);
      clickGain.gain.exponentialRampToValueAtTime(0.00005, time + 0.028);

      osc.connect(gain);
      gain.connect(destination);
      clickOsc.connect(clickGain);
      clickGain.connect(destination);

      disconnectOnEnded(osc, [osc, gain]);
      disconnectOnEnded(clickOsc, [clickOsc, clickGain]);

      osc.start(time);
      osc.stop(time + 0.34 * d);
      clickOsc.start(time);
      clickOsc.stop(time + 0.034);
      break;
    }

    case 'snare': {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210 * pitchFactor, time);
      osc.frequency.exponentialRampToValueAtTime(125 * pitchFactor, time + 0.1 * d);
      oscGain.gain.setValueAtTime(0.0001, time);
      oscGain.gain.linearRampToValueAtTime(v * 0.45, time + 0.002);
      oscGain.gain.exponentialRampToValueAtTime(0.00005, time + 0.135 * d);

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1450 * pitchFactor, time);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, time);
      noiseGain.gain.linearRampToValueAtTime(v * 0.58, time + 0.002);
      noiseGain.gain.exponentialRampToValueAtTime(0.00005, time + 0.19 * d);

      osc.connect(oscGain);
      oscGain.connect(destination);
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(destination);

      disconnectOnEnded(osc, [osc, oscGain]);
      disconnectOnEnded(noise, [noise, filter, noiseGain]);

      osc.start(time);
      osc.stop(time + 0.15 * d);
      noise.start(time, noiseStartOffset);
      noise.stop(time + 0.21 * d);
      break;
    }

    case 'closedHat':
    case 'openHat': {
      const isOpen = laneId === 'openHat';
      const dur = (isOpen ? 0.32 : 0.052) * d;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(9200 * pitchFactor, time);
      bandpass.Q.setValueAtTime(1.0, time);

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(6400 * pitchFactor, time);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(v * (isOpen ? 0.38 : 0.34), time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.00005, time + dur);

      noise.connect(bandpass);
      bandpass.connect(hp);
      hp.connect(gain);
      gain.connect(destination);

      disconnectOnEnded(noise, [noise, bandpass, hp, gain]);

      noise.start(time, noiseStartOffset);
      noise.stop(time + dur + 0.012);
      break;
    }

    case 'clap': {
      const offsets = [0, 0.011, 0.022, 0.033];
      offsets.forEach((off, idx) => {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1850 * pitchFactor, time + off);
        filter.Q.setValueAtTime(1.3, time + off);

        const gain = ctx.createGain();
        const isTail = idx === offsets.length - 1;
        const burstDur = isTail ? 0.2 * d : 0.026;
        gain.gain.setValueAtTime(0.0001, time + off);
        gain.gain.linearRampToValueAtTime(
          v * (isTail ? 0.52 : 0.36),
          time + off + 0.002
        );
        gain.gain.exponentialRampToValueAtTime(0.00005, time + off + burstDur);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(destination);
        disconnectOnEnded(noise, [noise, filter, gain]);
        noise.start(time + off, (noiseStartOffset + idx * 0.17) % 1.0);
        noise.stop(time + off + burstDur + 0.012);
      });
      break;
    }

    case 'perc': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480 * pitchFactor, time);
      osc.frequency.exponentialRampToValueAtTime(210 * pitchFactor, time + 0.085 * d);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(v * 0.44, time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.00005, time + 0.115 * d);

      osc.connect(gain);
      gain.connect(destination);
      disconnectOnEnded(osc, [osc, gain]);
      osc.start(time);
      osc.stop(time + 0.13 * d);
      break;
    }

    case 'rim': {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'triangle';
      osc2.type = 'square';
      osc1.frequency.setValueAtTime(880 * pitchFactor, time);
      osc2.frequency.setValueAtTime(1420 * pitchFactor, time);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1250 * pitchFactor, time);
      bp.Q.setValueAtTime(2.6, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(v * 0.4, time + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.00005, time + 0.042 * d);

      osc1.connect(bp);
      osc2.connect(bp);
      bp.connect(gain);
      gain.connect(destination);
      disconnectOnEnded(osc1, [osc1, osc2, bp, gain]);
      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + 0.05 * d);
      osc2.stop(time + 0.05 * d);
      break;
    }

    case 'sub808': {
      const osc = ctx.createOscillator();
      const shaper = ctx.createWaveShaper();
      shaper.curve = createDriveCurve(0.28);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(240, time);

      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(112 * pitchFactor, time);
      osc.frequency.exponentialRampToValueAtTime(48 * pitchFactor, time + 0.055);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(v * 0.85, time + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.00005, time + 0.52 * d);

      osc.connect(shaper);
      shaper.connect(lp);
      lp.connect(gain);
      gain.connect(destination);
      disconnectOnEnded(osc, [osc, shaper, lp, gain]);
      osc.start(time);
      osc.stop(time + 0.55 * d);
      break;
    }
  }
}

export interface ActiveVoiceHandle {
  stop: (releaseAtTime?: number) => void;
}

export function triggerInstrumentNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  inst: InstrumentConfig,
  pitchMidi: number,
  startTime: number,
  durationSec: number | null, // null for sustained live keyboard press
  velocity: number,
  noiseBuffer: AudioBuffer
): ActiveVoiceHandle {
  const freq = midiToFreq(pitchMidi);
  // Scaled polyphonic headroom so dense chords & layered arrangements stay crystal clear
  const v = Math.max(0.04, Math.min(1.0, velocity)) * inst.volume * 0.66;

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = inst.waveform;
  osc2.type = inst.subWaveform || inst.waveform;

  const is808 = inst.category === '808';
  const isLogDrum = inst.presetId === 'bass-logdrum';
  const isFX = inst.category === 'fx';
  const isDrums = inst.category === 'drums';
  const isPiano = inst.category === 'piano';
  const isGuitar = inst.category === 'guitar';
  const isLowEnd = is808 || inst.category === 'bass' || isDrums;

  if (isLogDrum) {
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 2.5, startTime);
    osc1.frequency.exponentialRampToValueAtTime(freq, startTime + 0.032);
    osc2.frequency.setValueAtTime(freq * 1.5, startTime);
    osc2.frequency.exponentialRampToValueAtTime(freq, startTime + 0.045);
  } else if (is808) {
    osc1.frequency.setValueAtTime(freq * 2.0, startTime);
    osc1.frequency.exponentialRampToValueAtTime(freq, startTime + 0.045);
    osc2.frequency.setValueAtTime(freq, startTime);
  } else if (isDrums) {
    osc1.frequency.setValueAtTime(freq * 1.8, startTime);
    osc1.frequency.exponentialRampToValueAtTime(freq * 0.65, startTime + 0.09);
    osc2.frequency.setValueAtTime(freq * 1.1, startTime);
  } else if (isFX) {
    osc1.frequency.setValueAtTime(freq * 0.5, startTime);
    osc1.frequency.exponentialRampToValueAtTime(freq * 2.0, startTime + 0.45);
    osc2.frequency.setValueAtTime(freq * 0.51, startTime);
    osc2.frequency.exponentialRampToValueAtTime(freq * 2.02, startTime + 0.45);
  } else {
    osc1.frequency.setValueAtTime(freq, startTime);
    if (isPiano) {
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
    } else if (isGuitar) {
      osc2.frequency.setValueAtTime(freq * 2, startTime);
    } else {
      osc2.frequency.setValueAtTime(freq, startTime);
    }
  }

  osc1.detune.setValueAtTime(-inst.detune * 0.5, startTime);
  osc2.detune.setValueAtTime(inst.detune * 0.5, startTime);

  const osc1Gain = ctx.createGain();
  const osc2Gain = ctx.createGain();
  osc1Gain.gain.setValueAtTime(isPiano ? 0.64 : isGuitar ? 0.56 : 0.56, startTime);
  if (isPiano) {
    // Upper piano harmonic decays faster than warm fundamental
    osc2Gain.gain.setValueAtTime(0.22 * (0.55 + velocity * 0.45), startTime);
    osc2Gain.gain.exponentialRampToValueAtTime(0.025, startTime + 0.44);
  } else if (isGuitar) {
    osc2Gain.gain.setValueAtTime(0.24, startTime);
    osc2Gain.gain.exponentialRampToValueAtTime(0.03, startTime + 0.24);
  } else {
    osc2Gain.gain.setValueAtTime(0.32, startTime);
  }

  // Clean high-pass on harmonic instruments to prevent sub-bass mud buildup
  const clarityHp = ctx.createBiquadFilter();
  clarityHp.type = 'highpass';
  clarityHp.frequency.setValueAtTime(isLowEnd ? 28 : isGuitar ? 92 : 84, startTime);
  clarityHp.Q.setValueAtTime(0.7, startTime);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const baseCutoff = Math.max(90, Math.min(16500, inst.filterCutoff));
  filter.Q.setValueAtTime(Math.max(0.5, Math.min(9.5, inst.filterResonance)), startTime);

  if (inst.category === 'synth' || isGuitar || inst.category === 'bass' || isLogDrum) {
    const peakCutoff = Math.min(16500, baseCutoff * (isGuitar ? 1.85 : 1.4 + velocity * 0.7));
    filter.frequency.setValueAtTime(peakCutoff, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(130, baseCutoff * (isGuitar ? 0.42 : 0.6)),
      startTime + Math.max(0.05, isGuitar ? Math.min(0.45, inst.decay) : inst.decay)
    );
  } else if (isPiano) {
    const brightPeak = Math.min(14000, baseCutoff * (1.25 + velocity * 0.65));
    filter.frequency.setValueAtTime(brightPeak, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(320, baseCutoff * 0.45),
      startTime + Math.max(0.25, inst.decay * 0.8)
    );
  } else if (isFX) {
    filter.frequency.setValueAtTime(240, startTime);
    filter.frequency.exponentialRampToValueAtTime(baseCutoff, startTime + 0.4);
  } else {
    filter.frequency.setValueAtTime(baseCutoff, startTime);
  }

  const useShaper = inst.drive > 0.04;
  const shaper = useShaper ? ctx.createWaveShaper() : null;
  if (shaper) {
    shaper.curve = createDriveCurve(inst.drive * 0.72);
  }

  const amp = ctx.createGain();
  const att = Math.max(0.004, inst.attack);
  const dec = Math.max(0.025, inst.decay);
  const peakAmp = Math.max(0.002, v);
  const sus = Math.max(0.001, Math.min(1, inst.sustain)) * peakAmp;
  const rel = Math.max(0.028, inst.release);

  amp.gain.setValueAtTime(0.0001, startTime);

  let fixedStopAt: number | null = null;

  if (durationSec === null) {
    // Sustained live keyboard voice
    amp.gain.linearRampToValueAtTime(peakAmp, startTime + att);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0008, sus), startTime + att + dec);
  } else {
    // Fixed-length note: prevent ADSR collision clicks when durationSec < attack + decay
    const safeDur = Math.max(0.035, durationSec);
    const noteEnd = startTime + safeDur;
    const attackEnd = startTime + att;
    const decayEnd = attackEnd + dec;

    if (noteEnd <= attackEnd) {
      const endLevel = Math.max(0.001, peakAmp * (safeDur / att));
      amp.gain.linearRampToValueAtTime(endLevel, noteEnd);
      amp.gain.exponentialRampToValueAtTime(0.00005, noteEnd + rel);
    } else if (noteEnd <= decayEnd + 0.002) {
      const frac = Math.min(1, (noteEnd - attackEnd) / dec);
      const ratio = Math.max(0.0008, sus) / peakAmp;
      const endLevel = Math.max(0.0008, peakAmp * Math.pow(ratio, frac));
      amp.gain.linearRampToValueAtTime(peakAmp, attackEnd);
      amp.gain.exponentialRampToValueAtTime(endLevel, noteEnd);
      amp.gain.exponentialRampToValueAtTime(0.00005, noteEnd + rel);
    } else {
      amp.gain.linearRampToValueAtTime(peakAmp, attackEnd);
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0008, sus), decayEnd);
      amp.gain.setValueAtTime(Math.max(0.0008, sus), noteEnd);
      amp.gain.exponentialRampToValueAtTime(0.00005, noteEnd + rel);
    }

    fixedStopAt = noteEnd + rel + 0.04;
  }

  osc1.connect(osc1Gain);
  osc2.connect(osc2Gain);
  osc1Gain.connect(clarityHp);
  osc2Gain.connect(clarityHp);
  clarityHp.connect(filter);
  if (shaper) {
    filter.connect(shaper);
    shaper.connect(amp);
  } else {
    filter.connect(amp);
  }
  amp.connect(destination);

  // Subtle 3rd harmonic shimmer on stronger concert piano notes
  if (isPiano && velocity >= 0.45) {
    const osc3 = ctx.createOscillator();
    const osc3Gain = ctx.createGain();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, startTime);
    const partialDur = durationSec === null ? 0.32 : Math.min(durationSec + 0.08, 0.32);
    osc3Gain.gain.setValueAtTime(0.0001, startTime);
    osc3Gain.gain.linearRampToValueAtTime(v * (0.07 + velocity * 0.07), startTime + 0.004);
    osc3Gain.gain.exponentialRampToValueAtTime(0.00005, startTime + partialDur);
    osc3.connect(osc3Gain);
    osc3Gain.connect(filter);
    disconnectOnEnded(osc3, [osc3, osc3Gain]);
    osc3.start(startTime);
    osc3.stop(startTime + partialDur + 0.02);
  }

  // Subtle transient noise pluck for guitar / piano / fx when velocity >= 0.3
  if ((isGuitar || isPiano || isFX) && velocity >= 0.3) {
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.setValueAtTime(
      isFX ? 2400 : isGuitar ? 3600 : 1200,
      startTime
    );
    const nGain = ctx.createGain();
    const nAmp = isFX ? v * 0.18 : isGuitar ? v * 0.08 : v * 0.04;
    const nDur = isFX ? 0.3 : isGuitar ? 0.016 : 0.013;
    nGain.gain.setValueAtTime(0.0001, startTime);
    nGain.gain.linearRampToValueAtTime(nAmp, startTime + 0.002);
    nGain.gain.exponentialRampToValueAtTime(0.00005, startTime + nDur);
    noiseSrc.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(destination);
    disconnectOnEnded(noiseSrc, [noiseSrc, nFilter, nGain]);
    noiseSrc.start(startTime, Math.random() * 0.8);
    noiseSrc.stop(startTime + nDur + 0.01);
  }

  osc1.start(startTime);
  osc2.start(startTime);
  if (fixedStopAt !== null) {
    osc1.stop(fixedStopAt);
    osc2.stop(fixedStopAt);
  }

  let stopped = false;
  const scheduleStop = (releaseStartTime: number = ctx.currentTime) => {
    if (stopped) return;
    stopped = true;
    const t = Math.max(ctx.currentTime, releaseStartTime);
    const param = amp.gain as AudioParam & { cancelAndHoldAtTime?: (time: number) => AudioParam };
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(t);
    } else {
      amp.gain.cancelScheduledValues(t);
      amp.gain.setValueAtTime(Math.max(0.0008, amp.gain.value || sus), t);
    }
    amp.gain.setTargetAtTime(0.00005, t, Math.max(0.012, rel * 0.25));
    const stopAt = t + Math.min(0.18, rel) + 0.05;
    try {
      osc1.stop(stopAt);
      osc2.stop(stopAt);
    } catch {
      // already stopped
    }
  };

  const cleanupNodes: AudioNode[] = [osc1, osc2, osc1Gain, osc2Gain, clarityHp, filter, amp];
  if (shaper) cleanupNodes.push(shaper);
  disconnectOnEnded(osc1, cleanupNodes);

  return {
    stop: scheduleStop,
  };
}
