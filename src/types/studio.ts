export type NavSection =
  | 'home'
  | 'ai-studio'
  | 'beat-maker'
  | 'piano-roll'
  | 'playlist'
  | 'instruments'
  | 'mixer'
  | 'settings';

export type DemoBeatGenreId =
  | 'drill'
  | 'reggae'
  | 'gospel'
  | 'bongo'
  | 'afrobeats'
  | 'trap'
  | 'boombap'
  | 'gengetone'
  | 'hiphop'
  | 'amapiano';

export type AccentThemeId = 'amber' | 'emerald' | 'cobalt' | 'crimson' | 'violet';

export type InstrumentCategory =
  | 'piano'
  | 'synth'
  | 'bass'
  | 'drums'
  | '808'
  | 'guitar'
  | 'pad'
  | 'fx';

export type DrumLaneId =
  | 'kick'
  | 'snare'
  | 'closedHat'
  | 'openHat'
  | 'clap'
  | 'perc'
  | 'rim'
  | 'sub808';

export type OscillatorWave = 'sine' | 'triangle' | 'sawtooth' | 'square';

export type QuantizeGrid = '1/4' | '1/8' | '1/16' | '1/32' | '1/16T' | 'off';

export interface DrumStep {
  active: boolean;
  velocity: number; // 0..1
  pitchOffset?: number; // semitones
}

export interface DrumLane {
  id: DrumLaneId;
  name: string;
  shortName: string;
  color: string;
  volume: number; // 0..1
  pan: number; // -1..1
  muted: boolean;
  solo: boolean;
  pitch: number; // -12..12 semitones
  decay: number; // 0.1..2.0 multiplier
  steps: DrumStep[]; // length 16
}

export interface DrumPattern {
  id: string;
  name: string;
  swing: number; // 0..0.5
  lanes: DrumLane[];
}

export interface MidiNote {
  id: string;
  pitch: number; // MIDI note number (36=C2 .. 96=C7)
  startBeat: number; // in quarter-note beats (0..16+)
  durationBeats: number; // in beats
  velocity: number; // 0..1
}

export interface MidiPattern {
  id: string;
  name: string;
  instrumentId: string;
  lengthBeats: number; // e.g., 4, 8, 16
  notes: MidiNote[];
}

export interface InstrumentConfig {
  id: string;
  name: string;
  category: InstrumentCategory;
  presetId: string;
  waveform: OscillatorWave;
  subWaveform?: OscillatorWave;
  attack: number; // seconds 0.002..2.0
  decay: number; // seconds 0.02..2.0
  sustain: number; // 0..1
  release: number; // seconds 0.02..3.0
  filterCutoff: number; // Hz 80..18000
  filterResonance: number; // Q 0.5..18
  detune: number; // cents 0..50
  drive: number; // 0..1
  glide: number; // seconds 0..0.3
  volume: number; // 0..1
  mixerChannelId: string;
  color: string;
}

export interface AudioClipAsset {
  id: string;
  name: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  peaks: number[]; // normalized 0..1 waveform preview peaks (120 samples)
  /** Stored as base64 WAV or raw PCM blob in IndexedDB */
  mimeType: string;
  createdAt: number;
}

export type ClipKind = 'drum' | 'midi' | 'audio';

export type VoiceFxPresetId =
  | 'clean'
  | 'studio-pop'
  | 'afro-smooth'
  | 'trap-gloss'
  | 'gospel-choir'
  | 'gengetone-hype'
  | 'chipmunk'
  | 'deep-voice'
  | 'robot'
  | 'radio'
  | 'megaphone'
  | 'dreamy';

export type VoiceToneMode = 'clean' | 'warm' | 'bright' | 'radio' | 'megaphone';

export interface VoiceFxConfig {
  presetId: VoiceFxPresetId;
  pitchSemitones: number; // -12..12
  toneMode: VoiceToneMode;
  robotAmount: number; // 0..1
  chorusAmount: number; // 0..1
  driveAmount: number; // 0..1
  echoAmount: number; // 0..1
  reverbAmount: number; // 0..1
}

export interface PlaylistClip {
  id: string;
  trackId: string;
  kind: ClipKind;
  sourceId: string; // drumPatternId, midiPatternId, or audioClipAssetId
  name: string;
  color: string;
  startBar: number; // 0-indexed bars (supports fractional like 0.25)
  lengthBars: number; // duration in bars
  trimStartSec?: number; // for audio clips
  trimEndSec?: number; // for audio clips
  gain?: number; // 0..1.5 for audio clips
  fadeInSec?: number;
  fadeOutSec?: number;
  voiceFx?: VoiceFxConfig;
}

export interface PlaylistTrack {
  id: string;
  name: string;
  color: string;
  mixerChannelId: string;
  muted: boolean;
  solo: boolean;
}

export interface MixerChannelState {
  id: string;
  name: string;
  color: string;
  isMaster?: boolean;
  volume: number; // 0..1.25 (1.0 = 0dB)
  pan: number; // -1..1
  muted: boolean;
  solo: boolean;
  eqLow: number; // -12..12 dB
  eqMid: number; // -12..12 dB
  eqHigh: number; // -12..12 dB
  reverbSend: number; // 0..1
  delaySend: number; // 0..1
  drive: number; // 0..1
}

export type MasteringPresetId =
  | 'balanced'
  | 'streaming'
  | 'club-bass'
  | 'afro-warm'
  | 'drill-punch'
  | 'gospel-wide'
  | 'boombap-tape'
  | 'custom';

export interface MasteringConfig {
  enabled: boolean;
  presetId: MasteringPresetId;
  lowBoostDb: number; // -4..6 dB
  clarityDb: number; // -4..6 dB
  airDb: number; // -4..6 dB
  warmthDrive: number; // 0..0.6
  compThreshold: number; // -24..-2 dB
  compRatio: number; // 2..12
  makeupGain: number; // 0.7..1.4
  limiterCeilingDb: number; // -3..-0.2 dB
}

export interface StudioProject {
  id: string;
  name: string;
  bpm: number;
  timeSignatureNumerator: number; // 4
  timeSignatureDenominator: number; // 4
  totalBars: number;
  loopEnabled: boolean;
  loopStartBar: number;
  loopEndBar: number;
  playbackMode: 'pattern' | 'song';
  activeDrumPatternId: string;
  activeMidiPatternId: string;
  activeInstrumentId: string;
  drumPatterns: DrumPattern[];
  midiPatterns: MidiPattern[];
  instruments: InstrumentConfig[];
  tracks: PlaylistTrack[];
  clips: PlaylistClip[];
  audioAssets: AudioClipAsset[];
  mixerChannels: MixerChannelState[];
  mastering?: MasteringConfig;
  createdAt: number;
  updatedAt: number;
}

export interface StudioSettings {
  accentTheme: AccentThemeId;
  gridContrast: 'subtle' | 'high';
  metronomeEnabled: boolean;
  metronomeVolume: number; // 0..1
  autoSaveEnabled: boolean;
  audioLatencyMode: 'interactive' | 'balanced' | 'playback';
  selectedInputDeviceId: string;
  countInBars: 0 | 1;
  orientationMode: 'landscape' | 'auto';
}

export interface TransportState {
  isPlaying: boolean;
  isRecording: boolean;
  currentBeat: number; // floating-point beat position
  currentStep: number; // 0..15
  currentBar: number; // 1-indexed for display
}
