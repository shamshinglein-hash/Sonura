import {
  DemoBeatGenreId,
  DrumLaneId,
  MasteringPresetId,
  MidiNote,
  PlaylistClip,
  StudioProject,
  VoiceFxConfig,
  VoiceFxPresetId,
} from '../types/studio';
import {
  DEFAULT_MASTERING,
  INSTRUMENT_PRESETS,
  MASTERING_PRESETS,
  VOICE_FX_PRESETS,
} from '../data/presets';
import { applyDemoBeatIntoProject, getDemoBeatById } from '../data/demoBeats';
import { decodeBlobToAudioAsset } from './OfflineRenderer';
import { soundEngine } from './SoundEngine';
import { saveAudioBlob } from '../storage/projectStorage';

export type AiVoicePersonaId = 'Zephyr' | 'Kore' | 'Fenrir' | 'Puck' | 'Charon';

export interface AiLyricsResponse {
  title: string;
  genre: DemoBeatGenreId;
  bpm: number;
  keySignature: string;
  moodTip: string;
  lyrics: string;
}

export interface AiChordSpec {
  startBeat: number;
  durationBeats: number;
  pitches: number[];
  velocity?: number;
  strumStepBeat?: number;
}

export interface AiBassSpec {
  pitch: number;
  startBeat: number;
  durationBeats: number;
  velocity?: number;
}

export interface AiSongBlueprint {
  title: string;
  genre: DemoBeatGenreId;
  bpm: number;
  swing: number;
  keySignature: string;
  leadInstrumentPresetId: string;
  bassInstrumentPresetId: string;
  recommendedVoiceFx: VoiceFxPresetId;
  recommendedMaster: MasteringPresetId;
  drumSteps: Record<DrumLaneId, number[]>;
  chordsLengthBeats: number;
  chords: AiChordSpec[];
  bassNotes: AiBassSpec[];
  leadVocalScript: string;
  adlibVocalScript: string;
  vocalStyleDirection: string;
  producerNotes: string;
}

export interface AiVoiceSynthesisResponse {
  audioBlob: Blob;
  voiceName: string;
  duetVoiceName?: string;
}

const API_BASE = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''
).replace(/\/+$/, '');

function isNativeCapacitorApp(): boolean {
  const cap = (
    window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }
  ).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  if (!API_BASE && isNativeCapacitorApp()) {
    throw new Error(
      'This APK was built without VITE_API_BASE_URL. Use offline Beat Maker, Demo Beats, Instruments, Mixer, and WAV Export, or set VITE_API_BASE_URL in GitHub Repository Variables to enable cloud AI Voice & Lyrics.'
    );
  }
  const targetUrl = API_BASE ? `${API_BASE}${url}` : url;
  const res = await fetch(targetUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Server request failed (${res.status})`);
  }
  return data;
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

export async function fetchAiLyrics(params: {
  topic: string;
  genre: DemoBeatGenreId;
  mood?: string;
  language?: string;
}): Promise<AiLyricsResponse> {
  return postJson<AiLyricsResponse>('/api/ai/lyrics', params);
}

export async function fetchAiSongBlueprint(params: {
  title?: string;
  lyrics: string;
  genre: DemoBeatGenreId;
  bpm?: number | null;
  instrumentFocus: 'auto' | 'guitar' | 'piano';
  voiceStyleNotes?: string;
  voiceMode: 'single' | 'duet';
}): Promise<AiSongBlueprint> {
  return postJson<AiSongBlueprint>('/api/ai/song-blueprint', params);
}

export async function fetchAiGeneratedVoice(params: {
  vocalScript: string;
  adlibVocalScript?: string;
  styleDirection: string;
  voiceMode: 'single' | 'duet';
  voiceName: AiVoicePersonaId;
  duetVoiceName?: AiVoicePersonaId;
  language?: string;
}): Promise<AiVoiceSynthesisResponse> {
  const raw = await postJson<{
    audioBase64: string;
    mimeType: string;
    voiceName: string;
    duetVoiceName?: string;
  }>('/api/ai/generate-voice', params);

  return {
    audioBlob: base64ToBlob(raw.audioBase64, raw.mimeType || 'audio/wav'),
    voiceName: raw.voiceName,
    duetVoiceName: raw.duetVoiceName,
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export async function buildAiSongProject(params: {
  currentProject: StudioProject;
  blueprint: AiSongBlueprint;
  vocalWavBlob: Blob;
  voiceFxPresetOverride?: VoiceFxPresetId | 'auto';
}): Promise<{
  project: StudioProject;
  vocalAssetId: string;
  vocalDurationSec: number;
  vocalBars: number;
  songBars: number;
  appliedVoiceFx: VoiceFxPresetId;
  appliedMaster: MasteringPresetId;
}> {
  const { currentProject, blueprint, vocalWavBlob, voiceFxPresetOverride } = params;
  const def = getDemoBeatById(blueprint.genre);
  const baseProject = applyDemoBeatIntoProject(currentProject, blueprint.genre);
  const bpm = clamp(Math.round(blueprint.bpm || def.bpm), 55, 185);
  const swing = clamp(Number(blueprint.swing ?? def.swing), 0, 0.35);

  // Decode Gemini WAV vocal track & save to IndexedDB + live SoundEngine buffer cache
  const ctx = soundEngine.getContext();
  const vocalTitle = (blueprint.title || def.title).trim();
  const { asset, buffer, wavBlob } = await decodeBlobToAudioAsset(
    vocalWavBlob,
    `${vocalTitle} (AI Vocal)`,
    ctx
  );
  await saveAudioBlob(asset.id, wavBlob);
  soundEngine.setAudioBuffer(asset.id, buffer);

  // Customize instruments if Gemini chose valid preset IDs
  const leadPreset =
    INSTRUMENT_PRESETS.find((p) => p.id === blueprint.leadInstrumentPresetId) ||
    INSTRUMENT_PRESETS.find((p) => p.id === def.leadInstrumentPresetId) ||
    INSTRUMENT_PRESETS[0];
  const bassPreset =
    INSTRUMENT_PRESETS.find((p) => p.id === blueprint.bassInstrumentPresetId) ||
    INSTRUMENT_PRESETS.find((p) => p.id === def.bassInstrumentPresetId) ||
    INSTRUMENT_PRESETS[0];

  const instruments = baseProject.instruments.map((inst) => {
    if (inst.id === 'inst_1') {
      return { ...leadPreset.config, id: inst.id, mixerChannelId: inst.mixerChannelId };
    }
    if (inst.id === 'inst_2') {
      return { ...bassPreset.config, id: inst.id, mixerChannelId: inst.mixerChannelId };
    }
    return inst;
  });

  // Customize 16-step drum pattern from AI blueprint (falling back safely per lane)
  const drumPatterns = baseProject.drumPatterns.map((dp) => {
    if (dp.id !== 'dp_1') return dp;
    return {
      ...dp,
      name: `${vocalTitle} Beat`,
      swing,
      lanes: dp.lanes.map((lane) => {
        const aiHits = blueprint.drumSteps?.[lane.id];
        if (!Array.isArray(aiHits)) return lane;
        const cleanHits = new Set(
          aiHits
            .map((h) => Math.round(Number(h)))
            .filter((h) => Number.isFinite(h) && h >= 0 && h < 16)
        );
        return {
          ...lane,
          steps: lane.steps.map((s, idx) => ({
            ...s,
            active: cleanHits.has(idx),
            velocity: cleanHits.has(idx) ? (idx % 4 === 0 ? 0.94 : 0.78) : 0.8,
          })),
        };
      }),
    };
  });

  // Build AI chord notes (mp_1)
  const chordLenBeats = blueprint.chordsLengthBeats === 8 ? 8 : 16;
  const aiChordNotes: MidiNote[] = [];
  if (Array.isArray(blueprint.chords) && blueprint.chords.length > 0) {
    blueprint.chords.forEach((ch, cIdx) => {
      const start = clamp(Number(ch.startBeat) || 0, 0, chordLenBeats - 0.25);
      const dur = clamp(Number(ch.durationBeats) || 1.5, 0.2, chordLenBeats - start);
      const vel = clamp(Number(ch.velocity) || 0.8, 0.4, 0.95);
      const strum = clamp(
        Number(ch.strumStepBeat ?? (leadPreset.category === 'guitar' ? 0.05 : 0.012)),
        0,
        0.09
      );
      const pitches = Array.isArray(ch.pitches) ? ch.pitches : [];
      pitches.forEach((rawPitch, nIdx) => {
        const pitch = clamp(Math.round(Number(rawPitch) || 60), 36, 92);
        const offset = nIdx * strum;
        const noteStart = Number((start + offset).toFixed(3));
        if (noteStart < chordLenBeats) {
          aiChordNotes.push({
            id: `aich_${cIdx}_${nIdx}`,
            pitch,
            startBeat: noteStart,
            durationBeats: Math.max(0.2, Number((dur - offset).toFixed(3))),
            velocity: clamp(vel - nIdx * 0.02, 0.45, 0.94),
          });
        }
      });
    });
  }

  // Build AI bassline notes (mp_2)
  const aiBassNotes: MidiNote[] = [];
  if (Array.isArray(blueprint.bassNotes) && blueprint.bassNotes.length > 0) {
    blueprint.bassNotes.forEach((bn, bIdx) => {
      const start = clamp(Number(bn.startBeat) || 0, 0, chordLenBeats - 0.2);
      const dur = clamp(Number(bn.durationBeats) || 0.75, 0.15, chordLenBeats - start);
      const pitch = clamp(Math.round(Number(bn.pitch) || 36), 24, 55);
      const vel = clamp(Number(bn.velocity) || 0.9, 0.5, 0.96);
      aiBassNotes.push({
        id: `aib_${bIdx}`,
        pitch,
        startBeat: Number(start.toFixed(3)),
        durationBeats: Number(dur.toFixed(3)),
        velocity: vel,
      });
    });
  }

  const midiPatterns = baseProject.midiPatterns.map((mp) => {
    if (mp.id === 'mp_1' && aiChordNotes.length > 0) {
      return {
        ...mp,
        name: `${leadPreset.config.name}`,
        lengthBeats: chordLenBeats,
        notes: aiChordNotes,
      };
    }
    if (mp.id === 'mp_2' && aiBassNotes.length > 0) {
      return {
        ...mp,
        name: `${bassPreset.config.name}`,
        lengthBeats: chordLenBeats,
        notes: aiBassNotes,
      };
    }
    return mp;
  });

  // Compute exact bar count so beat loops underneath the entire AI vocal performance
  const secPerBar = (60 / bpm) * (baseProject.timeSignatureNumerator || 4);
  const vocalBars = Math.max(4, Math.ceil((asset.durationSec + 0.35) / secPerBar));
  const songBars = Math.min(64, Math.max(8, Math.ceil(vocalBars / 4) * 4));

  const chordPattern = midiPatterns.find((m) => m.id === 'mp_1');
  const bassPattern = midiPatterns.find((m) => m.id === 'mp_2');
  const chordBars = Math.max(1, (chordPattern?.lengthBeats || 8) / 4);
  const bassBars = Math.max(1, (bassPattern?.lengthBeats || 8) / 4);

  const arrangedClips: PlaylistClip[] = [];
  for (let b = 0; b < songBars; b++) {
    arrangedClips.push({
      id: `cd_${b}`,
      trackId: 'trk_1',
      kind: 'drum',
      sourceId: 'dp_1',
      name: drumPatterns[0]?.name || `${def.genreLabel} Beat`,
      color: '#EF4444',
      startBar: b,
      lengthBars: 1,
    });
  }
  for (let b = 0; b < songBars; b += chordBars) {
    arrangedClips.push({
      id: `cm_${b}`,
      trackId: 'trk_2',
      kind: 'midi',
      sourceId: 'mp_1',
      name: chordPattern?.name || 'Chords',
      color: def.accentColor,
      startBar: b,
      lengthBars: Math.min(chordBars, songBars - b),
    });
  }
  for (let b = 0; b < songBars; b += bassBars) {
    arrangedClips.push({
      id: `cb_${b}`,
      trackId: 'trk_3',
      kind: 'midi',
      sourceId: 'mp_2',
      name: bassPattern?.name || 'Bassline',
      color: '#10B981',
      startBar: b,
      lengthBars: Math.min(bassBars, songBars - b),
    });
  }

  const targetVoiceFxId: VoiceFxPresetId =
    voiceFxPresetOverride && voiceFxPresetOverride !== 'auto'
      ? voiceFxPresetOverride
      : VOICE_FX_PRESETS.some((v) => v.id === blueprint.recommendedVoiceFx)
        ? blueprint.recommendedVoiceFx
        : def.recommendedVoiceFx;

  const voicePreset =
    VOICE_FX_PRESETS.find((v) => v.id === targetVoiceFxId) || VOICE_FX_PRESETS[1];
  const voiceFxConfig: VoiceFxConfig = { ...voicePreset.config };

  // Keep user mic clips intact, replace previous AI vocal clip so re-generations stay clean
  const preservedUserAudioClips = baseProject.clips.filter(
    (c) => c.kind === 'audio' && !c.id.startsWith('clip_ai_vox_')
  );

  const aiVocalClip: PlaylistClip = {
    id: `clip_ai_vox_${Date.now()}`,
    trackId: 'trk_4',
    kind: 'audio',
    sourceId: asset.id,
    name: `${vocalTitle} (AI Voice)`,
    color: '#EC4899',
    startBar: 0,
    lengthBars: vocalBars,
    trimStartSec: 0,
    trimEndSec: asset.durationSec,
    gain: 1.05,
    fadeInSec: 0.015,
    fadeOutSec: 0.06,
    voiceFx: voiceFxConfig,
  };

  const targetMasterId: MasteringPresetId = MASTERING_PRESETS.some(
    (m) => m.id === blueprint.recommendedMaster
  )
    ? blueprint.recommendedMaster
    : def.recommendedMaster;
  const masterPreset =
    MASTERING_PRESETS.find((m) => m.id === targetMasterId)?.config || DEFAULT_MASTERING;

  // Slightly highlight the Vocals mixer channel so the generated voice sits cleanly above the beat
  const mixerChannels = baseProject.mixerChannels.map((ch) =>
    ch.id === 'ch_audio'
      ? {
          ...ch,
          volume: 0.96,
          eqLow: -1.5,
          eqMid: 1.8,
          eqHigh: 2.2,
          reverbSend: 0.22,
          delaySend: 0.14,
          muted: false,
        }
      : ch
  );

  const nextProject: StudioProject = {
    ...baseProject,
    name: vocalTitle,
    bpm,
    totalBars: Math.max(16, songBars),
    loopEnabled: true,
    loopStartBar: 0,
    loopEndBar: songBars,
    playbackMode: 'song',
    drumPatterns,
    midiPatterns,
    instruments,
    clips: [...arrangedClips, ...preservedUserAudioClips, aiVocalClip],
    audioAssets: [...baseProject.audioAssets, asset],
    mixerChannels,
    mastering: { ...masterPreset, enabled: true },
    updatedAt: Date.now(),
  };

  return {
    project: nextProject,
    vocalAssetId: asset.id,
    vocalDurationSec: asset.durationSec,
    vocalBars,
    songBars,
    appliedVoiceFx: voicePreset.id,
    appliedMaster: targetMasterId,
  };
}
