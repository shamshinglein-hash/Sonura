import {
  DemoBeatGenreId,
  InstrumentConfig,
  MasteringConfig,
  MidiNote,
  MidiPattern,
  StudioProject,
  VoiceFxPresetId,
} from '../types/studio';
import {
  CHORD_PROGRESSIONS,
  DEFAULT_MASTERING,
  INSTRUMENT_PRESETS,
  MASTERING_PRESETS,
  VOICE_FX_PRESETS,
  VoiceFxPresetItem,
} from '../data/presets';
import {
  applyDemoBeatIntoProject,
  DEMO_BEATS,
  getDemoBeatById,
} from '../data/demoBeats';

export interface AiProducerResult {
  project: StudioProject;
  summary: string;
  details: string[];
  recommendedVoiceFx: VoiceFxPresetItem;
  appliedGenre?: DemoBeatGenreId;
}

function detectGenreFromPrompt(prompt: string): DemoBeatGenreId {
  const p = prompt.toLowerCase();
  if (p.includes('drill')) return 'drill';
  if (p.includes('amapiano') || p.includes('log drum') || p.includes('piano log')) return 'amapiano';
  if (p.includes('bongo') || p.includes('flava') || p.includes('tanzan')) return 'bongo';
  if (p.includes('gengetone') || p.includes('genge') || p.includes('nairobi')) return 'gengetone';
  if (p.includes('afro')) return 'afrobeats';
  if (p.includes('reggae') || p.includes('dub') || p.includes('skank') || p.includes('one drop')) return 'reggae';
  if (p.includes('gospel') || p.includes('worship') || p.includes('church') || p.includes('choir')) return 'gospel';
  if (p.includes('boom bap') || p.includes('boom bab') || p.includes('boombap') || p.includes('90s') || p.includes('old school')) return 'boombap';
  if (p.includes('trap') || p.includes('808')) return 'trap';
  if (p.includes('hip hop') || p.includes('hiphop') || p.includes('rap')) return 'hiphop';
  return 'afrobeats';
}

function extractBpmFromPrompt(prompt: string): number | null {
  const match = prompt.match(/\b(\d{2,3})\s*(?:bpm)?\b/i);
  if (!match) return null;
  const val = parseInt(match[1], 10);
  if (val >= 55 && val <= 200) return val;
  return null;
}

function findInstrumentPreset(presetId: string): Omit<InstrumentConfig, 'id' | 'mixerChannelId'> {
  return (
    INSTRUMENT_PRESETS.find((p) => p.id === presetId)?.config ||
    INSTRUMENT_PRESETS[0].config
  );
}

export function runAiProducerPrompt(
  prompt: string,
  currentProject: StudioProject
): AiProducerResult {
  const p = prompt.toLowerCase();
  const genre = detectGenreFromPrompt(p);
  const def = getDemoBeatById(genre);

  let next = applyDemoBeatIntoProject(currentProject, genre);
  const details: string[] = [];

  // Custom BPM override
  const requestedBpm = extractBpmFromPrompt(p);
  if (requestedBpm) {
    next = { ...next, bpm: requestedBpm };
    details.push(`Tempo set to ${requestedBpm} BPM`);
  } else {
    details.push(`Tempo tuned to ${def.bpm} BPM (${def.keySignature})`);
  }

  // Instrument override if user specifically requested guitar chords or realistic piano
  const wantsGuitar = p.includes('guitar');
  const wantsPiano = p.includes('piano') || p.includes('keys');

  if (wantsGuitar) {
    const guitarPresetId =
      genre === 'bongo' || genre === 'afrobeats' || genre === 'gengetone'
        ? 'guitar-afro'
        : genre === 'reggae'
          ? 'guitar-clean'
          : 'guitar-acoustic';
    const guitarCfg = findInstrumentPreset(guitarPresetId);
    const prog =
      genre === 'reggae'
        ? CHORD_PROGRESSIONS.find((c) => c.id === 'prog_reggae_skank')!
        : CHORD_PROGRESSIONS.find((c) => c.id === 'prog_bongo_guitar')!;
    const chordNotes: MidiNote[] = [];
    prog.chords.forEach((ch, cIdx) => {
      const strum = ch.strumStepBeat ?? 0.055;
      ch.notes.forEach((pitch, nIdx) => {
        const offset = nIdx * strum;
        chordNotes.push({
          id: `ai_g_${cIdx}_${nIdx}`,
          pitch,
          startBeat: Number((ch.startBeat + offset).toFixed(3)),
          durationBeats: Math.max(0.2, Number((ch.durationBeats - offset).toFixed(3))),
          velocity: Math.max(0.55, 0.84 - nIdx * 0.03),
        });
      });
    });

    next = {
      ...next,
      instruments: next.instruments.map((inst) =>
        inst.id === 'inst_1' ? { ...guitarCfg, id: inst.id, mixerChannelId: inst.mixerChannelId } : inst
      ),
      midiPatterns: next.midiPatterns.map((mp) =>
        mp.id === 'mp_1'
          ? {
              ...mp,
              name: `${def.genreLabel} Guitar Chords`,
              lengthBeats: prog.lengthBeats,
              notes: chordNotes,
            }
          : mp
      ),
    };
    details.push(`Loaded ${guitarCfg.name} with strummed guitar chords`);
  } else if (wantsPiano) {
    const pianoPresetId =
      genre === 'gospel'
        ? 'piano-gospel'
        : genre === 'amapiano' || genre === 'boombap'
          ? 'piano-rhodes'
          : 'piano-realistic';
    const pianoCfg = findInstrumentPreset(pianoPresetId);
    next = {
      ...next,
      instruments: next.instruments.map((inst) =>
        inst.id === 'inst_1' ? { ...pianoCfg, id: inst.id, mixerChannelId: inst.mixerChannelId } : inst
      ),
    };
    details.push(`Voiced chords using ${pianoCfg.name}`);
  } else {
    details.push(`Chords & melody: ${def.melodyName}`);
  }

  // Apply AI Mix Balance & Mastering
  const masterId = p.includes('loud') || p.includes('stream')
    ? 'streaming'
    : p.includes('club') || p.includes('heavy')
      ? 'club-bass'
      : def.recommendedMaster;
  const masterPreset =
    MASTERING_PRESETS.find((m) => m.id === masterId) || MASTERING_PRESETS[0];

  next = {
    ...next,
    mastering: { ...masterPreset.config },
  };
  details.push(`Master chain: ${masterPreset.name}`);

  const voicePreset =
    VOICE_FX_PRESETS.find((v) => v.id === def.recommendedVoiceFx) || VOICE_FX_PRESETS[0];

  // If user already has audio/vocal clips, optionally update their Voice FX if requested
  if (p.includes('voice') || p.includes('vocal')) {
    next = {
      ...next,
      clips: next.clips.map((c) =>
        c.kind === 'audio' ? { ...c, voiceFx: { ...voicePreset.config } } : c
      ),
    };
    details.push(`Applied Voice FX preset: ${voicePreset.name}`);
  } else {
    details.push(`Recommended Voice FX: ${voicePreset.name}`);
  }

  return {
    project: next,
    summary: `Built a complete ${def.genreLabel} arrangement ("${def.title}") at ${next.bpm} BPM with drums, chords, bassline, mix balance, and mastering.`,
    details,
    recommendedVoiceFx: voicePreset,
    appliedGenre: genre,
  };
}

export function aiGenerateChords(
  project: StudioProject,
  style: 'piano' | 'guitar',
  progressionId?: string
): { project: StudioProject; description: string } {
  const matchingProgs = CHORD_PROGRESSIONS.filter((p) => p.style === style);
  const chosen =
    (progressionId && CHORD_PROGRESSIONS.find((p) => p.id === progressionId)) ||
    matchingProgs[Math.floor(Math.random() * matchingProgs.length)] ||
    CHORD_PROGRESSIONS[0];

  const targetPresetId =
    style === 'guitar' ? 'guitar-acoustic' : 'piano-realistic';
  const instCfg = findInstrumentPreset(targetPresetId);

  const notes: MidiNote[] = [];
  chosen.chords.forEach((chord, cIdx) => {
    const strum = chord.strumStepBeat ?? (style === 'guitar' ? 0.055 : 0.012);
    chord.notes.forEach((pitch, nIdx) => {
      const offset = nIdx * strum;
      notes.push({
        id: `ai_ch_${Date.now()}_${cIdx}_${nIdx}`,
        pitch,
        startBeat: Number((chord.startBeat + offset).toFixed(3)),
        durationBeats: Math.max(0.2, Number((chord.durationBeats - offset).toFixed(3))),
        velocity: Math.max(0.55, Math.min(0.92, 0.84 - nIdx * 0.025)),
      });
    });
  });

  const activeMidi =
    project.midiPatterns.find((m) => m.id === project.activeMidiPatternId) ||
    project.midiPatterns[0];
  const targetInstId = activeMidi?.instrumentId || project.activeInstrumentId || project.instruments[0].id;

  const updatedInstruments = project.instruments.map((inst) =>
    inst.id === targetInstId
      ? { ...instCfg, id: inst.id, mixerChannelId: inst.mixerChannelId }
      : inst
  );

  const updatedMidiPatterns: MidiPattern[] = activeMidi
    ? project.midiPatterns.map((mp) =>
        mp.id === activeMidi.id
          ? {
              ...mp,
              name: `${style === 'guitar' ? 'Guitar' : 'Piano'} Chords`,
              lengthBeats: chosen.lengthBeats,
              notes,
            }
          : mp
      )
    : [
        {
          id: `mp_${Date.now()}`,
          name: `${style === 'guitar' ? 'Guitar' : 'Piano'} Chords`,
          instrumentId: targetInstId,
          lengthBeats: chosen.lengthBeats,
          notes,
        },
      ];

  return {
    project: {
      ...project,
      instruments: updatedInstruments,
      midiPatterns: updatedMidiPatterns,
      updatedAt: Date.now(),
    },
    description: `Generated ${chosen.name} using ${instCfg.name}.`,
  };
}

export function aiGenerateBassline(project: StudioProject): {
  project: StudioProject;
  description: string;
} {
  const chordPattern =
    project.midiPatterns.find((p) => p.id === project.activeMidiPatternId) ||
    project.midiPatterns[0];
  const bassPattern =
    project.midiPatterns.find((p) => p.id !== chordPattern?.id) || chordPattern;

  // Derive root notes by beat bucket from chord pattern or fallback minor roots
  const lengthBeats = chordPattern?.lengthBeats || 8;
  const roots: { beat: number; pitch: number }[] = [];
  if (chordPattern && chordPattern.notes.length > 0) {
    const byBeat = new Map<number, number>();
    for (const n of chordPattern.notes) {
      const bucket = Math.floor(n.startBeat / 2) * 2;
      const existing = byBeat.get(bucket);
      if (existing === undefined || n.pitch < existing) {
        byBeat.set(bucket, n.pitch);
      }
    }
    Array.from(byBeat.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([beat, pitch]) => {
        // Bring pitch into sub-bass register (C1..B2 -> MIDI 28..47)
        let bassPitch = pitch;
        while (bassPitch > 47) bassPitch -= 12;
        while (bassPitch < 32) bassPitch += 12;
        roots.push({ beat, pitch: bassPitch });
      });
  }

  if (roots.length === 0) {
    roots.push({ beat: 0, pitch: 36 }, { beat: 2, pitch: 39 }, { beat: 4, pitch: 41 }, { beat: 6, pitch: 43 });
  }

  const notes: MidiNote[] = [];
  roots.forEach((r, idx) => {
    notes.push({
      id: `ai_bass_${Date.now()}_${idx}_a`,
      pitch: r.pitch,
      startBeat: r.beat,
      durationBeats: 0.75,
      velocity: 0.94,
    });
    notes.push({
      id: `ai_bass_${Date.now()}_${idx}_b`,
      pitch: r.pitch,
      startBeat: Number((r.beat + 1.25).toFixed(2)),
      durationBeats: 0.5,
      velocity: 0.84,
    });
  });

  const targetId = bassPattern?.id;
  const updatedPatterns = targetId
    ? project.midiPatterns.map((mp) =>
        mp.id === targetId
          ? { ...mp, lengthBeats, notes }
          : mp
      )
    : project.midiPatterns;

  return {
    project: {
      ...project,
      midiPatterns: updatedPatterns,
      updatedAt: Date.now(),
    },
    description: `Generated a harmonic bassline locked to your chord root notes (${roots.length} chord regions).`,
  };
}

export function aiEnhanceDrumGroove(project: StudioProject): {
  project: StudioProject;
  description: string;
} {
  const activeDp =
    project.drumPatterns.find((p) => p.id === project.activeDrumPatternId) ||
    project.drumPatterns[0];
  if (!activeDp) return { project, description: 'No drum pattern found.' };

  const enhancedLanes = activeDp.lanes.map((lane) => {
    if (lane.id === 'closedHat') {
      return {
        ...lane,
        steps: lane.steps.map((s, idx) => {
          const isDown = idx % 2 === 0;
          const addRoll = idx === 11 || idx === 15;
          if (s.active || isDown || addRoll) {
            return {
              active: true,
              velocity: idx % 4 === 0 ? 0.88 : isDown ? 0.68 : 0.48,
            };
          }
          return s;
        }),
      };
    }
    if (lane.id === 'perc' || lane.id === 'rim') {
      const ghostSlots = lane.id === 'perc' ? [3, 7, 11, 15] : [6, 14];
      return {
        ...lane,
        steps: lane.steps.map((s, idx) =>
          s.active || ghostSlots.includes(idx)
            ? { active: true, velocity: s.active ? s.velocity : 0.62 }
            : s
        ),
      };
    }
    return lane;
  });

  return {
    project: {
      ...project,
      drumPatterns: project.drumPatterns.map((dp) =>
        dp.id === activeDp.id
          ? {
              ...dp,
              swing: Math.max(dp.swing, 0.08),
              lanes: enhancedLanes,
            }
          : dp
      ),
      updatedAt: Date.now(),
    },
    description: 'Enhanced groove with accented hi-hat dynamics, ghost percussion, and human swing.',
  };
}

export function aiAutoMixProject(project: StudioProject): {
  project: StudioProject;
  description: string;
} {
  const balancedChannels = project.mixerChannels.map((ch) => {
    if (ch.isMaster) return { ...ch, volume: 0.94, muted: false };
    if (ch.id === 'ch_drums') {
      return { ...ch, volume: 0.92, pan: 0, eqLow: 1.5, eqMid: -0.5, eqHigh: 1.4, reverbSend: 0.1, delaySend: 0, drive: 0.08 };
    }
    if (ch.id === 'ch_bass') {
      return { ...ch, volume: 0.9, pan: 0, eqLow: 2.2, eqMid: -1.0, eqHigh: -2.5, reverbSend: 0, delaySend: 0, drive: 0.18 };
    }
    if (ch.id === 'ch_keys') {
      return { ...ch, volume: 0.82, pan: -0.08, eqLow: -2.0, eqMid: 1.2, eqHigh: 1.6, reverbSend: 0.28, delaySend: 0.18, drive: 0.04 };
    }
    if (ch.id === 'ch_pad') {
      return { ...ch, volume: 0.68, pan: 0.1, eqLow: -3.0, eqMid: 0, eqHigh: 1.8, reverbSend: 0.42, delaySend: 0.16, drive: 0 };
    }
    if (ch.id === 'ch_audio') {
      return { ...ch, volume: 0.9, pan: 0, eqLow: -1.5, eqMid: 1.8, eqHigh: 2.0, reverbSend: 0.22, delaySend: 0.16, drive: 0.04 };
    }
    return ch;
  });

  return {
    project: {
      ...project,
      mixerChannels: balancedChannels,
      updatedAt: Date.now(),
    },
    description: 'Auto-mixed all buses: carved low-end mud from keys/vocals, centered kick & 808, and balanced stereo sends.',
  };
}

export function aiAutoMasterProject(project: StudioProject): {
  project: StudioProject;
  config: MasteringConfig;
  description: string;
} {
  // Choose optimal mastering profile based on tempo and instrument character
  const has808 = project.instruments.some((i) => i.category === '808');
  const hasAcousticOrGuitar = project.instruments.some(
    (i) => i.category === 'guitar' || i.presetId === 'piano-gospel'
  );

  let targetId = 'streaming';
  if (project.bpm >= 130 && has808) {
    targetId = 'drill-punch';
  } else if (project.bpm >= 98 && project.bpm <= 118 && hasAcousticOrGuitar) {
    targetId = 'afro-warm';
  } else if (project.bpm <= 92 && project.drumPatterns.some((d) => d.swing >= 0.18)) {
    targetId = 'boombap-tape';
  } else if (project.instruments.some((i) => i.presetId === 'piano-gospel')) {
    targetId = 'gospel-wide';
  } else if (has808) {
    targetId = 'club-bass';
  }

  const preset =
    MASTERING_PRESETS.find((p) => p.id === targetId) ||
    MASTERING_PRESETS.find((p) => p.id === 'streaming') ||
    { ...MASTERING_PRESETS[0], config: DEFAULT_MASTERING };

  const config: MasteringConfig = { ...preset.config, enabled: true };
  return {
    project: {
      ...project,
      mastering: config,
      updatedAt: Date.now(),
    },
    config,
    description: `Applied "${preset.name}" mastering (${preset.description}).`,
  };
}

export function getAiRecommendationForGenre(genre: DemoBeatGenreId): {
  voiceFx: VoiceFxPresetItem;
  masteringName: string;
  tips: string[];
} {
  const def = getDemoBeatById(genre);
  const voiceFx =
    VOICE_FX_PRESETS.find((v) => v.id === def.recommendedVoiceFx) || VOICE_FX_PRESETS[0];
  const master =
    MASTERING_PRESETS.find((m) => m.id === def.recommendedMaster) || MASTERING_PRESETS[0];
  return {
    voiceFx,
    masteringName: master.name,
    tips: [
      `Key & Tempo: ${def.keySignature} at ${def.bpm} BPM`,
      `Recommended Vocal Chain: ${voiceFx.name}`,
      `Recommended Mastering Target: ${master.name}`,
    ],
  };
}

export { DEMO_BEATS };
