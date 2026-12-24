import {
  DemoBeatGenreId,
  DrumLane,
  DrumLaneId,
  DrumPattern,
  DrumStep,
  InstrumentConfig,
  MasteringPresetId,
  MidiNote,
  MidiPattern,
  MixerChannelState,
  PlaylistClip,
  PlaylistTrack,
  StudioProject,
  VoiceFxPresetId,
} from '../types/studio';
import {
  INSTRUMENT_PRESETS,
  MASTERING_PRESETS,
  DEFAULT_MASTERING,
} from './presets';

export interface DemoBeatDefinition {
  id: DemoBeatGenreId;
  title: string;
  genreLabel: string;
  bpm: number;
  swing: number;
  keySignature: string;
  description: string;
  accentColor: string;
  drumSteps: Record<DrumLaneId, number[]>;
  drumAccentSteps?: Partial<Record<DrumLaneId, Record<number, number>>>;
  leadInstrumentPresetId: string;
  bassInstrumentPresetId: string;
  padInstrumentPresetId: string;
  melodyName: string;
  melodyLengthBeats: number;
  melodyNotes: Omit<MidiNote, 'id'>[];
  bassName: string;
  bassLengthBeats: number;
  bassNotes: Omit<MidiNote, 'id'>[];
  recommendedVoiceFx: VoiceFxPresetId;
  recommendedMaster: MasteringPresetId;
}

function buildSteps(
  activeIndices: number[],
  velocityOverrides?: Record<number, number>
): DrumStep[] {
  return Array.from({ length: 16 }, (_, idx) => {
    const active = activeIndices.includes(idx);
    const vel = velocityOverrides?.[idx] ?? (idx % 4 === 0 ? 0.94 : 0.78);
    return { active, velocity: active ? vel : 0.8 };
  });
}

function buildChordNotes(
  chords: {
    startBeat: number;
    durationBeats: number;
    pitches: number[];
    velocity?: number;
    strumStepBeat?: number;
  }[]
): Omit<MidiNote, 'id'>[] {
  const out: Omit<MidiNote, 'id'>[] = [];
  for (const chord of chords) {
    const strum = chord.strumStepBeat || 0;
    chord.pitches.forEach((pitch, idx) => {
      const offset = idx * strum;
      out.push({
        pitch,
        startBeat: Number((chord.startBeat + offset).toFixed(3)),
        durationBeats: Math.max(0.15, Number((chord.durationBeats - offset).toFixed(3))),
        velocity: Math.max(0.45, Math.min(0.96, (chord.velocity ?? 0.78) - idx * 0.02)),
      });
    });
  }
  return out;
}

export const DEMO_BEATS: DemoBeatDefinition[] = [
  {
    id: 'drill',
    title: 'Midnight UK / NY Drill',
    genreLabel: 'Drill',
    bpm: 142,
    swing: 0.05,
    keySignature: 'C Minor',
    description: 'Skippy drill hats, delayed snare bounce, dark concert piano chords, and sliding 808 sub.',
    accentColor: '#EF4444',
    drumSteps: {
      kick: [0, 10, 14],
      snare: [4, 11],
      closedHat: [0, 3, 6, 8, 9, 10, 12, 15],
      openHat: [14],
      clap: [4, 11],
      perc: [7, 13],
      rim: [2, 15],
      sub808: [0, 10, 14],
    },
    drumAccentSteps: {
      closedHat: { 0: 0.9, 3: 0.65, 6: 0.85, 8: 0.55, 9: 0.75, 10: 0.92, 12: 0.8, 15: 0.6 },
    },
    leadInstrumentPresetId: 'piano-realistic',
    bassInstrumentPresetId: '808-trap-sub',
    padInstrumentPresetId: 'pad-velvet',
    melodyName: 'Dark Drill Piano',
    melodyLengthBeats: 8,
    melodyNotes: buildChordNotes([
      { startBeat: 0, durationBeats: 1.75, pitches: [48, 60, 63, 67], velocity: 0.84 },
      { startBeat: 2, durationBeats: 1.75, pitches: [44, 56, 60, 63], velocity: 0.8 },
      { startBeat: 4, durationBeats: 1.75, pitches: [41, 53, 56, 60], velocity: 0.82 },
      { startBeat: 6, durationBeats: 1.5, pitches: [43, 55, 59, 62], velocity: 0.85 },
      { startBeat: 7.5, durationBeats: 0.5, pitches: [72], velocity: 0.75 },
    ]),
    bassName: 'Drill 808 Glides',
    bassLengthBeats: 8,
    bassNotes: [
      { pitch: 36, startBeat: 0, durationBeats: 1.5, velocity: 0.95 },
      { pitch: 36, startBeat: 2.5, durationBeats: 0.75, velocity: 0.9 },
      { pitch: 44, startBeat: 3.5, durationBeats: 0.5, velocity: 0.88 },
      { pitch: 41, startBeat: 4, durationBeats: 1.5, velocity: 0.94 },
      { pitch: 48, startBeat: 6.5, durationBeats: 0.5, velocity: 0.86 },
      { pitch: 43, startBeat: 7.0, durationBeats: 0.75, velocity: 0.92 },
    ],
    recommendedVoiceFx: 'trap-gloss',
    recommendedMaster: 'drill-punch',
  },
  {
    id: 'reggae',
    title: 'Kingston One-Drop Reggae',
    genreLabel: 'Reggae',
    bpm: 76,
    swing: 0.14,
    keySignature: 'A Minor',
    description: 'Classic beat-3 one-drop kick & rim, off-beat clean guitar skank chords, and deep dub sub.',
    accentColor: '#10B981',
    drumSteps: {
      kick: [8],
      snare: [8],
      closedHat: [0, 2, 4, 6, 8, 10, 12, 14],
      openHat: [10],
      clap: [],
      perc: [3, 11, 15],
      rim: [8, 14],
      sub808: [],
    },
    drumAccentSteps: {
      closedHat: { 0: 0.78, 2: 0.5, 4: 0.82, 6: 0.5, 8: 0.88, 10: 0.55, 12: 0.82, 14: 0.5 },
    },
    leadInstrumentPresetId: 'guitar-clean',
    bassInstrumentPresetId: 'bass-reese',
    padInstrumentPresetId: 'piano-rhodes',
    melodyName: 'Reggae Guitar Skank',
    melodyLengthBeats: 8,
    melodyNotes: buildChordNotes([
      { startBeat: 0.5, durationBeats: 0.35, pitches: [57, 60, 64, 69], strumStepBeat: 0.025, velocity: 0.8 },
      { startBeat: 1.5, durationBeats: 0.35, pitches: [57, 60, 64, 69], strumStepBeat: 0.025, velocity: 0.76 },
      { startBeat: 2.5, durationBeats: 0.35, pitches: [53, 57, 62, 65], strumStepBeat: 0.025, velocity: 0.8 },
      { startBeat: 3.5, durationBeats: 0.35, pitches: [53, 57, 62, 65], strumStepBeat: 0.025, velocity: 0.76 },
      { startBeat: 4.5, durationBeats: 0.35, pitches: [57, 60, 64, 69], strumStepBeat: 0.025, velocity: 0.8 },
      { startBeat: 5.5, durationBeats: 0.35, pitches: [57, 60, 64, 69], strumStepBeat: 0.025, velocity: 0.76 },
      { startBeat: 6.5, durationBeats: 0.35, pitches: [52, 56, 59, 64], strumStepBeat: 0.025, velocity: 0.82 },
      { startBeat: 7.5, durationBeats: 0.35, pitches: [52, 56, 59, 64], strumStepBeat: 0.025, velocity: 0.78 },
    ]),
    bassName: 'Dub Sub Bassline',
    bassLengthBeats: 8,
    bassNotes: [
      { pitch: 45, startBeat: 0, durationBeats: 1.0, velocity: 0.92 },
      { pitch: 45, startBeat: 1.5, durationBeats: 0.75, velocity: 0.84 },
      { pitch: 40, startBeat: 2.5, durationBeats: 0.75, velocity: 0.86 },
      { pitch: 41, startBeat: 4, durationBeats: 1.25, velocity: 0.92 },
      { pitch: 43, startBeat: 6, durationBeats: 0.75, velocity: 0.88 },
      { pitch: 40, startBeat: 7, durationBeats: 0.75, velocity: 0.85 },
    ],
    recommendedVoiceFx: 'afro-smooth',
    recommendedMaster: 'afro-warm',
  },
  {
    id: 'gospel',
    title: 'Contemporary Gospel Soul',
    genreLabel: 'Gospel',
    bpm: 92,
    swing: 0.09,
    keySignature: 'F Major',
    description: 'Rich Gospel Bright Grand 9th & 11th chords, tight rimshot pocket, and warm walking bass.',
    accentColor: '#6366F1',
    drumSteps: {
      kick: [0, 7, 10],
      snare: [4, 12],
      closedHat: [0, 2, 4, 6, 8, 10, 12, 14],
      openHat: [14],
      clap: [4, 12],
      perc: [3, 11, 15],
      rim: [6, 14],
      sub808: [],
    },
    leadInstrumentPresetId: 'piano-gospel',
    bassInstrumentPresetId: 'bass-fm-slap',
    padInstrumentPresetId: 'pad-velvet',
    melodyName: 'Gospel Grand Chords',
    melodyLengthBeats: 16,
    melodyNotes: buildChordNotes([
      { startBeat: 0, durationBeats: 3.5, pitches: [41, 53, 57, 60, 64, 67], velocity: 0.82 },
      { startBeat: 4, durationBeats: 3.5, pitches: [43, 53, 57, 60, 62, 65], velocity: 0.8 },
      { startBeat: 8, durationBeats: 3.5, pitches: [40, 52, 55, 59, 62, 67], velocity: 0.8 },
      { startBeat: 12, durationBeats: 2.5, pitches: [45, 55, 59, 60, 64, 67], velocity: 0.84 },
      { startBeat: 14.5, durationBeats: 1.5, pitches: [48, 57, 60, 64, 69], velocity: 0.78 },
    ]),
    bassName: 'Gospel Pocket Bass',
    bassLengthBeats: 16,
    bassNotes: [
      { pitch: 41, startBeat: 0, durationBeats: 1.5, velocity: 0.9 },
      { pitch: 41, startBeat: 2.5, durationBeats: 1.0, velocity: 0.82 },
      { pitch: 43, startBeat: 4, durationBeats: 1.5, velocity: 0.9 },
      { pitch: 43, startBeat: 6.5, durationBeats: 1.0, velocity: 0.82 },
      { pitch: 40, startBeat: 8, durationBeats: 1.5, velocity: 0.88 },
      { pitch: 40, startBeat: 10.5, durationBeats: 1.0, velocity: 0.82 },
      { pitch: 45, startBeat: 12, durationBeats: 2.0, velocity: 0.92 },
      { pitch: 48, startBeat: 14.5, durationBeats: 1.25, velocity: 0.86 },
    ],
    recommendedVoiceFx: 'gospel-choir',
    recommendedMaster: 'gospel-wide',
  },
  {
    id: 'bongo',
    title: 'Modern Bongo Flava Groove',
    genreLabel: 'Modern Bongo',
    bpm: 100,
    swing: 0.08,
    keySignature: 'E Minor',
    description: 'East African Bongo Flava bounce with strummed acoustic guitar chords, shaker groove, and warm sub.',
    accentColor: '#EC4899',
    drumSteps: {
      kick: [0, 6, 8, 14],
      snare: [4, 12],
      closedHat: [0, 2, 4, 6, 8, 10, 12, 14],
      openHat: [10],
      clap: [4, 12],
      perc: [2, 6, 10, 14, 15],
      rim: [3, 9, 13],
      sub808: [0, 8],
    },
    leadInstrumentPresetId: 'guitar-afro',
    bassInstrumentPresetId: 'bass-reese',
    padInstrumentPresetId: 'piano-rhodes',
    melodyName: 'Bongo Acoustic Guitar',
    melodyLengthBeats: 16,
    melodyNotes: buildChordNotes([
      { startBeat: 0, durationBeats: 1.75, pitches: [52, 59, 62, 67, 71], strumStepBeat: 0.05, velocity: 0.82 },
      { startBeat: 2, durationBeats: 1.5, pitches: [52, 59, 62, 67], strumStepBeat: 0.04, velocity: 0.74 },
      { startBeat: 4, durationBeats: 1.75, pitches: [48, 55, 60, 64, 67], strumStepBeat: 0.05, velocity: 0.82 },
      { startBeat: 6, durationBeats: 1.5, pitches: [48, 55, 60, 64], strumStepBeat: 0.04, velocity: 0.74 },
      { startBeat: 8, durationBeats: 1.75, pitches: [43, 50, 55, 59, 67], strumStepBeat: 0.05, velocity: 0.82 },
      { startBeat: 10, durationBeats: 1.5, pitches: [43, 50, 55, 59], strumStepBeat: 0.04, velocity: 0.74 },
      { startBeat: 12, durationBeats: 1.75, pitches: [50, 57, 62, 66, 69], strumStepBeat: 0.05, velocity: 0.84 },
      { startBeat: 14, durationBeats: 1.5, pitches: [50, 57, 62, 66], strumStepBeat: 0.04, velocity: 0.76 },
    ]),
    bassName: 'Bongo Melodic Sub',
    bassLengthBeats: 16,
    bassNotes: [
      { pitch: 40, startBeat: 0, durationBeats: 1.5, velocity: 0.9 },
      { pitch: 40, startBeat: 2.5, durationBeats: 1.0, velocity: 0.84 },
      { pitch: 36, startBeat: 4, durationBeats: 1.5, velocity: 0.9 },
      { pitch: 36, startBeat: 6.5, durationBeats: 1.0, velocity: 0.84 },
      { pitch: 43, startBeat: 8, durationBeats: 1.5, velocity: 0.9 },
      { pitch: 43, startBeat: 10.5, durationBeats: 1.0, velocity: 0.84 },
      { pitch: 38, startBeat: 12, durationBeats: 1.5, velocity: 0.9 },
      { pitch: 42, startBeat: 14.5, durationBeats: 1.0, velocity: 0.85 },
    ],
    recommendedVoiceFx: 'afro-smooth',
    recommendedMaster: 'afro-warm',
  },
  {
    id: 'afrobeats',
    title: 'Lagos Afrobeats Bounce',
    genreLabel: 'Afro Beats',
    bpm: 106,
    swing: 0.08,
    keySignature: 'G Minor',
    description: 'Signature 3-3-2 Afrobeats rim clave, warm Rhodes/guitar plucks, and rolling sub groove.',
    accentColor: '#F59E0B',
    drumSteps: {
      kick: [0, 4, 8, 12],
      snare: [10],
      closedHat: [0, 2, 4, 6, 8, 10, 12, 14],
      openHat: [6, 14],
      clap: [4, 12],
      perc: [1, 5, 9, 13, 15],
      rim: [0, 3, 6, 10, 12],
      sub808: [0, 6, 10],
    },
    leadInstrumentPresetId: 'piano-rhodes',
    bassInstrumentPresetId: 'bass-reese',
    padInstrumentPresetId: 'guitar-afro',
    melodyName: 'Afrobeats Rhodes Chords',
    melodyLengthBeats: 8,
    melodyNotes: buildChordNotes([
      { startBeat: 0, durationBeats: 1.5, pitches: [55, 58, 62, 65], velocity: 0.8 },
      { startBeat: 1.75, durationBeats: 1.25, pitches: [55, 58, 62, 67], velocity: 0.74 },
      { startBeat: 4, durationBeats: 1.5, pitches: [51, 55, 58, 62], velocity: 0.8 },
      { startBeat: 5.75, durationBeats: 1.25, pitches: [53, 57, 60, 65], velocity: 0.76 },
    ]),
    bassName: 'Afro Rolling Sub',
    bassLengthBeats: 8,
    bassNotes: [
      { pitch: 43, startBeat: 0, durationBeats: 1.0, velocity: 0.92 },
      { pitch: 43, startBeat: 1.5, durationBeats: 0.75, velocity: 0.86 },
      { pitch: 46, startBeat: 2.75, durationBeats: 0.75, velocity: 0.84 },
      { pitch: 39, startBeat: 4, durationBeats: 1.25, velocity: 0.92 },
      { pitch: 41, startBeat: 6, durationBeats: 1.25, velocity: 0.88 },
    ],
    recommendedVoiceFx: 'afro-smooth',
    recommendedMaster: 'afro-warm',
  },
  {
    id: 'trap',
    title: 'Atlanta 808 Trap',
    genreLabel: 'Trap',
    bpm: 136,
    swing: 0.04,
    keySignature: 'C# Minor',
    description: 'Crispy rolling 16th hi-hats, hard clap & snare, neon synth melody, and booming 808 sub.',
    accentColor: '#F97316',
    drumSteps: {
      kick: [0, 6, 10],
      snare: [4, 12],
      closedHat: [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15],
      openHat: [14],
      clap: [4, 12],
      perc: [3, 11],
      rim: [7],
      sub808: [0, 6, 10],
    },
    drumAccentSteps: {
      closedHat: { 0: 0.92, 1: 0.52, 2: 0.78, 4: 0.88, 5: 0.48, 6: 0.78, 8: 0.9, 9: 0.5, 10: 0.82, 12: 0.9, 13: 0.55, 14: 0.78, 15: 0.65 },
    },
    leadInstrumentPresetId: 'synth-pluck',
    bassInstrumentPresetId: '808-trap-sub',
    padInstrumentPresetId: 'pad-velvet',
    melodyName: 'Trap Dark Pluck',
    melodyLengthBeats: 8,
    melodyNotes: [
      { pitch: 61, startBeat: 0, durationBeats: 0.5, velocity: 0.86 },
      { pitch: 64, startBeat: 0.5, durationBeats: 0.5, velocity: 0.82 },
      { pitch: 68, startBeat: 1.0, durationBeats: 0.5, velocity: 0.88 },
      { pitch: 69, startBeat: 1.5, durationBeats: 0.5, velocity: 0.8 },
      { pitch: 68, startBeat: 2.0, durationBeats: 1.0, velocity: 0.85 },
      { pitch: 64, startBeat: 3.0, durationBeats: 0.75, velocity: 0.78 },
      { pitch: 61, startBeat: 4.0, durationBeats: 0.5, velocity: 0.86 },
      { pitch: 64, startBeat: 4.5, durationBeats: 0.5, velocity: 0.82 },
      { pitch: 68, startBeat: 5.0, durationBeats: 0.5, velocity: 0.88 },
      { pitch: 73, startBeat: 5.5, durationBeats: 0.5, velocity: 0.9 },
      { pitch: 71, startBeat: 6.0, durationBeats: 1.25, velocity: 0.86 },
    ],
    bassName: '808 Trap Sub',
    bassLengthBeats: 8,
    bassNotes: [
      { pitch: 37, startBeat: 0, durationBeats: 1.5, velocity: 0.95 },
      { pitch: 37, startBeat: 1.5, durationBeats: 0.75, velocity: 0.88 },
      { pitch: 37, startBeat: 2.5, durationBeats: 1.0, velocity: 0.9 },
      { pitch: 45, startBeat: 4, durationBeats: 1.5, velocity: 0.94 },
      { pitch: 44, startBeat: 6, durationBeats: 1.5, velocity: 0.92 },
    ],
    recommendedVoiceFx: 'trap-gloss',
    recommendedMaster: 'club-bass',
  },
  {
    id: 'boombap',
    title: '90s Boom Bap Classics',
    genreLabel: 'Boom Bap',
    bpm: 90,
    swing: 0.24,
    keySignature: 'D Minor',
    description: 'Heavy vintage swing, dusty acoustic kick/snare pocket, chopped Rhodes stabs, and warm bass.',
    accentColor: '#A855F7',
    drumSteps: {
      kick: [0, 3, 7, 10],
      snare: [4, 12],
      closedHat: [0, 2, 4, 6, 8, 10, 12, 14],
      openHat: [14],
      clap: [],
      perc: [9, 15],
      rim: [4],
      sub808: [],
    },
    leadInstrumentPresetId: 'piano-rhodes',
    bassInstrumentPresetId: 'bass-reese',
    padInstrumentPresetId: 'piano-realistic',
    melodyName: 'Boom Bap Chopped Keys',
    melodyLengthBeats: 8,
    melodyNotes: buildChordNotes([
      { startBeat: 0, durationBeats: 0.75, pitches: [50, 57, 60, 64], velocity: 0.84 },
      { startBeat: 1.5, durationBeats: 0.5, pitches: [50, 57, 60, 64], velocity: 0.72 },
      { startBeat: 2.5, durationBeats: 1.0, pitches: [48, 55, 58, 62], velocity: 0.82 },
      { startBeat: 4.0, durationBeats: 0.75, pitches: [46, 53, 57, 60], velocity: 0.84 },
      { startBeat: 6.0, durationBeats: 1.25, pitches: [45, 52, 55, 61], velocity: 0.8 },
    ]),
    bassName: 'Dusty Boom Bap Bass',
    bassLengthBeats: 8,
    bassNotes: [
      { pitch: 38, startBeat: 0, durationBeats: 1.0, velocity: 0.92 },
      { pitch: 38, startBeat: 1.5, durationBeats: 0.5, velocity: 0.85 },
      { pitch: 43, startBeat: 2.5, durationBeats: 1.0, velocity: 0.88 },
      { pitch: 46, startBeat: 4, durationBeats: 1.25, velocity: 0.9 },
      { pitch: 45, startBeat: 6, durationBeats: 1.25, velocity: 0.88 },
    ],
    recommendedVoiceFx: 'radio',
    recommendedMaster: 'boombap-tape',
  },
  {
    id: 'gengetone',
    title: 'Nairobi Gengetone Club',
    genreLabel: 'Gengetone',
    bpm: 104,
    swing: 0.05,
    keySignature: 'F# Minor',
    description: 'High-energy Kenyan dembow club drums, sharp rim & perc bounce, hype synth pluck, and club 808.',
    accentColor: '#06B6D4',
    drumSteps: {
      kick: [0, 4, 8, 12],
      snare: [3, 6, 11, 14],
      closedHat: [0, 2, 4, 6, 8, 10, 12, 14],
      openHat: [6, 14],
      clap: [4, 12],
      perc: [3, 7, 11, 15],
      rim: [3, 6, 11, 14],
      sub808: [0, 3, 8, 11],
    },
    leadInstrumentPresetId: 'guitar-afro',
    bassInstrumentPresetId: '808-distorted',
    padInstrumentPresetId: 'synth-pluck',
    melodyName: 'Gengetone Club Stab',
    melodyLengthBeats: 8,
    melodyNotes: [
      { pitch: 66, startBeat: 0, durationBeats: 0.4, velocity: 0.9 },
      { pitch: 69, startBeat: 0.75, durationBeats: 0.4, velocity: 0.85 },
      { pitch: 73, startBeat: 1.5, durationBeats: 0.4, velocity: 0.9 },
      { pitch: 69, startBeat: 2.25, durationBeats: 0.4, velocity: 0.82 },
      { pitch: 66, startBeat: 3.0, durationBeats: 0.5, velocity: 0.88 },
      { pitch: 64, startBeat: 4.0, durationBeats: 0.4, velocity: 0.9 },
      { pitch: 69, startBeat: 4.75, durationBeats: 0.4, velocity: 0.84 },
      { pitch: 71, startBeat: 5.5, durationBeats: 0.5, velocity: 0.9 },
      { pitch: 69, startBeat: 6.5, durationBeats: 0.75, velocity: 0.86 },
    ],
    bassName: 'Gengetone Dembow 808',
    bassLengthBeats: 8,
    bassNotes: [
      { pitch: 42, startBeat: 0, durationBeats: 0.75, velocity: 0.95 },
      { pitch: 42, startBeat: 1.5, durationBeats: 0.75, velocity: 0.88 },
      { pitch: 42, startBeat: 2.5, durationBeats: 0.75, velocity: 0.9 },
      { pitch: 40, startBeat: 4, durationBeats: 0.75, velocity: 0.94 },
      { pitch: 45, startBeat: 5.5, durationBeats: 0.75, velocity: 0.88 },
      { pitch: 44, startBeat: 6.75, durationBeats: 0.75, velocity: 0.9 },
    ],
    recommendedVoiceFx: 'gengetone-hype',
    recommendedMaster: 'club-bass',
  },
  {
    id: 'hiphop',
    title: 'Modern West Hip Hop',
    genreLabel: 'Hip Hop',
    bpm: 94,
    swing: 0.1,
    keySignature: 'B Minor',
    description: 'Crisp knocking drums, expressive realistic grand piano melody, and deep analog bass.',
    accentColor: '#3B82F6',
    drumSteps: {
      kick: [0, 7, 10],
      snare: [4, 12],
      closedHat: [0, 2, 4, 6, 8, 10, 12, 14, 15],
      openHat: [14],
      clap: [4, 12],
      perc: [11],
      rim: [6],
      sub808: [0, 10],
    },
    leadInstrumentPresetId: 'piano-realistic',
    bassInstrumentPresetId: 'bass-reese',
    padInstrumentPresetId: 'pad-velvet',
    melodyName: 'Hip Hop Grand Piano',
    melodyLengthBeats: 8,
    melodyNotes: buildChordNotes([
      { startBeat: 0, durationBeats: 1.75, pitches: [47, 59, 62, 66], velocity: 0.86 },
      { startBeat: 2, durationBeats: 1.5, pitches: [43, 55, 59, 62], velocity: 0.82 },
      { startBeat: 4, durationBeats: 1.75, pitches: [45, 57, 61, 64], velocity: 0.84 },
      { startBeat: 6, durationBeats: 1.5, pitches: [42, 54, 57, 61], velocity: 0.8 },
    ]),
    bassName: 'Hip Hop Sub Groove',
    bassLengthBeats: 8,
    bassNotes: [
      { pitch: 35, startBeat: 0, durationBeats: 1.5, velocity: 0.92 },
      { pitch: 35, startBeat: 1.75, durationBeats: 0.75, velocity: 0.85 },
      { pitch: 43, startBeat: 2.5, durationBeats: 1.25, velocity: 0.88 },
      { pitch: 45, startBeat: 4, durationBeats: 1.5, velocity: 0.9 },
      { pitch: 42, startBeat: 6, durationBeats: 1.5, velocity: 0.88 },
    ],
    recommendedVoiceFx: 'studio-pop',
    recommendedMaster: 'streaming',
  },
  {
    id: 'amapiano',
    title: 'Johannesburg Amapiano Log Drum',
    genreLabel: 'Amapiano',
    bpm: 113,
    swing: 0.12,
    keySignature: 'F Minor',
    description: 'Four-on-the-floor kick, rolling 16th shakers, lush Rhodes 9th chords, and authentic Log Drum bass.',
    accentColor: '#FB7185',
    drumSteps: {
      kick: [0, 4, 8, 12],
      snare: [],
      closedHat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      openHat: [6, 14],
      clap: [4, 12],
      perc: [0, 2, 3, 5, 6, 8, 10, 11, 13, 14],
      rim: [3, 11, 15],
      sub808: [],
    },
    drumAccentSteps: {
      closedHat: {
        0: 0.82, 1: 0.42, 2: 0.68, 3: 0.45,
        4: 0.84, 5: 0.42, 6: 0.7, 7: 0.45,
        8: 0.82, 9: 0.42, 10: 0.68, 11: 0.45,
        12: 0.84, 13: 0.42, 14: 0.7, 15: 0.48,
      },
    },
    leadInstrumentPresetId: 'piano-rhodes',
    bassInstrumentPresetId: 'bass-logdrum',
    padInstrumentPresetId: 'pad-velvet',
    melodyName: 'Amapiano Deep Chords',
    melodyLengthBeats: 16,
    melodyNotes: buildChordNotes([
      { startBeat: 0, durationBeats: 3.5, pitches: [53, 56, 60, 63, 67], velocity: 0.8 },
      { startBeat: 4, durationBeats: 3.5, pitches: [46, 56, 60, 62, 67], velocity: 0.78 },
      { startBeat: 8, durationBeats: 3.5, pitches: [51, 55, 58, 62, 65], velocity: 0.78 },
      { startBeat: 12, durationBeats: 3.5, pitches: [48, 52, 58, 63, 68], velocity: 0.8 },
    ]),
    bassName: 'Amapiano Log Drum',
    bassLengthBeats: 16,
    bassNotes: [
      { pitch: 41, startBeat: 0, durationBeats: 0.45, velocity: 0.96 },
      { pitch: 41, startBeat: 0.75, durationBeats: 0.35, velocity: 0.88 },
      { pitch: 44, startBeat: 1.5, durationBeats: 0.45, velocity: 0.94 },
      { pitch: 41, startBeat: 2.5, durationBeats: 0.4, velocity: 0.9 },
      { pitch: 48, startBeat: 3.25, durationBeats: 0.45, velocity: 0.95 },
      { pitch: 46, startBeat: 4, durationBeats: 0.45, velocity: 0.94 },
      { pitch: 46, startBeat: 4.75, durationBeats: 0.35, velocity: 0.86 },
      { pitch: 43, startBeat: 5.5, durationBeats: 0.45, velocity: 0.92 },
      { pitch: 41, startBeat: 6.75, durationBeats: 0.5, velocity: 0.9 },
      { pitch: 39, startBeat: 8, durationBeats: 0.45, velocity: 0.96 },
      { pitch: 43, startBeat: 9.5, durationBeats: 0.45, velocity: 0.92 },
      { pitch: 46, startBeat: 10.5, durationBeats: 0.4, velocity: 0.9 },
      { pitch: 48, startBeat: 12, durationBeats: 0.45, velocity: 0.96 },
      { pitch: 44, startBeat: 13.5, durationBeats: 0.45, velocity: 0.9 },
      { pitch: 41, startBeat: 14.5, durationBeats: 0.45, velocity: 0.94 },
      { pitch: 43, startBeat: 15.25, durationBeats: 0.45, velocity: 0.92 },
    ],
    recommendedVoiceFx: 'afro-smooth',
    recommendedMaster: 'afro-warm',
  },
];

export function getDemoBeatById(beatId: DemoBeatGenreId): DemoBeatDefinition {
  return DEMO_BEATS.find((b) => b.id === beatId) || DEMO_BEATS[0];
}

function buildDrumLanesFromDef(def: DemoBeatDefinition): DrumLane[] {
  const laneMeta: {
    id: DrumLaneId;
    name: string;
    shortName: string;
    color: string;
    volume: number;
    pan: number;
    decay: number;
  }[] = [
    { id: 'kick', name: 'Kick Drum', shortName: 'KICK', color: '#EF4444', volume: 0.96, pan: 0, decay: 1.0 },
    { id: 'snare', name: 'Snare', shortName: 'SNARE', color: '#F59E0B', volume: 0.86, pan: 0, decay: 1.0 },
    { id: 'closedHat', name: 'Closed Hat', shortName: 'CHH', color: '#10B981', volume: 0.72, pan: 0.14, decay: 0.95 },
    { id: 'openHat', name: 'Open Hat', shortName: 'OHH', color: '#06B6D4', volume: 0.68, pan: -0.14, decay: 1.0 },
    { id: 'clap', name: 'Studio Clap', shortName: 'CLAP', color: '#EC4899', volume: 0.8, pan: 0, decay: 1.0 },
    { id: 'perc', name: 'Shaker / Perc', shortName: 'PERC', color: '#8B5CF6', volume: 0.65, pan: 0.24, decay: 1.0 },
    { id: 'rim', name: 'Rimshot', shortName: 'RIM', color: '#3B82F6', volume: 0.7, pan: -0.2, decay: 1.0 },
    { id: 'sub808', name: '808 Punch', shortName: '808', color: '#F97316', volume: 0.86, pan: 0, decay: 1.15 },
  ];

  return laneMeta.map((meta) => ({
    ...meta,
    muted: false,
    solo: false,
    pitch: 0,
    steps: buildSteps(def.drumSteps[meta.id] || [], def.drumAccentSteps?.[meta.id]),
  }));
}

function findPresetConfig(presetId: string) {
  return (
    INSTRUMENT_PRESETS.find((p) => p.id === presetId)?.config ||
    INSTRUMENT_PRESETS[0].config
  );
}

export function createProjectFromDemoBeat(
  beatId: DemoBeatGenreId,
  customName?: string
): StudioProject {
  const def = getDemoBeatById(beatId);
  const now = Date.now();
  const id = `proj_${now}_${Math.random().toString(36).slice(2, 7)}`;

  const leadCfg = findPresetConfig(def.leadInstrumentPresetId);
  const bassCfg = findPresetConfig(def.bassInstrumentPresetId);
  const padCfg = findPresetConfig(def.padInstrumentPresetId);

  const instruments: InstrumentConfig[] = [
    { ...leadCfg, id: 'inst_1', mixerChannelId: 'ch_keys' },
    { ...bassCfg, id: 'inst_2', mixerChannelId: 'ch_bass' },
    { ...padCfg, id: 'inst_3', mixerChannelId: 'ch_pad' },
  ];

  const drumPattern: DrumPattern = {
    id: 'dp_1',
    name: `${def.genreLabel} Groove`,
    swing: def.swing,
    lanes: buildDrumLanesFromDef(def),
  };

  const drumBreak: DrumPattern = {
    id: 'dp_2',
    name: `${def.genreLabel} Intro`,
    swing: def.swing,
    lanes: buildDrumLanesFromDef({
      ...def,
      drumSteps: {
        ...def.drumSteps,
        kick: [],
        sub808: [],
      },
    }),
  };

  const midiMelody: MidiPattern = {
    id: 'mp_1',
    name: def.melodyName,
    instrumentId: 'inst_1',
    lengthBeats: def.melodyLengthBeats,
    notes: def.melodyNotes.map((n, idx) => ({ ...n, id: `n_m_${idx}` })),
  };

  const midiBass: MidiPattern = {
    id: 'mp_2',
    name: def.bassName,
    instrumentId: 'inst_2',
    lengthBeats: def.bassLengthBeats,
    notes: def.bassNotes.map((n, idx) => ({ ...n, id: `n_b_${idx}` })),
  };

  const tracks: PlaylistTrack[] = [
    { id: 'trk_1', name: 'Drums', color: '#EF4444', mixerChannelId: 'ch_drums', muted: false, solo: false },
    { id: 'trk_2', name: 'Keys / Guitar', color: def.accentColor, mixerChannelId: 'ch_keys', muted: false, solo: false },
    { id: 'trk_3', name: 'Bass / 808', color: '#10B981', mixerChannelId: 'ch_bass', muted: false, solo: false },
    { id: 'trk_4', name: 'Vocals / Audio', color: '#EC4899', mixerChannelId: 'ch_audio', muted: false, solo: false },
  ];

  const melodyBars = Math.max(1, def.melodyLengthBeats / 4);
  const bassBars = Math.max(1, def.bassLengthBeats / 4);
  const clips: PlaylistClip[] = [];

  for (let b = 0; b < 4; b++) {
    clips.push({
      id: `cd_${b}`,
      trackId: 'trk_1',
      kind: 'drum',
      sourceId: 'dp_1',
      name: drumPattern.name,
      color: '#EF4444',
      startBar: b,
      lengthBars: 1,
    });
  }
  for (let b = 0; b < 4; b += melodyBars) {
    clips.push({
      id: `cm_${b}`,
      trackId: 'trk_2',
      kind: 'midi',
      sourceId: 'mp_1',
      name: midiMelody.name,
      color: def.accentColor,
      startBar: b,
      lengthBars: Math.min(melodyBars, 4 - b),
    });
  }
  for (let b = 0; b < 4; b += bassBars) {
    clips.push({
      id: `cb_${b}`,
      trackId: 'trk_3',
      kind: 'midi',
      sourceId: 'mp_2',
      name: midiBass.name,
      color: '#10B981',
      startBar: b,
      lengthBars: Math.min(bassBars, 4 - b),
    });
  }

  const mixerChannels: MixerChannelState[] = [
    { id: 'master', name: 'Master', color: '#F59E0B', isMaster: true, volume: 0.92, pan: 0, muted: false, solo: false, eqLow: 0, eqMid: 0, eqHigh: 0, reverbSend: 0, delaySend: 0, drive: 0 },
    { id: 'ch_drums', name: 'Drums Bus', color: '#EF4444', volume: 0.92, pan: 0, muted: false, solo: false, eqLow: 1.5, eqMid: 0, eqHigh: 1.2, reverbSend: 0.1, delaySend: 0, drive: 0.08 },
    { id: 'ch_keys', name: 'Keys / Guitar', color: '#3B82F6', volume: 0.84, pan: -0.06, muted: false, solo: false, eqLow: -1.5, eqMid: 1.0, eqHigh: 1.5, reverbSend: 0.28, delaySend: 0.18, drive: 0.04 },
    { id: 'ch_bass', name: 'Bass / 808', color: '#10B981', volume: 0.9, pan: 0, muted: false, solo: false, eqLow: 2.2, eqMid: -0.8, eqHigh: -2.0, reverbSend: 0, delaySend: 0, drive: 0.18 },
    { id: 'ch_pad', name: 'Pad / Harmony', color: '#8B5CF6', volume: 0.72, pan: 0.1, muted: false, solo: false, eqLow: -2.0, eqMid: 0, eqHigh: 1.8, reverbSend: 0.4, delaySend: 0.15, drive: 0 },
    { id: 'ch_audio', name: 'Vocals / Rec', color: '#EC4899', volume: 0.88, pan: 0, muted: false, solo: false, eqLow: -1.0, eqMid: 1.5, eqHigh: 1.8, reverbSend: 0.2, delaySend: 0.14, drive: 0 },
  ];

  const masterPreset =
    MASTERING_PRESETS.find((m) => m.id === def.recommendedMaster)?.config ||
    DEFAULT_MASTERING;

  return {
    id,
    name: customName || def.title,
    bpm: def.bpm,
    timeSignatureNumerator: 4,
    timeSignatureDenominator: 4,
    totalBars: 16,
    loopEnabled: true,
    loopStartBar: 0,
    loopEndBar: 4,
    playbackMode: 'song',
    activeDrumPatternId: 'dp_1',
    activeMidiPatternId: 'mp_1',
    activeInstrumentId: 'inst_1',
    drumPatterns: [drumPattern, drumBreak],
    midiPatterns: [midiMelody, midiBass],
    instruments,
    tracks,
    clips,
    audioAssets: [],
    mixerChannels,
    mastering: { ...masterPreset },
    createdAt: now,
    updatedAt: now,
  };
}

export function applyDemoBeatIntoProject(
  current: StudioProject,
  beatId: DemoBeatGenreId
): StudioProject {
  const generated = createProjectFromDemoBeat(beatId, current.name);
  const preservedAudioClips = current.clips.filter((c) => c.kind === 'audio');
  return {
    ...generated,
    id: current.id,
    name: current.name,
    audioAssets: current.audioAssets,
    clips: [...generated.clips, ...preservedAudioClips],
    createdAt: current.createdAt,
    updatedAt: Date.now(),
  };
}
