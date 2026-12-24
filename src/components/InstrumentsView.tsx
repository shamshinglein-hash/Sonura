import React, { useState } from 'react';
import { Plus, ChevronLeft, ChevronRight, Guitar, Piano, Check } from 'lucide-react';
import {
  InstrumentCategory,
  InstrumentConfig,
  MidiNote,
  OscillatorWave,
  StudioProject,
} from '../types/studio';
import {
  CHORD_PADS,
  CHORD_PROGRESSIONS,
  INSTRUMENT_CATEGORIES,
  INSTRUMENT_PRESETS,
} from '../data/presets';
import { soundEngine } from '../audio/SoundEngine';

interface InstrumentsViewProps {
  project: StudioProject;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
}

const KEY_LAYOUT = [
  { offset: 0, label: 'C', black: false },
  { offset: 1, label: 'C#', black: true },
  { offset: 2, label: 'D', black: false },
  { offset: 3, label: 'D#', black: true },
  { offset: 4, label: 'E', black: false },
  { offset: 5, label: 'F', black: false },
  { offset: 6, label: 'F#', black: true },
  { offset: 7, label: 'G', black: false },
  { offset: 8, label: 'G#', black: true },
  { offset: 9, label: 'A', black: false },
  { offset: 10, label: 'A#', black: true },
  { offset: 11, label: 'B', black: false },
];

export const InstrumentsView: React.FC<InstrumentsViewProps> = ({
  project,
  onUpdateProject,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<InstrumentCategory | 'all'>('all');
  const [baseOctave, setBaseOctave] = useState<number>(3);
  const [chordMode, setChordMode] = useState<'guitar' | 'piano'>('guitar');
  const [chordInsertedFlash, setChordInsertedFlash] = useState<string | null>(null);

  const activeInst =
    project.instruments.find((i) => i.id === project.activeInstrumentId) ||
    project.instruments[0];

  const updateActiveInstrument = (patch: Partial<InstrumentConfig>) => {
    onUpdateProject((prev) => ({
      ...prev,
      instruments: prev.instruments.map((inst) =>
        inst.id === activeInst.id ? { ...inst, ...patch } : inst
      ),
    }));
  };

  const applyPresetToActive = (presetId: string) => {
    const preset = INSTRUMENT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateActiveInstrument({ ...preset.config });
  };

  const handleAddInstrumentSlot = () => {
    const preset = INSTRUMENT_PRESETS[0];
    const id = `inst_${Date.now()}`;
    const newInst: InstrumentConfig = {
      ...preset.config,
      id,
      name: `${preset.name} ${project.instruments.length + 1}`,
      mixerChannelId: 'ch_keys',
    };
    onUpdateProject((prev) => ({
      ...prev,
      instruments: [...prev.instruments, newInst],
      activeInstrumentId: id,
    }));
  };

  const handleInsertProgression = (progId: string) => {
    const prog = CHORD_PROGRESSIONS.find((p) => p.id === progId);
    if (!prog) return;
    const notes: MidiNote[] = [];
    prog.chords.forEach((ch, cIdx) => {
      const strum = ch.strumStepBeat ?? (prog.style === 'guitar' ? 0.05 : 0.01);
      ch.notes.forEach((pitch, nIdx) => {
        const offset = nIdx * strum;
        notes.push({
          id: `ch_${Date.now()}_${cIdx}_${nIdx}`,
          pitch,
          startBeat: Number((ch.startBeat + offset).toFixed(3)),
          durationBeats: Math.max(0.2, Number((ch.durationBeats - offset).toFixed(3))),
          velocity: Math.max(0.55, 0.84 - nIdx * 0.025),
        });
      });
    });

    onUpdateProject((prev) => ({
      ...prev,
      midiPatterns: prev.midiPatterns.map((mp) =>
        mp.id === prev.activeMidiPatternId
          ? {
              ...mp,
              instrumentId: activeInst.id,
              name: prog.name.split('(')[0].trim(),
              lengthBeats: prog.lengthBeats,
              notes,
            }
          : mp
      ),
    }));
    setChordInsertedFlash(progId);
    window.setTimeout(() => setChordInsertedFlash(null), 1500);
  };

  const filteredPresets =
    selectedCategory === 'all'
      ? INSTRUMENT_PRESETS
      : INSTRUMENT_PRESETS.filter((p) => p.category === selectedCategory);

  const keyboardNotes = [
    ...KEY_LAYOUT.map((k) => ({ ...k, midi: (baseOctave + 1) * 12 + k.offset })),
    ...KEY_LAYOUT.map((k) => ({ ...k, midi: (baseOctave + 2) * 12 + k.offset })),
    { offset: 0, label: 'C', black: false, midi: (baseOctave + 3) * 12 },
  ];

  const whiteKeys = keyboardNotes.filter((k) => !k.black);

  return (
    <div className="flex flex-col h-full bg-[#0B0D11] overflow-hidden">
      {/* Header & Track Instrument Rack Slots */}
      <div className="shrink-0 px-4 py-3 bg-[#11151E] border-b border-[#222A39] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="font-display text-base font-bold text-white mr-1">
            Instruments
          </h1>
          <div className="flex items-center gap-1.5 flex-wrap">
            {project.instruments.map((inst) => {
              const active = inst.id === activeInst.id;
              return (
                <button
                  key={inst.id}
                  onClick={() =>
                    onUpdateProject((prev) => ({ ...prev, activeInstrumentId: inst.id }))
                  }
                  className={`h-9 px-3 rounded-md text-xs font-semibold border flex items-center gap-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1D2434] text-white border-[var(--studio-accent)]'
                      : 'bg-[#141923] text-[#9AA6BD] border-[#252D3D] hover:text-white'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-sm shrink-0"
                    style={{ backgroundColor: inst.color }}
                  />
                  <span>{inst.name}</span>
                </button>
              );
            })}
            <button
              onClick={handleAddInstrumentSlot}
              className="h-9 px-2.5 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Slot</span>
            </button>
          </div>
        </div>

        {/* Mixer Channel Routing */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#7D89A0]">Route to Mixer:</span>
          <select
            value={activeInst.mixerChannelId}
            onChange={(e) => updateActiveInstrument({ mixerChannelId: e.target.value })}
            className="h-9 px-2.5 rounded-md bg-[#181E2B] border border-[#2A3346] text-white"
          >
            {project.mixerChannels
              .filter((c) => !c.isMaster)
              .map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Main Content: Preset Browser + Synth Parameters */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: 8-Category Sound Library */}
          <div className="lg:col-span-5 bg-[#12161F] border border-[#222A39] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-white">
                Sound Library
              </h2>
              <span className="text-xs text-[#7D89A0]">
                {filteredPresets.length} presets
              </span>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setSelectedCategory('all')}
                className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-[var(--studio-accent)] text-[#0B0D11] border-[var(--studio-accent)]'
                    : 'bg-[#171C28] text-[#9AA6BD] border-[#252D3D] hover:text-white'
                }`}
              >
                All
              </button>
              {INSTRUMENT_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-[var(--studio-accent)] text-[#0B0D11] border-[var(--studio-accent)]'
                      : 'bg-[#171C28] text-[#9AA6BD] border-[#252D3D] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Preset List */}
            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
              {filteredPresets.map((preset) => {
                const isSelected = activeInst.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => {
                      applyPresetToActive(preset.id);
                      soundEngine.auditionOneShotNote(
                        {
                          ...preset.config,
                          id: activeInst.id,
                          mixerChannelId: activeInst.mixerChannelId,
                        },
                        preset.category === 'bass' || preset.category === '808' ? 36 : 60,
                        0.32,
                        0.85
                      );
                    }}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors flex items-center gap-3 ${
                      isSelected
                        ? 'bg-[#1C2333] border-[var(--studio-accent)]'
                        : 'bg-[#161B26] border-[#222A39] hover:border-[#344059]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-8 rounded-sm shrink-0"
                      style={{ backgroundColor: preset.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {preset.name}
                        </span>
                        <span className="text-[10px] text-[#7D89A0] uppercase tracking-wider shrink-0">
                          {preset.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8492AA] truncate mt-0.5">
                        {preset.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Synth & Tone Shaping */}
          <div className="lg:col-span-7 bg-[#12161F] border border-[#222A39] rounded-xl p-4 space-y-5">
            <div className="flex items-center justify-between border-b border-[#202736] pb-3">
              <div>
                <h2 className="font-display text-sm font-bold text-white">
                  {activeInst.name}
                </h2>
                <p className="text-xs text-[#7D89A0] mt-0.5">
                  Oscillator, Filter & Envelope Shaping
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(['sine', 'triangle', 'sawtooth', 'square'] as OscillatorWave[]).map((w) => (
                  <button
                    key={w}
                    onClick={() => updateActiveInstrument({ waveform: w })}
                    className={`px-2.5 py-1.5 rounded text-xs font-medium capitalize border transition-colors ${
                      activeInst.waveform === w
                        ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
                        : 'bg-[#171C28] border-[#252D3D] text-[#9AA6BD] hover:text-white'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            {/* Filter & Character */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9AA6BD]">Filter Cutoff</span>
                  <span className="font-mono-tabular text-white">
                    {Math.round(activeInst.filterCutoff)} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={120}
                  max={14000}
                  step={20}
                  value={activeInst.filterCutoff}
                  onChange={(e) =>
                    updateActiveInstrument({ filterCutoff: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9AA6BD]">Resonance</span>
                  <span className="font-mono-tabular text-white">
                    {activeInst.filterResonance.toFixed(1)} Q
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={15}
                  step={0.1}
                  value={activeInst.filterResonance}
                  onChange={(e) =>
                    updateActiveInstrument({ filterResonance: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9AA6BD]">Detune / Width</span>
                  <span className="font-mono-tabular text-white">
                    {activeInst.detune} ct
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={1}
                  value={activeInst.detune}
                  onChange={(e) =>
                    updateActiveInstrument({ detune: parseInt(e.target.value, 10) })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9AA6BD]">Drive / Saturation</span>
                  <span className="font-mono-tabular text-white">
                    {Math.round(activeInst.drive * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={activeInst.drive}
                  onChange={(e) =>
                    updateActiveInstrument({ drive: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>

            {/* ADSR Envelope */}
            <div className="pt-2 border-t border-[#202736] grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9AA6BD]">Attack</span>
                  <span className="font-mono-tabular text-white">
                    {Math.round(activeInst.attack * 1000)}ms
                  </span>
                </div>
                <input
                  type="range"
                  min={0.002}
                  max={1.2}
                  step={0.005}
                  value={activeInst.attack}
                  onChange={(e) =>
                    updateActiveInstrument({ attack: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9AA6BD]">Decay</span>
                  <span className="font-mono-tabular text-white">
                    {Math.round(activeInst.decay * 1000)}ms
                  </span>
                </div>
                <input
                  type="range"
                  min={0.03}
                  max={1.5}
                  step={0.01}
                  value={activeInst.decay}
                  onChange={(e) =>
                    updateActiveInstrument({ decay: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9AA6BD]">Sustain</span>
                  <span className="font-mono-tabular text-white">
                    {Math.round(activeInst.sustain * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={1}
                  step={0.02}
                  value={activeInst.sustain}
                  onChange={(e) =>
                    updateActiveInstrument({ sustain: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9AA6BD]">Release</span>
                  <span className="font-mono-tabular text-white">
                    {Math.round(activeInst.release * 1000)}ms
                  </span>
                </div>
                <input
                  type="range"
                  min={0.03}
                  max={2.0}
                  step={0.02}
                  value={activeInst.release}
                  onChange={(e) =>
                    updateActiveInstrument({ release: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>

            {/* Interactive Guitar Chords & Realistic Piano Chord Pad Strummer */}
            <div className="pt-4 border-t border-[#202736] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-xs font-bold text-white">
                    Chord Strummer &amp; Voicing Pads
                  </h3>
                  <p className="text-[11px] text-[#7D89A0]">
                    Tap any pad to audition full Guitar Chords or Realistic Piano voicings
                  </p>
                </div>
                <div className="flex items-center bg-[#090B0F] border border-[#222A39] rounded-md p-0.5">
                  <button
                    onClick={() => {
                      setChordMode('guitar');
                      if (activeInst.category !== 'guitar') {
                        applyPresetToActive('guitar-acoustic');
                      }
                    }}
                    className={`h-8 px-2.5 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                      chordMode === 'guitar'
                        ? 'bg-[var(--studio-accent)] text-[#0B0D11]'
                        : 'text-[#8C98B0] hover:text-white'
                    }`}
                  >
                    <Guitar className="w-3.5 h-3.5" />
                    <span>Guitar Chords</span>
                  </button>
                  <button
                    onClick={() => {
                      setChordMode('piano');
                      if (activeInst.category !== 'piano') {
                        applyPresetToActive('piano-realistic');
                      }
                    }}
                    className={`h-8 px-2.5 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                      chordMode === 'piano'
                        ? 'bg-[var(--studio-accent)] text-[#0B0D11]'
                        : 'text-[#8C98B0] hover:text-white'
                    }`}
                  >
                    <Piano className="w-3.5 h-3.5" />
                    <span>Piano Chords</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {CHORD_PADS.map((pad) => {
                  const notes = chordMode === 'guitar' ? pad.guitarNotes : pad.pianoNotes;
                  return (
                    <button
                      key={pad.id}
                      onPointerDown={() =>
                        soundEngine.auditionChord(
                          activeInst,
                          notes,
                          chordMode === 'guitar' ? 0.036 : 0.008,
                          0.9,
                          0.82
                        )
                      }
                      className="min-h-[44px] px-2 py-1.5 rounded-lg bg-[#161B26] hover:bg-[#1E2636] active:scale-[0.97] border border-[#252D3D] hover:border-[var(--studio-accent)] text-center transition-all select-none"
                      title={pad.label}
                    >
                      <div className="text-xs font-bold text-white">{pad.shortName}</div>
                      <div className="text-[10px] text-[#7D89A0] truncate">{pad.label}</div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-[#7D89A0] mr-1 whitespace-nowrap">
                  Load into Piano Roll:
                </span>
                {CHORD_PROGRESSIONS.map((prog) => {
                  const flashed = chordInsertedFlash === prog.id;
                  return (
                    <button
                      key={prog.id}
                      onClick={() => handleInsertProgression(prog.id)}
                      className={`h-8 px-2.5 rounded text-[11px] font-medium border flex items-center gap-1 whitespace-nowrap transition-colors ${
                        flashed
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                          : 'bg-[#161B26] hover:bg-[#1F2737] border-[#252D3D] text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      {flashed && <Check className="w-3 h-3" />}
                      <span>{prog.genreTag}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Playable Keyboard */}
      <div className="shrink-0 bg-[#10141C] border-t border-[#222A39] p-3">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[#9AA6BD]">
              Live Audition Keyboard · C{baseOctave}–C{baseOctave + 2}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setBaseOctave((o) => Math.max(1, o - 1))}
                className="h-7 px-2 rounded bg-[#181E2B] border border-[#2A3346] text-xs text-white flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Oct -</span>
              </button>
              <button
                onClick={() => setBaseOctave((o) => Math.min(5, o + 1))}
                className="h-7 px-2 rounded bg-[#181E2B] border border-[#2A3346] text-xs text-white flex items-center gap-1"
              >
                <span>Oct +</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="relative h-28 sm:h-32 select-none flex gap-0.5 touch-none">
            {whiteKeys.map((wk) => {
              const hasSharp = [0, 2, 5, 7, 9].includes(wk.offset) && wk.midi < (baseOctave + 3) * 12;
              return (
                <div key={wk.midi} className="relative flex-1 h-full">
                  <button
                    onPointerDown={() => soundEngine.auditionNoteOn(activeInst, wk.midi, 0.85)}
                    onPointerUp={() => soundEngine.auditionNoteOff(wk.midi)}
                    onPointerLeave={() => soundEngine.auditionNoteOff(wk.midi)}
                    onPointerCancel={() => soundEngine.auditionNoteOff(wk.midi)}
                    className="w-full h-full bg-[#E2E8F0] hover:bg-white active:bg-[var(--studio-accent-text)] rounded-b-md border border-[#94A3B8] flex items-end justify-center pb-1.5 text-[10px] font-mono-tabular font-bold text-[#1E293B] transition-colors touch-none"
                  >
                    {wk.label === 'C' ? `C${Math.floor(wk.midi / 12) - 1}` : wk.label}
                  </button>
                  {hasSharp && (
                    <button
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        soundEngine.auditionNoteOn(activeInst, wk.midi + 1, 0.88);
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        soundEngine.auditionNoteOff(wk.midi + 1);
                      }}
                      onPointerLeave={() => soundEngine.auditionNoteOff(wk.midi + 1)}
                      onPointerCancel={(e) => {
                        e.stopPropagation();
                        soundEngine.auditionNoteOff(wk.midi + 1);
                      }}
                      className="absolute top-0 -right-[32%] w-[64%] h-[60%] bg-[#131722] hover:bg-[#1E2536] active:bg-[var(--studio-accent)] border border-[#2E384D] rounded-b-md z-10 shadow-md touch-none"
                      aria-label={`Sharp note ${wk.midi + 1}`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
