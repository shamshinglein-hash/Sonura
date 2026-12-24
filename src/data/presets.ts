import {
  AccentThemeId,
  DrumLane,
  DrumPattern,
  InstrumentCategory,
  InstrumentConfig,
  MasteringConfig,
  MasteringPresetId,
  MidiPattern,
  MixerChannelState,
  PlaylistClip,
  PlaylistTrack,
  StudioProject,
  StudioSettings,
  VoiceFxConfig,
  VoiceFxPresetId,
} from '../types/studio';

export const ACCENT_THEMES: Record<
  AccentThemeId,
  {
    label: string;
    accent: string;
    hover: string;
    soft: string;
    text: string;
  }
> = {
  amber: {
    label: 'Studio Amber',
    accent: '#F59E0B',
    hover: '#D97706',
    soft: 'rgba(245, 158, 11, 0.16)',
    text: '#FCD34D',
  },
  emerald: {
    label: 'Signal Emerald',
    accent: '#10B981',
    hover: '#059669',
    soft: 'rgba(16, 185, 129, 0.16)',
    text: '#6EE7B7',
  },
  cobalt: {
    label: 'Console Cobalt',
    accent: '#3B82F6',
    hover: '#2563EB',
    soft: 'rgba(59, 130, 246, 0.16)',
    text: '#93C5FD',
  },
  crimson: {
    label: 'Analog Crimson',
    accent: '#EF4444',
    hover: '#DC2626',
    soft: 'rgba(239, 68, 68, 0.16)',
    text: '#FCA5A5',
  },
  violet: {
    label: 'Synth Violet',
    accent: '#8B5CF6',
    hover: '#7C3AED',
    soft: 'rgba(139, 92, 246, 0.16)',
    text: '#C4B5FD',
  },
};

export const DEFAULT_SETTINGS: StudioSettings = {
  accentTheme: 'amber',
  gridContrast: 'subtle',
  metronomeEnabled: false,
  metronomeVolume: 0.55,
  autoSaveEnabled: true,
  audioLatencyMode: 'balanced',
  selectedInputDeviceId: 'default',
  countInBars: 0,
  orientationMode: 'auto',
};

export interface MasteringPresetItem {
  id: MasteringPresetId;
  name: string;
  description: string;
  config: MasteringConfig;
}

export const DEFAULT_MASTERING: MasteringConfig = {
  enabled: true,
  presetId: 'balanced',
  lowBoostDb: 0.8,
  clarityDb: 1.0,
  airDb: 1.6,
  warmthDrive: 0.08,
  compThreshold: -10,
  compRatio: 4.5,
  makeupGain: 1.0,
  limiterCeilingDb: -1.2,
};

export const MASTERING_PRESETS: MasteringPresetItem[] = [
  {
    id: 'balanced',
    name: 'Balanced Studio',
    description: 'Clean headroom with gentle clarity & safety limiting',
    config: { ...DEFAULT_MASTERING },
  },
  {
    id: 'streaming',
    name: 'Streaming Loud (-14 LUFS)',
    description: 'Punchy commercial loudness tuned for Spotify/YouTube/Apple',
    config: {
      enabled: true,
      presetId: 'streaming',
      lowBoostDb: 1.5,
      clarityDb: 1.8,
      airDb: 2.4,
      warmthDrive: 0.14,
      compThreshold: -14,
      compRatio: 5.5,
      makeupGain: 1.15,
      limiterCeilingDb: -0.8,
    },
  },
  {
    id: 'club-bass',
    name: 'Club & 808 Heavy',
    description: 'Deep sub weight & hard-hitting low-end punch for Trap/Gengetone',
    config: {
      enabled: true,
      presetId: 'club-bass',
      lowBoostDb: 3.4,
      clarityDb: 1.4,
      airDb: 1.8,
      warmthDrive: 0.22,
      compThreshold: -16,
      compRatio: 6.5,
      makeupGain: 1.2,
      limiterCeilingDb: -0.5,
    },
  },
  {
    id: 'afro-warm',
    name: 'Afro & Bongo Warmth',
    description: 'Silky midrange, warm sub pocket, and smooth analog glue',
    config: {
      enabled: true,
      presetId: 'afro-warm',
      lowBoostDb: 2.0,
      clarityDb: 1.6,
      airDb: 2.1,
      warmthDrive: 0.18,
      compThreshold: -12,
      compRatio: 4.0,
      makeupGain: 1.1,
      limiterCeilingDb: -1.0,
    },
  },
  {
    id: 'drill-punch',
    name: 'Drill Aggressive Punch',
    description: 'Tight sub control with crisp hi-hat & snare snap',
    config: {
      enabled: true,
      presetId: 'drill-punch',
      lowBoostDb: 2.8,
      clarityDb: 2.4,
      airDb: 2.6,
      warmthDrive: 0.26,
      compThreshold: -17,
      compRatio: 7.0,
      makeupGain: 1.22,
      limiterCeilingDb: -0.5,
    },
  },
  {
    id: 'gospel-wide',
    name: 'Gospel Open Clarity',
    description: 'Natural dynamics for piano, vocals, and organ harmonies',
    config: {
      enabled: true,
      presetId: 'gospel-wide',
      lowBoostDb: 1.0,
      clarityDb: 2.0,
      airDb: 2.8,
      warmthDrive: 0.1,
      compThreshold: -11,
      compRatio: 3.2,
      makeupGain: 1.08,
      limiterCeilingDb: -1.0,
    },
  },
  {
    id: 'boombap-tape',
    name: 'Boom Bap Tape Glue',
    description: 'Vintage analog saturation with rounded highs and thick drums',
    config: {
      enabled: true,
      presetId: 'boombap-tape',
      lowBoostDb: 2.2,
      clarityDb: 0.8,
      airDb: -0.6,
      warmthDrive: 0.34,
      compThreshold: -15,
      compRatio: 5.0,
      makeupGain: 1.14,
      limiterCeilingDb: -0.9,
    },
  },
];

export interface VoiceFxPresetItem {
  id: VoiceFxPresetId;
  name: string;
  description: string;
  config: VoiceFxConfig;
}

export const VOICE_FX_PRESETS: VoiceFxPresetItem[] = [
  {
    id: 'clean',
    name: 'Clean Studio',
    description: 'Natural vocal clarity with low-rumble filter',
    config: {
      presetId: 'clean',
      pitchSemitones: 0,
      toneMode: 'clean',
      robotAmount: 0,
      chorusAmount: 0,
      driveAmount: 0,
      echoAmount: 0.08,
      reverbAmount: 0.12,
    },
  },
  {
    id: 'studio-pop',
    name: 'Pop Vocal Doubler',
    description: 'Crisp presence boost, stereo doubler, and lush tail',
    config: {
      presetId: 'studio-pop',
      pitchSemitones: 0,
      toneMode: 'bright',
      robotAmount: 0,
      chorusAmount: 0.45,
      driveAmount: 0.12,
      echoAmount: 0.22,
      reverbAmount: 0.32,
    },
  },
  {
    id: 'afro-smooth',
    name: 'Afro / Bongo Silk',
    description: 'Silky tropical vocal sheen, subtle width, and melodic delay',
    config: {
      presetId: 'afro-smooth',
      pitchSemitones: 0,
      toneMode: 'warm',
      robotAmount: 0,
      chorusAmount: 0.35,
      driveAmount: 0.1,
      echoAmount: 0.32,
      reverbAmount: 0.38,
    },
  },
  {
    id: 'trap-gloss',
    name: 'Trap / Drill Gloss',
    description: 'Cutting modern rap vocal bite with dark hall echo',
    config: {
      presetId: 'trap-gloss',
      pitchSemitones: 0,
      toneMode: 'bright',
      robotAmount: 0,
      chorusAmount: 0.22,
      driveAmount: 0.24,
      echoAmount: 0.3,
      reverbAmount: 0.34,
    },
  },
  {
    id: 'gospel-choir',
    name: 'Gospel Cathedral',
    description: 'Wide choir-style stereo spread and lush cathedral reverb',
    config: {
      presetId: 'gospel-choir',
      pitchSemitones: 0,
      toneMode: 'warm',
      robotAmount: 0,
      chorusAmount: 0.62,
      driveAmount: 0.08,
      echoAmount: 0.2,
      reverbAmount: 0.65,
    },
  },
  {
    id: 'gengetone-hype',
    name: 'Gengetone Club Hype',
    description: 'Forward punchy chant tone with crisp grit and slap delay',
    config: {
      presetId: 'gengetone-hype',
      pitchSemitones: 0,
      toneMode: 'bright',
      robotAmount: 0,
      chorusAmount: 0.28,
      driveAmount: 0.35,
      echoAmount: 0.26,
      reverbAmount: 0.22,
    },
  },
  {
    id: 'chipmunk',
    name: 'High Pitch (+6 st)',
    description: 'Tempo-locked pitched-up vocal chop / chipmunk FX',
    config: {
      presetId: 'chipmunk',
      pitchSemitones: 6,
      toneMode: 'bright',
      robotAmount: 0,
      chorusAmount: 0.25,
      driveAmount: 0.08,
      echoAmount: 0.18,
      reverbAmount: 0.24,
    },
  },
  {
    id: 'deep-voice',
    name: 'Deep Pitch (-5 st)',
    description: 'Dark, heavy pitch-shifted vocal without slowing down',
    config: {
      presetId: 'deep-voice',
      pitchSemitones: -5,
      toneMode: 'warm',
      robotAmount: 0,
      chorusAmount: 0.18,
      driveAmount: 0.28,
      echoAmount: 0.15,
      reverbAmount: 0.28,
    },
  },
  {
    id: 'robot',
    name: 'Robot Vocoder',
    description: 'Metallic ring-modulated cyber voice',
    config: {
      presetId: 'robot',
      pitchSemitones: 0,
      toneMode: 'bright',
      robotAmount: 0.82,
      chorusAmount: 0.4,
      driveAmount: 0.25,
      echoAmount: 0.28,
      reverbAmount: 0.22,
    },
  },
  {
    id: 'radio',
    name: 'Vintage Radio',
    description: 'Lo-fi telephone bandpass with warm analog grit',
    config: {
      presetId: 'radio',
      pitchSemitones: 0,
      toneMode: 'radio',
      robotAmount: 0,
      chorusAmount: 0,
      driveAmount: 0.38,
      echoAmount: 0.12,
      reverbAmount: 0.08,
    },
  },
  {
    id: 'megaphone',
    name: 'Megaphone Drive',
    description: 'Aggressive distorted PA/megaphone vocal shout',
    config: {
      presetId: 'megaphone',
      pitchSemitones: 0,
      toneMode: 'megaphone',
      robotAmount: 0.15,
      chorusAmount: 0,
      driveAmount: 0.72,
      echoAmount: 0.25,
      reverbAmount: 0.15,
    },
  },
  {
    id: 'dreamy',
    name: 'Dreamy Ethereal',
    description: 'Wide atmospheric chorus, long echo, and deep hall',
    config: {
      presetId: 'dreamy',
      pitchSemitones: 0,
      toneMode: 'warm',
      robotAmount: 0,
      chorusAmount: 0.65,
      driveAmount: 0.05,
      echoAmount: 0.48,
      reverbAmount: 0.68,
    },
  },
];

export interface InstrumentPreset {
  id: string;
  name: string;
  category: InstrumentCategory;
  description: string;
  color: string;
  config: Omit<InstrumentConfig, 'id' | 'mixerChannelId'>;
}

export const INSTRUMENT_CATEGORIES: { id: InstrumentCategory; label: string }[] = [
  { id: 'piano', label: 'Piano' },
  { id: 'synth', label: 'Synthesizer' },
  { id: 'bass', label: 'Bass' },
  { id: 'drums', label: 'Drums' },
  { id: '808', label: '808 Sounds' },
  { id: 'guitar', label: 'Guitar' },
  { id: 'pad', label: 'Pad' },
  { id: 'fx', label: 'Sound FX' },
];

export const INSTRUMENT_PRESETS: InstrumentPreset[] = [
  // Piano
  {
    id: 'piano-realistic',
    name: 'Realistic Concert Grand',
    category: 'piano',
    description: 'Multi-harmonic acoustic concert grand with felt hammer attack & natural string decay',
    color: '#2563EB',
    config: {
      name: 'Realistic Concert Grand',
      category: 'piano',
      presetId: 'piano-realistic',
      waveform: 'triangle',
      subWaveform: 'sine',
      attack: 0.005,
      decay: 1.15,
      sustain: 0.22,
      release: 0.72,
      filterCutoff: 5400,
      filterResonance: 1.1,
      detune: 5,
      drive: 0.06,
      glide: 0,
      volume: 0.88,
      color: '#2563EB',
    },
  },
  {
    id: 'piano-gospel',
    name: 'Gospel Bright Grand',
    category: 'piano',
    description: 'Rich cutting acoustic grand voiced for extended gospel & hip hop chords',
    color: '#6366F1',
    config: {
      name: 'Gospel Bright Grand',
      category: 'piano',
      presetId: 'piano-gospel',
      waveform: 'triangle',
      subWaveform: 'sine',
      attack: 0.004,
      decay: 0.95,
      sustain: 0.34,
      release: 0.68,
      filterCutoff: 6800,
      filterResonance: 1.3,
      detune: 7,
      drive: 0.1,
      glide: 0,
      volume: 0.88,
      color: '#6366F1',
    },
  },
  {
    id: 'piano-grand',
    name: 'Studio Grand Piano',
    category: 'piano',
    description: 'Warm expressive acoustic keys with soft hammer transient',
    color: '#3B82F6',
    config: {
      name: 'Studio Grand Piano',
      category: 'piano',
      presetId: 'piano-grand',
      waveform: 'triangle',
      subWaveform: 'sine',
      attack: 0.006,
      decay: 0.75,
      sustain: 0.25,
      release: 0.58,
      filterCutoff: 4500,
      filterResonance: 1.2,
      detune: 4,
      drive: 0.08,
      glide: 0,
      volume: 0.86,
      color: '#3B82F6',
    },
  },
  {
    id: 'piano-rhodes',
    name: 'Electric Tine EP (Amapiano/Lo-Fi)',
    category: 'piano',
    description: 'Bell-like electric Rhodes piano ideal for Amapiano, Boom Bap & Bongo chords',
    color: '#60A5FA',
    config: {
      name: 'Electric Tine EP',
      category: 'piano',
      presetId: 'piano-rhodes',
      waveform: 'sine',
      subWaveform: 'triangle',
      attack: 0.008,
      decay: 0.85,
      sustain: 0.38,
      release: 0.65,
      filterCutoff: 3600,
      filterResonance: 2.0,
      detune: 8,
      drive: 0.14,
      glide: 0,
      volume: 0.86,
      color: '#60A5FA',
    },
  },
  // Synthesizer
  {
    id: 'synth-pluck',
    name: 'Neon Pluck Lead',
    category: 'synth',
    description: 'Crisp detuned sawtooth pluck with snappy filter decay',
    color: '#F59E0B',
    config: {
      name: 'Neon Pluck Lead',
      category: 'synth',
      presetId: 'synth-pluck',
      waveform: 'sawtooth',
      subWaveform: 'square',
      attack: 0.005,
      decay: 0.28,
      sustain: 0.18,
      release: 0.25,
      filterCutoff: 3600,
      filterResonance: 3.5,
      detune: 16,
      drive: 0.18,
      glide: 0.02,
      volume: 0.78,
      color: '#F59E0B',
    },
  },
  {
    id: 'synth-supersaw',
    name: 'Wide Horizon Lead',
    category: 'synth',
    description: 'Thick dual-oscillator analog synth lead for hooks',
    color: '#FBBF24',
    config: {
      name: 'Wide Horizon Lead',
      category: 'synth',
      presetId: 'synth-supersaw',
      waveform: 'sawtooth',
      subWaveform: 'sawtooth',
      attack: 0.015,
      decay: 0.35,
      sustain: 0.75,
      release: 0.4,
      filterCutoff: 6800,
      filterResonance: 2.2,
      detune: 24,
      drive: 0.15,
      glide: 0.04,
      volume: 0.76,
      color: '#FBBF24',
    },
  },
  // Bass
  {
    id: 'bass-reese',
    name: 'Deep Analog Bass',
    category: 'bass',
    description: 'Fat detuned low-end bass with warm low-pass filter',
    color: '#10B981',
    config: {
      name: 'Deep Analog Bass',
      category: 'bass',
      presetId: 'bass-reese',
      waveform: 'sawtooth',
      subWaveform: 'sine',
      attack: 0.01,
      decay: 0.25,
      sustain: 0.8,
      release: 0.2,
      filterCutoff: 680,
      filterResonance: 2.8,
      detune: 14,
      drive: 0.3,
      glide: 0.05,
      volume: 0.88,
      color: '#10B981',
    },
  },
  {
    id: 'bass-fm-slap',
    name: 'Punchy Synth Bass',
    category: 'bass',
    description: 'Tight square-triangle house bassline',
    color: '#34D399',
    config: {
      name: 'Punchy Synth Bass',
      category: 'bass',
      presetId: 'bass-fm-slap',
      waveform: 'square',
      subWaveform: 'triangle',
      attack: 0.004,
      decay: 0.22,
      sustain: 0.4,
      release: 0.14,
      filterCutoff: 950,
      filterResonance: 4.0,
      detune: 6,
      drive: 0.22,
      glide: 0.02,
      volume: 0.86,
      color: '#34D399',
    },
  },
  // Drums (Melodic Percussion / Kit)
  {
    id: 'drums-kit-synth',
    name: 'Chromatic Drum Kit',
    category: 'drums',
    description: 'Pitched electronic tom, kick, and percussive hits across keys',
    color: '#F97316',
    config: {
      name: 'Chromatic Drum Kit',
      category: 'drums',
      presetId: 'drums-kit-synth',
      waveform: 'triangle',
      subWaveform: 'sine',
      attack: 0.002,
      decay: 0.18,
      sustain: 0.05,
      release: 0.15,
      filterCutoff: 2800,
      filterResonance: 2.5,
      detune: 2,
      drive: 0.28,
      glide: 0,
      volume: 0.9,
      color: '#F97316',
    },
  },
  // 808 Sounds
  {
    id: '808-trap-sub',
    name: '808 Trap Sub',
    category: '808',
    description: 'Heavy pitch-dropping 808 bass with harmonic saturation and glide',
    color: '#EF4444',
    config: {
      name: '808 Trap Sub',
      category: '808',
      presetId: '808-trap-sub',
      waveform: 'sine',
      subWaveform: 'triangle',
      attack: 0.003,
      decay: 0.75,
      sustain: 0.35,
      release: 0.35,
      filterCutoff: 420,
      filterResonance: 1.8,
      detune: 0,
      drive: 0.45,
      glide: 0.08,
      volume: 0.92,
      color: '#EF4444',
    },
  },
  {
    id: '808-distorted',
    name: '808 Overdrive Spinz',
    category: '808',
    description: 'Aggressive distorted 808 that cuts through phone speakers',
    color: '#F87171',
    config: {
      name: '808 Overdrive Spinz',
      category: '808',
      presetId: '808-distorted',
      waveform: 'triangle',
      subWaveform: 'sine',
      attack: 0.002,
      decay: 0.85,
      sustain: 0.3,
      release: 0.3,
      filterCutoff: 900,
      filterResonance: 2.4,
      detune: 0,
      drive: 0.72,
      glide: 0.06,
      volume: 0.88,
      color: '#F87171',
    },
  },
  {
    id: 'bass-logdrum',
    name: 'Amapiano Log Drum',
    category: '808',
    description: 'Percussive woody Amapiano log drum with sub-bass weight',
    color: '#FB7185',
    config: {
      name: 'Amapiano Log Drum',
      category: '808',
      presetId: 'bass-logdrum',
      waveform: 'triangle',
      subWaveform: 'sine',
      attack: 0.002,
      decay: 0.38,
      sustain: 0.08,
      release: 0.22,
      filterCutoff: 760,
      filterResonance: 2.8,
      detune: 0,
      drive: 0.36,
      glide: 0.03,
      volume: 0.94,
      color: '#FB7185',
    },
  },
  // Guitar
  {
    id: 'guitar-acoustic',
    name: 'Realistic Acoustic Guitar',
    category: 'guitar',
    description: 'Warm nylon/steel guitar body resonance for Bongo, Afro & Reggae chords',
    color: '#F472B6',
    config: {
      name: 'Realistic Acoustic Guitar',
      category: 'guitar',
      presetId: 'guitar-acoustic',
      waveform: 'triangle',
      subWaveform: 'sawtooth',
      attack: 0.004,
      decay: 0.72,
      sustain: 0.14,
      release: 0.45,
      filterCutoff: 2900,
      filterResonance: 1.5,
      detune: 4,
      drive: 0.08,
      glide: 0,
      volume: 0.84,
      color: '#F472B6',
    },
  },
  {
    id: 'guitar-clean',
    name: 'Clean Electric Guitar',
    category: 'guitar',
    description: 'Warm picked electric guitar ideal for Reggae skanks, Trap & Gospel',
    color: '#EC4899',
    config: {
      name: 'Clean Electric Guitar',
      category: 'guitar',
      presetId: 'guitar-clean',
      waveform: 'sawtooth',
      subWaveform: 'triangle',
      attack: 0.004,
      decay: 0.58,
      sustain: 0.15,
      release: 0.38,
      filterCutoff: 2500,
      filterResonance: 1.8,
      detune: 6,
      drive: 0.14,
      glide: 0,
      volume: 0.82,
      color: '#EC4899',
    },
  },
  {
    id: 'guitar-afro',
    name: 'Afro & Bongo Plucked Guitar',
    category: 'guitar',
    description: 'Tight percussive highlife/bongo guitar plucks for East & West African grooves',
    color: '#DB2777',
    config: {
      name: 'Afro & Bongo Plucked Guitar',
      category: 'guitar',
      presetId: 'guitar-afro',
      waveform: 'triangle',
      subWaveform: 'sawtooth',
      attack: 0.003,
      decay: 0.38,
      sustain: 0.06,
      release: 0.25,
      filterCutoff: 3400,
      filterResonance: 2.1,
      detune: 5,
      drive: 0.1,
      glide: 0,
      volume: 0.85,
      color: '#DB2777',
    },
  },
  // Pad
  {
    id: 'pad-velvet',
    name: 'Velvet Horizon Pad',
    category: 'pad',
    description: 'Lush slow-attack atmospheric chord pad',
    color: '#8B5CF6',
    config: {
      name: 'Velvet Horizon Pad',
      category: 'pad',
      presetId: 'pad-velvet',
      waveform: 'sawtooth',
      subWaveform: 'triangle',
      attack: 0.42,
      decay: 0.9,
      sustain: 0.82,
      release: 1.25,
      filterCutoff: 1900,
      filterResonance: 1.5,
      detune: 28,
      drive: 0.06,
      glide: 0.03,
      volume: 0.72,
      color: '#8B5CF6',
    },
  },
  // Sound FX
  {
    id: 'fx-riser-sweep',
    name: 'Synth FX Sweep & Zap',
    category: 'fx',
    description: 'Resonant pitch-sweeping FX hits and transitions',
    color: '#06B6D4',
    config: {
      name: 'Synth FX Sweep & Zap',
      category: 'fx',
      presetId: 'fx-riser-sweep',
      waveform: 'square',
      subWaveform: 'sawtooth',
      attack: 0.02,
      decay: 0.65,
      sustain: 0.25,
      release: 0.7,
      filterCutoff: 5200,
      filterResonance: 10.5,
      detune: 35,
      drive: 0.35,
      glide: 0.18,
      volume: 0.75,
      color: '#06B6D4',
    },
  },
];

export function createEmptySteps(activeIndices: number[] = []): { active: boolean; velocity: number }[] {
  return Array.from({ length: 16 }, (_, idx) => ({
    active: activeIndices.includes(idx),
    velocity: activeIndices.includes(idx) ? (idx % 4 === 0 ? 0.95 : 0.78) : 0.8,
  }));
}

export function createDefaultDrumLanes(preset: 'trap' | 'house' | 'lofi' | 'empty' = 'trap'): DrumLane[] {
  const map: Record<'trap' | 'house' | 'lofi' | 'empty', Record<string, number[]>> = {
    trap: {
      kick: [0, 6, 10],
      snare: [4, 12],
      closedHat: [0, 2, 4, 6, 8, 9, 10, 12, 14, 15],
      openHat: [14],
      clap: [4, 12],
      perc: [3, 11],
      rim: [7],
      sub808: [0, 6, 10],
    },
    house: {
      kick: [0, 4, 8, 12],
      snare: [4, 12],
      closedHat: [2, 6, 10, 14],
      openHat: [2, 10],
      clap: [4, 12],
      perc: [7, 15],
      rim: [3, 11],
      sub808: [0, 8],
    },
    lofi: {
      kick: [0, 7, 10],
      snare: [4, 12],
      closedHat: [0, 2, 4, 6, 8, 10, 12, 14],
      openHat: [],
      clap: [],
      perc: [11, 15],
      rim: [4, 14],
      sub808: [0, 10],
    },
    empty: {
      kick: [],
      snare: [],
      closedHat: [],
      openHat: [],
      clap: [],
      perc: [],
      rim: [],
      sub808: [],
    },
  };

  const p = map[preset];
  return [
    {
      id: 'kick',
      name: 'Kick Drum',
      shortName: 'KICK',
      color: '#EF4444',
      volume: 0.95,
      pan: 0,
      muted: false,
      solo: false,
      pitch: 0,
      decay: 1,
      steps: createEmptySteps(p.kick),
    },
    {
      id: 'snare',
      name: 'Snare',
      shortName: 'SNARE',
      color: '#F59E0B',
      volume: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      pitch: 0,
      decay: 1,
      steps: createEmptySteps(p.snare),
    },
    {
      id: 'closedHat',
      name: 'Closed Hat',
      shortName: 'CHH',
      color: '#10B981',
      volume: 0.72,
      pan: 0.15,
      muted: false,
      solo: false,
      pitch: 0,
      decay: 1,
      steps: createEmptySteps(p.closedHat),
    },
    {
      id: 'openHat',
      name: 'Open Hat',
      shortName: 'OHH',
      color: '#06B6D4',
      volume: 0.68,
      pan: -0.15,
      muted: false,
      solo: false,
      pitch: 0,
      decay: 1,
      steps: createEmptySteps(p.openHat),
    },
    {
      id: 'clap',
      name: 'Studio Clap',
      shortName: 'CLAP',
      color: '#EC4899',
      volume: 0.78,
      pan: 0,
      muted: false,
      solo: false,
      pitch: 0,
      decay: 1,
      steps: createEmptySteps(p.clap),
    },
    {
      id: 'perc',
      name: 'Shaker / Perc',
      shortName: 'PERC',
      color: '#8B5CF6',
      volume: 0.62,
      pan: 0.25,
      muted: false,
      solo: false,
      pitch: 0,
      decay: 1,
      steps: createEmptySteps(p.perc),
    },
    {
      id: 'rim',
      name: 'Rimshot',
      shortName: 'RIM',
      color: '#3B82F6',
      volume: 0.65,
      pan: -0.22,
      muted: false,
      solo: false,
      pitch: 0,
      decay: 1,
      steps: createEmptySteps(p.rim),
    },
    {
      id: 'sub808',
      name: '808 Punch',
      shortName: '808',
      color: '#F97316',
      volume: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      pitch: 0,
      decay: 1.1,
      steps: createEmptySteps(p.sub808),
    },
  ];
}

export function createProjectFromTemplate(
  template: 'trap' | 'lofi' | 'house' | 'blank',
  name?: string
): StudioProject {
  const now = Date.now();
  const id = `proj_${now}_${Math.random().toString(36).slice(2, 7)}`;

  const bpmMap = {
    trap: 132,
    lofi: 84,
    house: 124,
    blank: 120,
  };

  const titleMap = {
    trap: 'Midnight Pulse 808',
    lofi: 'Rainy Tape Keys',
    house: 'Velvet Club 124',
    blank: 'Untitled Session',
  };

  const mixerChannels: MixerChannelState[] = [
    {
      id: 'master',
      name: 'Master',
      color: '#F59E0B',
      isMaster: true,
      volume: 0.92,
      pan: 0,
      muted: false,
      solo: false,
      eqLow: 0,
      eqMid: 0,
      eqHigh: 0,
      reverbSend: 0,
      delaySend: 0,
      drive: 0,
    },
    {
      id: 'ch_drums',
      name: 'Drums Bus',
      color: '#EF4444',
      volume: 0.9,
      pan: 0,
      muted: false,
      solo: false,
      eqLow: 1.5,
      eqMid: 0,
      eqHigh: 1.0,
      reverbSend: 0.12,
      delaySend: 0.0,
      drive: 0.08,
    },
    {
      id: 'ch_keys',
      name: 'Keys / Lead',
      color: '#3B82F6',
      volume: 0.82,
      pan: -0.08,
      muted: false,
      solo: false,
      eqLow: -1.5,
      eqMid: 1.0,
      eqHigh: 1.5,
      reverbSend: 0.28,
      delaySend: 0.22,
      drive: 0.05,
    },
    {
      id: 'ch_bass',
      name: 'Bass / 808',
      color: '#10B981',
      volume: 0.88,
      pan: 0,
      muted: false,
      solo: false,
      eqLow: 2.0,
      eqMid: -1.0,
      eqHigh: -2.0,
      reverbSend: 0,
      delaySend: 0,
      drive: 0.2,
    },
    {
      id: 'ch_pad',
      name: 'Pad / Vox',
      color: '#8B5CF6',
      volume: 0.74,
      pan: 0.1,
      muted: false,
      solo: false,
      eqLow: -2.0,
      eqMid: 0,
      eqHigh: 2.0,
      reverbSend: 0.42,
      delaySend: 0.18,
      drive: 0,
    },
    {
      id: 'ch_audio',
      name: 'Audio Rec',
      color: '#EC4899',
      volume: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      eqLow: 0,
      eqMid: 0.5,
      eqHigh: 1.0,
      reverbSend: 0.18,
      delaySend: 0.12,
      drive: 0,
    },
  ];

  const pianoPreset =
    template === 'lofi'
      ? INSTRUMENT_PRESETS.find((p) => p.id === 'piano-rhodes')!
      : INSTRUMENT_PRESETS.find((p) => p.id === 'synth-pluck')!;
  const bassPreset =
    template === 'trap'
      ? INSTRUMENT_PRESETS.find((p) => p.id === '808-trap-sub')!
      : INSTRUMENT_PRESETS.find((p) => p.id === 'bass-reese')!;
  const padPreset = INSTRUMENT_PRESETS.find((p) => p.id === 'pad-velvet')!;

  const instruments: InstrumentConfig[] = [
    {
      ...pianoPreset.config,
      id: 'inst_1',
      mixerChannelId: 'ch_keys',
    },
    {
      ...bassPreset.config,
      id: 'inst_2',
      mixerChannelId: 'ch_bass',
    },
    {
      ...padPreset.config,
      id: 'inst_3',
      mixerChannelId: 'ch_pad',
    },
  ];

  const drumPatternA: DrumPattern = {
    id: 'dp_1',
    name: 'Beat A (Main)',
    swing: template === 'lofi' ? 0.18 : 0.06,
    lanes: createDefaultDrumLanes(template === 'blank' ? 'empty' : template),
  };

  const drumPatternB: DrumPattern = {
    id: 'dp_2',
    name: 'Beat B (Break)',
    swing: 0.05,
    lanes: createDefaultDrumLanes('empty'),
  };

  const midiPatternMain: MidiPattern = {
    id: 'mp_1',
    name: template === 'lofi' ? 'Rhodes Chords' : 'Synth Melody',
    instrumentId: 'inst_1',
    lengthBeats: 4,
    notes:
      template === 'blank'
        ? []
        : template === 'lofi'
          ? [
              { id: 'n1', pitch: 60, startBeat: 0, durationBeats: 1.75, velocity: 0.78 },
              { id: 'n2', pitch: 63, startBeat: 0, durationBeats: 1.75, velocity: 0.74 },
              { id: 'n3', pitch: 67, startBeat: 0, durationBeats: 1.75, velocity: 0.72 },
              { id: 'n4', pitch: 70, startBeat: 0, durationBeats: 1.75, velocity: 0.7 },
              { id: 'n5', pitch: 58, startBeat: 2, durationBeats: 1.75, velocity: 0.76 },
              { id: 'n6', pitch: 62, startBeat: 2, durationBeats: 1.75, velocity: 0.72 },
              { id: 'n7', pitch: 65, startBeat: 2, durationBeats: 1.75, velocity: 0.7 },
              { id: 'n8', pitch: 69, startBeat: 2, durationBeats: 1.75, velocity: 0.68 },
            ]
          : [
              { id: 'n1', pitch: 60, startBeat: 0, durationBeats: 0.5, velocity: 0.85 },
              { id: 'n2', pitch: 63, startBeat: 0.75, durationBeats: 0.5, velocity: 0.8 },
              { id: 'n3', pitch: 67, startBeat: 1.5, durationBeats: 0.5, velocity: 0.88 },
              { id: 'n4', pitch: 70, startBeat: 2, durationBeats: 0.75, velocity: 0.82 },
              { id: 'n5', pitch: 67, startBeat: 3, durationBeats: 0.5, velocity: 0.76 },
              { id: 'n6', pitch: 63, startBeat: 3.5, durationBeats: 0.5, velocity: 0.72 },
            ],
  };

  const midiPatternBass: MidiPattern = {
    id: 'mp_2',
    name: template === 'trap' ? '808 Bassline' : 'Sub Groove',
    instrumentId: 'inst_2',
    lengthBeats: 4,
    notes:
      template === 'blank'
        ? []
        : [
            { id: 'b1', pitch: 36, startBeat: 0, durationBeats: 1.25, velocity: 0.92 },
            { id: 'b2', pitch: 36, startBeat: 1.5, durationBeats: 0.75, velocity: 0.85 },
            { id: 'b3', pitch: 39, startBeat: 2.5, durationBeats: 0.75, velocity: 0.88 },
            { id: 'b4', pitch: 43, startBeat: 3.25, durationBeats: 0.75, velocity: 0.82 },
          ],
  };

  const tracks: PlaylistTrack[] = [
    { id: 'trk_1', name: 'Drums', color: '#EF4444', mixerChannelId: 'ch_drums', muted: false, solo: false },
    { id: 'trk_2', name: 'Lead / Keys', color: '#3B82F6', mixerChannelId: 'ch_keys', muted: false, solo: false },
    { id: 'trk_3', name: 'Bass / 808', color: '#10B981', mixerChannelId: 'ch_bass', muted: false, solo: false },
    { id: 'trk_4', name: 'Audio / Vox', color: '#EC4899', mixerChannelId: 'ch_audio', muted: false, solo: false },
  ];

  const clips: PlaylistClip[] =
    template === 'blank'
      ? []
      : [
          { id: 'c1', trackId: 'trk_1', kind: 'drum', sourceId: 'dp_1', name: 'Beat A (Main)', color: '#EF4444', startBar: 0, lengthBars: 1 },
          { id: 'c2', trackId: 'trk_1', kind: 'drum', sourceId: 'dp_1', name: 'Beat A (Main)', color: '#EF4444', startBar: 1, lengthBars: 1 },
          { id: 'c3', trackId: 'trk_1', kind: 'drum', sourceId: 'dp_1', name: 'Beat A (Main)', color: '#EF4444', startBar: 2, lengthBars: 1 },
          { id: 'c4', trackId: 'trk_1', kind: 'drum', sourceId: 'dp_1', name: 'Beat A (Main)', color: '#EF4444', startBar: 3, lengthBars: 1 },
          { id: 'c5', trackId: 'trk_2', kind: 'midi', sourceId: 'mp_1', name: midiPatternMain.name, color: '#3B82F6', startBar: 0, lengthBars: 1 },
          { id: 'c6', trackId: 'trk_2', kind: 'midi', sourceId: 'mp_1', name: midiPatternMain.name, color: '#3B82F6', startBar: 1, lengthBars: 1 },
          { id: 'c7', trackId: 'trk_2', kind: 'midi', sourceId: 'mp_1', name: midiPatternMain.name, color: '#3B82F6', startBar: 2, lengthBars: 1 },
          { id: 'c8', trackId: 'trk_2', kind: 'midi', sourceId: 'mp_1', name: midiPatternMain.name, color: '#3B82F6', startBar: 3, lengthBars: 1 },
          { id: 'c9', trackId: 'trk_3', kind: 'midi', sourceId: 'mp_2', name: midiPatternBass.name, color: '#10B981', startBar: 1, lengthBars: 1 },
          { id: 'c10', trackId: 'trk_3', kind: 'midi', sourceId: 'mp_2', name: midiPatternBass.name, color: '#10B981', startBar: 2, lengthBars: 1 },
          { id: 'c11', trackId: 'trk_3', kind: 'midi', sourceId: 'mp_2', name: midiPatternBass.name, color: '#10B981', startBar: 3, lengthBars: 1 },
        ];

  return {
    id,
    name: name || titleMap[template],
    bpm: bpmMap[template],
    timeSignatureNumerator: 4,
    timeSignatureDenominator: 4,
    totalBars: 16,
    loopEnabled: true,
    loopStartBar: 0,
    loopEndBar: 4,
    playbackMode: 'pattern',
    activeDrumPatternId: 'dp_1',
    activeMidiPatternId: 'mp_1',
    activeInstrumentId: 'inst_1',
    drumPatterns: [drumPatternA, drumPatternB],
    midiPatterns: [midiPatternMain, midiPatternBass],
    instruments,
    tracks,
    clips,
    audioAssets: [],
    mixerChannels,
    mastering: { ...DEFAULT_MASTERING },
    createdAt: now,
    updatedAt: now,
  };
}

export interface ChordPadDef {
  id: string;
  label: string;
  shortName: string;
  guitarNotes: number[];
  pianoNotes: number[];
}

export interface ChordProgressionDef {
  id: string;
  name: string;
  genreTag: string;
  style: 'guitar' | 'piano';
  chords: {
    name: string;
    startBeat: number;
    durationBeats: number;
    notes: number[];
    strumStepBeat?: number;
  }[];
  lengthBeats: number;
}

export const CHORD_PADS: ChordPadDef[] = [
  { id: 'cm', label: 'C Minor (i)', shortName: 'Cm', guitarNotes: [48, 55, 60, 63, 67], pianoNotes: [48, 60, 63, 67, 70] },
  { id: 'ab', label: 'Ab Major 7', shortName: 'Abmaj7', guitarNotes: [44, 51, 56, 60, 67], pianoNotes: [44, 56, 60, 63, 67] },
  { id: 'fm', label: 'F Minor 7', shortName: 'Fm7', guitarNotes: [41, 48, 53, 56, 63], pianoNotes: [41, 53, 56, 60, 63] },
  { id: 'g7', label: 'G7 Dominant', shortName: 'G7', guitarNotes: [43, 50, 53, 59, 62], pianoNotes: [43, 55, 59, 62, 65] },
  { id: 'am', label: 'A Minor 7', shortName: 'Am7', guitarNotes: [45, 52, 57, 60, 64, 67], pianoNotes: [45, 57, 60, 64, 67] },
  { id: 'f', label: 'F Major 9', shortName: 'Fmaj9', guitarNotes: [41, 48, 53, 57, 60, 67], pianoNotes: [41, 53, 57, 60, 64, 67] },
  { id: 'c', label: 'C Major', shortName: 'C', guitarNotes: [48, 52, 55, 60, 64], pianoNotes: [48, 60, 64, 67] },
  { id: 'g', label: 'G Major', shortName: 'G', guitarNotes: [43, 50, 55, 59, 67], pianoNotes: [43, 55, 59, 62, 67] },
  { id: 'dm', label: 'D Minor 9', shortName: 'Dm9', guitarNotes: [50, 57, 60, 64, 69], pianoNotes: [50, 57, 60, 64, 69] },
  { id: 'bb', label: 'Bb Major 7', shortName: 'Bbmaj7', guitarNotes: [46, 53, 58, 62, 65], pianoNotes: [46, 58, 62, 65, 69] },
  { id: 'em', label: 'E Minor 7', shortName: 'Em7', guitarNotes: [40, 47, 52, 55, 62, 67], pianoNotes: [52, 59, 62, 67, 71] },
  { id: 'gospel_pass', label: 'Gospel 11th (G11/F)', shortName: 'F/G11', guitarNotes: [43, 53, 57, 60, 65], pianoNotes: [43, 53, 57, 60, 64, 67] },
];

export const CHORD_PROGRESSIONS: ChordProgressionDef[] = [
  {
    id: 'prog_bongo_guitar',
    name: 'Bongo & Afro Guitar Progression (Em - C - G - D)',
    genreTag: 'Modern Bongo / Afrobeats',
    style: 'guitar',
    lengthBeats: 16,
    chords: [
      { name: 'Em7', startBeat: 0, durationBeats: 3.5, notes: [52, 59, 62, 67, 71], strumStepBeat: 0.06 },
      { name: 'Cmaj7', startBeat: 4, durationBeats: 3.5, notes: [48, 55, 60, 64, 67], strumStepBeat: 0.06 },
      { name: 'G', startBeat: 8, durationBeats: 3.5, notes: [43, 50, 55, 59, 67], strumStepBeat: 0.06 },
      { name: 'Dsus4', startBeat: 12, durationBeats: 3.5, notes: [50, 57, 62, 66, 67], strumStepBeat: 0.06 },
    ],
  },
  {
    id: 'prog_reggae_skank',
    name: 'Reggae One-Drop Guitar Skank (Am - Dm - Am - E7)',
    genreTag: 'Reggae',
    style: 'guitar',
    lengthBeats: 8,
    chords: [
      { name: 'Am', startBeat: 0.5, durationBeats: 0.35, notes: [57, 60, 64, 69], strumStepBeat: 0.03 },
      { name: 'Am', startBeat: 1.5, durationBeats: 0.35, notes: [57, 60, 64, 69], strumStepBeat: 0.03 },
      { name: 'Dm', startBeat: 2.5, durationBeats: 0.35, notes: [53, 57, 62, 65], strumStepBeat: 0.03 },
      { name: 'Dm', startBeat: 3.5, durationBeats: 0.35, notes: [53, 57, 62, 65], strumStepBeat: 0.03 },
      { name: 'Am', startBeat: 4.5, durationBeats: 0.35, notes: [57, 60, 64, 69], strumStepBeat: 0.03 },
      { name: 'Am', startBeat: 5.5, durationBeats: 0.35, notes: [57, 60, 64, 69], strumStepBeat: 0.03 },
      { name: 'E7', startBeat: 6.5, durationBeats: 0.35, notes: [52, 56, 59, 62], strumStepBeat: 0.03 },
      { name: 'E7', startBeat: 7.5, durationBeats: 0.35, notes: [52, 56, 59, 62], strumStepBeat: 0.03 },
    ],
  },
  {
    id: 'prog_gospel_piano',
    name: 'Gospel Soul Piano (Fmaj9 - G11 - Em7 - Am9)',
    genreTag: 'Gospel',
    style: 'piano',
    lengthBeats: 16,
    chords: [
      { name: 'Fmaj9', startBeat: 0, durationBeats: 3.5, notes: [41, 53, 57, 60, 64, 67] },
      { name: 'G11', startBeat: 4, durationBeats: 3.5, notes: [43, 53, 57, 60, 62, 65] },
      { name: 'Em7', startBeat: 8, durationBeats: 3.5, notes: [40, 52, 55, 59, 62, 67] },
      { name: 'Am9', startBeat: 12, durationBeats: 3.5, notes: [45, 55, 59, 60, 64, 67] },
    ],
  },
  {
    id: 'prog_drill_piano',
    name: 'Dark Drill Minor Piano (Cm - Ab - Fm - G7)',
    genreTag: 'Drill / Trap',
    style: 'piano',
    lengthBeats: 8,
    chords: [
      { name: 'Cm', startBeat: 0, durationBeats: 1.75, notes: [48, 60, 63, 67] },
      { name: 'Ab', startBeat: 2, durationBeats: 1.75, notes: [44, 56, 60, 63] },
      { name: 'Fm', startBeat: 4, durationBeats: 1.75, notes: [41, 53, 56, 60] },
      { name: 'G7', startBeat: 6, durationBeats: 1.75, notes: [43, 55, 59, 62] },
    ],
  },
  {
    id: 'prog_amapiano_rhodes',
    name: 'Amapiano Deep Jazzy Chords (Fm9 - Bb13 - Ebmaj9 - C7#9)',
    genreTag: 'Amapiano',
    style: 'piano',
    lengthBeats: 16,
    chords: [
      { name: 'Fm9', startBeat: 0, durationBeats: 3.5, notes: [53, 56, 60, 63, 67] },
      { name: 'Bb13', startBeat: 4, durationBeats: 3.5, notes: [46, 56, 60, 62, 67] },
      { name: 'Ebmaj9', startBeat: 8, durationBeats: 3.5, notes: [51, 55, 58, 62, 65] },
      { name: 'C7alt', startBeat: 12, durationBeats: 3.5, notes: [48, 52, 58, 63, 68] },
    ],
  },
];

