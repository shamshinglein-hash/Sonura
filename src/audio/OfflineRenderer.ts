import { AudioClipAsset, StudioProject } from '../types/studio';
import { DEFAULT_MASTERING } from '../data/presets';
import {
  createDriveCurve,
  createNoiseBuffer,
  createReverbImpulse,
  triggerDrumSynthesis,
  triggerInstrumentNote,
} from './SynthCore';
import { buildVoiceFxChain, getPitchShiftedBuffer } from './VoiceFxProcessor';

export function computeWaveformPeaks(buffer: AudioBuffer, bucketCount = 120): number[] {
  const channel = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(channel.length / bucketCount));
  const peaks: number[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const start = i * step;
    const end = Math.min(channel.length, start + step);
    let maxVal = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(channel[j]);
      if (abs > maxVal) maxVal = abs;
    }
    peaks.push(Number(Math.min(1, maxVal).toFixed(3)));
  }
  return peaks;
}

export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const headerSize = 44;
  const arrayBuffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function cleanAndNormalizeBuffer(buffer: AudioBuffer): void {
  const channels = buffer.numberOfChannels;
  const len = buffer.length;
  if (len === 0) return;

  let peak = 0;
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    let sum = 0;
    for (let i = 0; i < len; i++) sum += data[i];
    const mean = sum / len;
    for (let i = 0; i < len; i++) {
      const cleaned = data[i] - mean;
      data[i] = cleaned;
      const abs = Math.abs(cleaned);
      if (abs > peak) peak = abs;
    }
  }

  // Gently lift quiet phone microphone takes without over-boosting silence
  if (peak > 0.01 && peak < 0.78) {
    const gain = Math.min(4.0, 0.84 / peak);
    for (let ch = 0; ch < channels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] *= gain;
      }
    }
  }
}

export async function decodeBlobToAudioAsset(
  blob: Blob,
  name: string,
  decodeCtx: AudioContext
): Promise<{ asset: AudioClipAsset; buffer: AudioBuffer; wavBlob: Blob }> {
  const arr = await blob.arrayBuffer();
  const buffer = await decodeCtx.decodeAudioData(arr);
  cleanAndNormalizeBuffer(buffer);
  const peaks = computeWaveformPeaks(buffer, 120);
  const wavBlob = encodeAudioBufferToWav(buffer);
  const asset: AudioClipAsset = {
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    durationSec: buffer.duration,
    sampleRate: buffer.sampleRate,
    channels: buffer.numberOfChannels,
    peaks,
    mimeType: 'audio/wav',
    createdAt: Date.now(),
  };
  return { asset, buffer, wavBlob };
}

export async function renderProjectToWav(
  project: StudioProject,
  mode: 'song' | 'pattern',
  audioBuffers: Map<string, AudioBuffer>,
  onProgress?: (progress: number) => void
): Promise<{ blob: Blob; durationSec: number; buffer: AudioBuffer }> {
  const sampleRate = 44100;
  const secPerBeat = 60 / project.bpm;
  const beatsPerBar = project.timeSignatureNumerator || 4;
  const secPerBar = secPerBeat * beatsPerBar;

  let totalDurationSec = secPerBar * 2;
  if (mode === 'pattern') {
    const activeMidi = project.midiPatterns.find((p) => p.id === project.activeMidiPatternId);
    const maxBeats = Math.max(4, activeMidi?.lengthBeats || 4);
    totalDurationSec = maxBeats * secPerBeat + 1.0;
  } else {
    const maxClipEndBar = project.clips.reduce(
      (max, c) => Math.max(max, c.startBar + c.lengthBars),
      project.loopEnabled ? project.loopEndBar : 4
    );
    totalDurationSec = Math.max(secPerBar * 4, maxClipEndBar * secPerBar) + 1.2;
  }

  const totalSamples = Math.ceil(sampleRate * totalDurationSec);
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
  const noiseBuffer = createNoiseBuffer(offline, 2.0);
  const reverbImpulse = createReverbImpulse(offline, 1.8, 2.6);

  if (onProgress) onProgress(0.15);

  // Master bus + Mastering chain matching real-time SoundEngine
  const masterState = project.mixerChannels.find((c) => c.isMaster) || project.mixerChannels[0];
  const mCfg = project.mastering || DEFAULT_MASTERING;
  const mActive = mCfg.enabled;

  const masterGain = offline.createGain();
  masterGain.gain.setValueAtTime(
    masterState?.muted ? 0 : Math.min(0.95, masterState?.volume ?? 0.88),
    0
  );

  const masterHp = offline.createBiquadFilter();
  masterHp.type = 'highpass';
  masterHp.frequency.setValueAtTime(28, 0);
  masterHp.Q.setValueAtTime(0.7, 0);

  const masterLowShelf = offline.createBiquadFilter();
  masterLowShelf.type = 'lowshelf';
  masterLowShelf.frequency.setValueAtTime(85, 0);
  masterLowShelf.gain.setValueAtTime(mActive ? mCfg.lowBoostDb : 0, 0);

  const masterMudCut = offline.createBiquadFilter();
  masterMudCut.type = 'peaking';
  masterMudCut.frequency.setValueAtTime(270, 0);
  masterMudCut.Q.setValueAtTime(0.9, 0);
  masterMudCut.gain.setValueAtTime(-1.5, 0);

  const masterClarity = offline.createBiquadFilter();
  masterClarity.type = 'peaking';
  masterClarity.frequency.setValueAtTime(3200, 0);
  masterClarity.Q.setValueAtTime(0.85, 0);
  masterClarity.gain.setValueAtTime(mActive ? mCfg.clarityDb : 0, 0);

  const masterAir = offline.createBiquadFilter();
  masterAir.type = 'highshelf';
  masterAir.frequency.setValueAtTime(8800, 0);
  masterAir.gain.setValueAtTime(mActive ? mCfg.airDb : 0, 0);

  const masterTapeDrive = offline.createWaveShaper();
  masterTapeDrive.curve = createDriveCurve(mActive ? mCfg.warmthDrive : 0);
  masterTapeDrive.oversample = mActive && mCfg.warmthDrive > 0.02 ? '2x' : 'none';

  const masterGlueComp = offline.createDynamicsCompressor();
  masterGlueComp.threshold.setValueAtTime(mActive ? mCfg.compThreshold : 0, 0);
  masterGlueComp.knee.setValueAtTime(8, 0);
  masterGlueComp.ratio.setValueAtTime(mActive ? mCfg.compRatio : 1.0, 0);
  masterGlueComp.attack.setValueAtTime(0.012, 0);
  masterGlueComp.release.setValueAtTime(0.18, 0);

  const masterMakeup = offline.createGain();
  masterMakeup.gain.setValueAtTime(mActive ? mCfg.makeupGain : 1.0, 0);

  const masterAirGuard = offline.createBiquadFilter();
  masterAirGuard.type = 'lowpass';
  masterAirGuard.frequency.setValueAtTime(17500, 0);
  masterAirGuard.Q.setValueAtTime(0.7, 0);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(mActive ? mCfg.limiterCeilingDb : -1.0, 0);
  compressor.knee.setValueAtTime(1.5, 0);
  compressor.ratio.setValueAtTime(18, 0);
  compressor.attack.setValueAtTime(0.001, 0);
  compressor.release.setValueAtTime(0.085, 0);

  masterGain.connect(masterHp);
  masterHp.connect(masterLowShelf);
  masterLowShelf.connect(masterMudCut);
  masterMudCut.connect(masterClarity);
  masterClarity.connect(masterAir);
  masterAir.connect(masterTapeDrive);
  masterTapeDrive.connect(masterGlueComp);
  masterGlueComp.connect(masterMakeup);
  masterMakeup.connect(masterAirGuard);
  masterAirGuard.connect(compressor);
  compressor.connect(offline.destination);

  // Reverb & Delay Return Buses
  const reverbNode = offline.createConvolver();
  reverbNode.buffer = reverbImpulse;
  const reverbReturn = offline.createGain();
  reverbReturn.gain.setValueAtTime(0.42, 0);
  reverbNode.connect(reverbReturn);
  reverbReturn.connect(masterGain);

  const delayNode = offline.createDelay(2.0);
  delayNode.delayTime.setValueAtTime(Math.min(1.5, secPerBeat * 0.75), 0);
  const delayFeedback = offline.createGain();
  delayFeedback.gain.setValueAtTime(0.32, 0);
  const delayFilter = offline.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.setValueAtTime(2900, 0);
  const delayReturn = offline.createGain();
  delayReturn.gain.setValueAtTime(0.36, 0);

  delayNode.connect(delayFilter);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayFilter.connect(delayReturn);
  delayReturn.connect(masterGain);

  const anySolo = project.mixerChannels.some((c) => !c.isMaster && c.solo);
  const channelInputs = new Map<string, AudioNode>();

  for (const ch of project.mixerChannels) {
    if (ch.isMaster) continue;
    const isAudible = !ch.muted && (!anySolo || ch.solo);
    const input = offline.createGain();
    input.gain.setValueAtTime(1, 0);

    const drive = offline.createWaveShaper();
    drive.curve = createDriveCurve(ch.drive);

    const eqLow = offline.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.setValueAtTime(110, 0);
    eqLow.gain.setValueAtTime(ch.eqLow, 0);

    const eqMid = offline.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.setValueAtTime(1100, 0);
    eqMid.Q.setValueAtTime(1.0, 0);
    eqMid.gain.setValueAtTime(ch.eqMid, 0);

    const eqHigh = offline.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.setValueAtTime(7500, 0);
    eqHigh.gain.setValueAtTime(ch.eqHigh, 0);

    const panner = offline.createStereoPanner();
    panner.pan.setValueAtTime(ch.pan, 0);

    const fader = offline.createGain();
    fader.gain.setValueAtTime(isAudible ? ch.volume : 0, 0);

    const revSend = offline.createGain();
    revSend.gain.setValueAtTime(isAudible ? ch.reverbSend : 0, 0);

    const delSend = offline.createGain();
    delSend.gain.setValueAtTime(isAudible ? ch.delaySend : 0, 0);

    input.connect(drive);
    drive.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(panner);
    panner.connect(fader);
    fader.connect(masterGain);
    fader.connect(revSend);
    revSend.connect(reverbNode);
    fader.connect(delSend);
    delSend.connect(delayNode);

    channelInputs.set(ch.id, input);
  }

  const getDest = (channelId: string): AudioNode =>
    channelInputs.get(channelId) || masterGain;

  const scheduleDrumPattern = (patternId: string, startTimeSec: number, barsCount: number) => {
    const dp = project.drumPatterns.find((p) => p.id === patternId);
    if (!dp) return;
    const anyLaneSolo = dp.lanes.some((l) => l.solo);
    const stepDur = secPerBeat / 4;
    const totalSteps = Math.round(barsCount * 16);

    for (let s = 0; s < totalSteps; s++) {
      const stepIdx = s % 16;
      const swingOffset = stepIdx % 2 === 1 ? dp.swing * stepDur : 0;
      const t = startTimeSec + s * stepDur + swingOffset;
      if (t >= totalDurationSec - 0.1) continue;

      for (const lane of dp.lanes) {
        const laneAudible = !lane.muted && (!anyLaneSolo || lane.solo);
        if (!laneAudible) continue;
        const step = lane.steps[stepIdx];
        if (step?.active) {
          triggerDrumSynthesis(
            offline,
            getDest('ch_drums'),
            lane.id,
            t,
            step.velocity * lane.volume,
            lane.pitch + (step.pitchOffset || 0),
            lane.decay,
            noiseBuffer
          );
        }
      }
    }
  };

  const scheduleMidiPattern = (
    patternId: string,
    startTimeSec: number,
    clipLengthBars: number,
    mixerChannelOverride?: string
  ) => {
    const mp = project.midiPatterns.find((p) => p.id === patternId);
    if (!mp) return;
    const inst = project.instruments.find((i) => i.id === mp.instrumentId);
    if (!inst) return;
    const dest = getDest(mixerChannelOverride || inst.mixerChannelId);
    const patternBeats = Math.max(1, mp.lengthBeats);
    const clipBeats = clipLengthBars * beatsPerBar;
    const repeats = Math.ceil(clipBeats / patternBeats);

    for (let r = 0; r < repeats; r++) {
      const beatOffset = r * patternBeats;
      for (const note of mp.notes) {
        const absBeat = beatOffset + note.startBeat;
        if (absBeat >= clipBeats) continue;
        const t = startTimeSec + absBeat * secPerBeat;
        const dur = Math.min(note.durationBeats, clipBeats - absBeat) * secPerBeat;
        triggerInstrumentNote(offline, dest, inst, note.pitch, t, dur, note.velocity, noiseBuffer);
      }
    }
  };

  if (mode === 'pattern') {
    const activeMidi = project.midiPatterns.find((p) => p.id === project.activeMidiPatternId);
    const maxBeats = Math.max(4, activeMidi?.lengthBeats || 4);
    const barsCount = maxBeats / beatsPerBar;
    if (project.activeDrumPatternId) {
      scheduleDrumPattern(project.activeDrumPatternId, 0.02, barsCount);
    }
    if (project.activeMidiPatternId) {
      scheduleMidiPattern(project.activeMidiPatternId, 0.02, barsCount);
    }
  } else {
    const anyTrackSolo = project.tracks.some((t) => t.solo);
    for (const clip of project.clips) {
      const track = project.tracks.find((t) => t.id === clip.trackId);
      if (track) {
        const trackAudible = !track.muted && (!anyTrackSolo || track.solo);
        if (!trackAudible) continue;
      }
      const clipStartSec = 0.02 + clip.startBar * secPerBar;
      if (clip.kind === 'drum') {
        scheduleDrumPattern(clip.sourceId, clipStartSec, clip.lengthBars);
      } else if (clip.kind === 'midi') {
        scheduleMidiPattern(clip.sourceId, clipStartSec, clip.lengthBars, track?.mixerChannelId);
      } else if (clip.kind === 'audio') {
        const rawBuf = audioBuffers.get(clip.sourceId);
        if (rawBuf) {
          const buf =
            clip.voiceFx && Math.abs(clip.voiceFx.pitchSemitones) >= 0.1
              ? getPitchShiftedBuffer(offline, rawBuf, clip.voiceFx.pitchSemitones)
              : rawBuf;
          const src = offline.createBufferSource();
          src.buffer = buf;
          const trimStart = clip.trimStartSec || 0;
          const trimEnd = clip.trimEndSec || buf.duration;
          const playDur = Math.min(
            Math.max(0.05, trimEnd - trimStart),
            clip.lengthBars * secPerBar
          );
          const gain = offline.createGain();
          const clipGain = clip.gain ?? 1.0;
          const fadeIn = clip.fadeInSec || 0.005;
          const fadeOut = clip.fadeOutSec || 0.01;
          gain.gain.setValueAtTime(0.001, clipStartSec);
          gain.gain.linearRampToValueAtTime(clipGain, clipStartSec + fadeIn);
          gain.gain.setValueAtTime(clipGain, Math.max(clipStartSec + fadeIn, clipStartSec + playDur - fadeOut));
          gain.gain.linearRampToValueAtTime(0.0001, clipStartSec + playDur);

          const dest = getDest(track?.mixerChannelId || 'ch_audio');
          src.connect(gain);
          if (clip.voiceFx) {
            buildVoiceFxChain(
              offline,
              gain,
              dest,
              clip.voiceFx,
              clipStartSec,
              playDur,
              reverbImpulse,
              reverbNode
            );
          } else {
            gain.connect(dest);
          }
          src.start(clipStartSec, trimStart, playDur);
        }
      }
    }
  }

  if (onProgress) onProgress(0.5);
  const renderedBuffer = await offline.startRendering();
  if (onProgress) onProgress(0.88);
  const wavBlob = encodeAudioBufferToWav(renderedBuffer);
  if (onProgress) onProgress(1.0);

  return {
    blob: wavBlob,
    durationSec: renderedBuffer.duration,
    buffer: renderedBuffer,
  };
}
