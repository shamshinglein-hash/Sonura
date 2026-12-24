import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
  MousePointer,
  Pencil,
  Eraser,
  MoveHorizontal,
  Sparkles,
  ArrowUp,
  ArrowDown,
  Play,
  Square,
} from 'lucide-react';
import { InstrumentConfig, MidiNote, MidiPattern, QuantizeGrid, StudioProject, TransportState } from '../types/studio';
import { CHORD_PROGRESSIONS, INSTRUMENT_PRESETS } from '../data/presets';
import { soundEngine } from '../audio/SoundEngine';

interface PianoRollViewProps {
  project: StudioProject;
  transport: TransportState;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onTogglePlayPattern: () => void;
  onStop: () => void;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);
const MIN_MIDI = 36; // C2
const MAX_MIDI = 84; // C6

function midiLabel(midi: number): string {
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[midi % 12]}${oct}`;
}

function quantizeStepSize(grid: QuantizeGrid): number {
  switch (grid) {
    case '1/4':
      return 1.0;
    case '1/8':
      return 0.5;
    case '1/16':
      return 0.25;
    case '1/32':
      return 0.125;
    case '1/16T':
      return 1 / 6;
    case 'off':
      return 0.03125;
  }
}

const PianoRollKeys = React.memo<{
  pitches: number[];
  rowHeight: number;
  activeInstrument: InstrumentConfig | undefined;
}>(({ pitches, rowHeight, activeInstrument }) => (
  <>
    {pitches.map((midi) => {
      const isBlack = BLACK_KEYS.has(midi % 12);
      const isC = midi % 12 === 0;
      return (
        <button
          key={midi}
          onPointerDown={() =>
            activeInstrument &&
            soundEngine.auditionNoteOn(activeInstrument, midi, 0.85)
          }
          onPointerUp={() => soundEngine.auditionNoteOff(midi)}
          onPointerLeave={() => soundEngine.auditionNoteOff(midi)}
          onPointerCancel={() => soundEngine.auditionNoteOff(midi)}
          style={{ height: rowHeight }}
          className={`w-full flex items-center justify-between px-2 border-b border-[#1E2534] text-[10px] font-mono-tabular transition-colors touch-none ${
            isBlack
              ? 'bg-[#141923] text-[#8C98B0] hover:bg-[#1E2636]'
              : 'bg-[#E2E8F0] text-[#0F172A] hover:bg-white font-semibold'
          }`}
        >
          <span className={isC ? 'font-bold' : 'opacity-75'}>
            {midiLabel(midi)}
          </span>
          {isBlack && <span className="w-2.5 h-1.5 rounded-sm bg-[#090B0F]" />}
        </button>
      );
    })}
  </>
));

const PianoRollBackgroundGrid = React.memo<{
  pitches: number[];
  rowHeight: number;
  lengthBeats: number;
  subStep: number;
  beatWidth: number;
}>(({ pitches, rowHeight, lengthBeats, subStep, beatWidth }) => {
  const lineCount = Math.round(lengthBeats / subStep);
  return (
    <>
      {pitches.map((midi) => {
        const isBlack = BLACK_KEYS.has(midi % 12);
        const isC = midi % 12 === 0;
        return (
          <div
            key={midi}
            style={{ height: rowHeight }}
            className={`w-full border-b ${
              isC ? 'border-[#2E3950]' : 'border-[#171D29]'
            } ${isBlack ? 'bg-[#0D1017]' : 'bg-[#10141D]'}`}
          />
        );
      })}
      <div className="absolute inset-0 pointer-events-none flex">
        {Array.from({ length: lineCount }, (_, idx) => {
          const beatPos = idx * subStep;
          const isBeat = Math.abs(beatPos - Math.round(beatPos)) < 0.001;
          const isBar = Math.abs(beatPos % 4) < 0.001;
          return (
            <div
              key={idx}
              style={{ width: subStep * beatWidth }}
              className={`h-full shrink-0 border-r ${
                isBar
                  ? 'border-[#33405A]'
                  : isBeat
                    ? 'border-[#222A39]'
                    : 'border-[#161B26]'
              }`}
            />
          );
        })}
      </div>
    </>
  );
});

export const PianoRollView: React.FC<PianoRollViewProps> = ({
  project,
  transport,
  onUpdateProject,
  onTogglePlayPattern,
  onStop,
}) => {
  const [tool, setTool] = useState<'draw' | 'select' | 'erase'>('draw');
  const [quantize, setQuantize] = useState<QuantizeGrid>('1/16');
  const [beatWidth, setBeatWidth] = useState<number>(88);
  const [rowHeight, setRowHeight] = useState<number>(22);
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(new Set());
  const [lastDuration, setLastDuration] = useState<number>(0.5);

  const gridScrollRef = useRef<HTMLDivElement>(null);
  const pianoKeysRef = useRef<HTMLDivElement>(null);
  const velocityScrollRef = useRef<HTMLDivElement>(null);
  const tapStartRef = useRef<{ x: number; y: number; localX: number; localY: number; pointerId: number } | null>(null);

  const activePattern =
    project.midiPatterns.find((p) => p.id === project.activeMidiPatternId) ||
    project.midiPatterns[0];

  const activeInstrument =
    project.instruments.find((i) => i.id === activePattern.instrumentId) ||
    project.instruments[0];

  const pitches = useMemo(() => {
    const arr: number[] = [];
    for (let m = MAX_MIDI; m >= MIN_MIDI; m--) arr.push(m);
    return arr;
  }, []);

  const updatePattern = (updater: (mp: MidiPattern) => MidiPattern) => {
    onUpdateProject((prev) => ({
      ...prev,
      midiPatterns: prev.midiPatterns.map((mp) =>
        mp.id === activePattern.id ? updater(mp) : mp
      ),
    }));
  };

  const snapBeat = (rawBeat: number): number => {
    const step = quantizeStepSize(quantize);
    return Math.max(0, Math.round(rawBeat / step) * step);
  };

  const snapFloorBeat = (rawBeat: number): number => {
    const step = quantizeStepSize(quantize);
    return Math.max(0, Math.floor(rawBeat / step) * step);
  };

  const handleGridScroll = () => {
    if (!gridScrollRef.current) return;
    if (pianoKeysRef.current) {
      pianoKeysRef.current.scrollTop = gridScrollRef.current.scrollTop;
    }
    if (velocityScrollRef.current) {
      velocityScrollRef.current.scrollLeft = gridScrollRef.current.scrollLeft;
    }
  };

  const handleCreatePattern = () => {
    const nextIdx = project.midiPatterns.length + 1;
    const id = `mp_${Date.now()}`;
    const newPattern: MidiPattern = {
      id,
      name: `Melody ${nextIdx}`,
      instrumentId: project.activeInstrumentId || project.instruments[0]?.id,
      lengthBeats: 4,
      notes: [],
    };
    onUpdateProject((prev) => ({
      ...prev,
      midiPatterns: [...prev.midiPatterns, newPattern],
      activeMidiPatternId: id,
    }));
  };

  const handleQuantizeAll = () => {
    if (quantize === 'off') return;
    const step = quantizeStepSize(quantize);
    updatePattern((mp) => ({
      ...mp,
      notes: mp.notes.map((n) => {
        if (selectedNoteIds.size > 0 && !selectedNoteIds.has(n.id)) return n;
        const snappedStart = Math.min(
          mp.lengthBeats - step,
          Math.max(0, Math.round(n.startBeat / step) * step)
        );
        const snappedDur = Math.max(step, Math.round(n.durationBeats / step) * step);
        return { ...n, startBeat: snappedStart, durationBeats: snappedDur };
      }),
    }));
  };

  const handleTranspose = (semitones: number) => {
    updatePattern((mp) => ({
      ...mp,
      notes: mp.notes.map((n) => {
        if (selectedNoteIds.size > 0 && !selectedNoteIds.has(n.id)) return n;
        return {
          ...n,
          pitch: Math.max(MIN_MIDI, Math.min(MAX_MIDI, n.pitch + semitones)),
        };
      }),
    }));
  };

  const handleLoadChordProgression = (progId: string) => {
    const prog = CHORD_PROGRESSIONS.find((p) => p.id === progId);
    if (!prog) return;
    const presetId = prog.style === 'guitar' ? 'guitar-acoustic' : 'piano-realistic';
    const preset = INSTRUMENT_PRESETS.find((p) => p.id === presetId);
    const notes: MidiNote[] = [];
    prog.chords.forEach((ch, cIdx) => {
      const strum = ch.strumStepBeat ?? (prog.style === 'guitar' ? 0.05 : 0.01);
      ch.notes.forEach((pitch, nIdx) => {
        const offset = nIdx * strum;
        notes.push({
          id: `pr_ch_${Date.now()}_${cIdx}_${nIdx}`,
          pitch,
          startBeat: Number((ch.startBeat + offset).toFixed(3)),
          durationBeats: Math.max(0.2, Number((ch.durationBeats - offset).toFixed(3))),
          velocity: Math.max(0.55, 0.84 - nIdx * 0.025),
        });
      });
    });

    onUpdateProject((prev) => ({
      ...prev,
      instruments: preset
        ? prev.instruments.map((inst) =>
            inst.id === activePattern.instrumentId
              ? { ...preset.config, id: inst.id, mixerChannelId: inst.mixerChannelId }
              : inst
          )
        : prev.instruments,
      midiPatterns: prev.midiPatterns.map((mp) =>
        mp.id === activePattern.id
          ? {
              ...mp,
              name: prog.name.split('(')[0].trim(),
              lengthBeats: prog.lengthBeats,
              notes,
            }
          : mp
      ),
    }));
  };

  const handleGridPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const isRotated = document.documentElement.dataset.landscapeRotated === 'true';
    const localX = isRotated ? e.clientY - rect.top : e.clientX - rect.left;
    const localY = isRotated ? rect.right - e.clientX : e.clientY - rect.top;
    tapStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      localX,
      localY,
      pointerId: e.pointerId,
    };
  };

  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = tapStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    // Cancel tap if user is panning/scrolling the grid on touch screens
    if (dist > 8) {
      tapStartRef.current = null;
    }
  };

  const handleGridPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = tapStartRef.current;
    tapStartRef.current = null;
    if (!start || start.pointerId !== e.pointerId) return;

    const pitchIndex = Math.floor(start.localY / rowHeight);
    const pitch = pitches[pitchIndex];
    if (pitch === undefined) return;

    const rawBeat = start.localX / beatWidth;
    const startBeat = snapFloorBeat(rawBeat);

    if (tool === 'draw') {
      const dur = Math.max(quantizeStepSize(quantize), lastDuration);
      const clampedStart = Math.min(activePattern.lengthBeats - 0.125, startBeat);
      const newNote: MidiNote = {
        id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        pitch,
        startBeat: clampedStart,
        durationBeats: Math.min(dur, activePattern.lengthBeats - clampedStart),
        velocity: 0.82,
      };
      updatePattern((mp) => ({ ...mp, notes: [...mp.notes, newNote] }));
      setSelectedNoteIds(new Set([newNote.id]));
      if (activeInstrument) {
        soundEngine.auditionOneShotNote(activeInstrument, pitch, 0.25, 0.82);
      }
    } else if (tool === 'select') {
      setSelectedNoteIds(new Set());
    }
  };

  const handleNotePointerDown = (
    e: React.PointerEvent,
    note: MidiNote,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    if (tool === 'erase' || e.button === 2) {
      updatePattern((mp) => ({
        ...mp,
        notes: mp.notes.filter((n) => n.id !== note.id),
      }));
      return;
    }

    setSelectedNoteIds(new Set([note.id]));
    if (activeInstrument && mode === 'move') {
      soundEngine.auditionOneShotNote(activeInstrument, note.pitch, 0.2, note.velocity);
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const origStart = note.startBeat;
    const origPitch = note.pitch;
    const origDur = note.durationBeats;

    const onMove = (ev: PointerEvent) => {
      const isRotated = document.documentElement.dataset.landscapeRotated === 'true';
      const rawDx = ev.clientX - startX;
      const rawDy = ev.clientY - startY;
      const dx = isRotated ? rawDy : rawDx;
      const dy = isRotated ? -rawDx : rawDy;
      const dBeats = dx / beatWidth;
      const dPitch = -Math.round(dy / rowHeight);

      updatePattern((mp) => ({
        ...mp,
        notes: mp.notes.map((n) => {
          if (n.id !== note.id) return n;
          if (mode === 'resize') {
            const minStep = Math.max(0.125, quantizeStepSize(quantize));
            const nextDur = Math.max(
              minStep,
              Math.min(mp.lengthBeats - n.startBeat, snapBeat(origDur + dBeats) || minStep)
            );
            setLastDuration(nextDur);
            return { ...n, durationBeats: nextDur };
          }
          const nextStart = Math.max(
            0,
            Math.min(mp.lengthBeats - n.durationBeats, snapBeat(origStart + dBeats))
          );
          const nextPitch = Math.max(MIN_MIDI, Math.min(MAX_MIDI, origPitch + dPitch));
          return { ...n, startBeat: nextStart, pitch: nextPitch };
        }),
      }));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleVelocityDrag = (e: React.PointerEvent, note: MidiNote) => {
    e.stopPropagation();
    const barBox = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!barBox) return;

    const updateVel = (clientX: number, clientY: number) => {
      const isRotated = document.documentElement.dataset.landscapeRotated === 'true';
      const ratio = isRotated
        ? 1 - (barBox.right - clientX) / barBox.width
        : 1 - (clientY - barBox.top) / barBox.height;
      const vel = Number(Math.max(0.1, Math.min(1.0, ratio)).toFixed(2));
      updatePattern((mp) => ({
        ...mp,
        notes: mp.notes.map((n) => (n.id === note.id ? { ...n, velocity: vel } : n)),
      }));
    };

    updateVel(e.clientX, e.clientY);
    const onMove = (ev: PointerEvent) => updateVel(ev.clientX, ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const totalWidth = activePattern.lengthBeats * beatWidth;
  const totalHeight = pitches.length * rowHeight;
  const subStep = quantize === 'off' ? 0.25 : quantizeStepSize(quantize);
  const playheadBeat =
    project.playbackMode === 'pattern'
      ? transport.currentBeat % activePattern.lengthBeats
      : transport.currentBeat % activePattern.lengthBeats;

  return (
    <div className="flex flex-col h-full bg-[#0B0D11] overflow-hidden">
      {/* Piano Roll Toolbar */}
      <div className="shrink-0 px-3 sm:px-4 py-2.5 bg-[#11151E] border-b border-[#222A39] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="font-display text-base font-bold text-white mr-1">Piano Roll</h1>

          <select
            value={activePattern.id}
            onChange={(e) =>
              onUpdateProject((prev) => ({ ...prev, activeMidiPatternId: e.target.value }))
            }
            className="h-9 px-2.5 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs font-medium text-white"
          >
            {project.midiPatterns.map((mp) => (
              <option key={mp.id} value={mp.id}>
                {mp.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleCreatePattern}
            className="h-9 px-2.5 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pattern</span>
          </button>

          <button
            onClick={onTogglePlayPattern}
            className={`h-9 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              transport.isPlaying && project.playbackMode === 'pattern'
                ? 'bg-[var(--studio-accent)] text-[#0B0D11] border-[var(--studio-accent)]'
                : 'bg-[#181E2B] text-white border-[#2A3346] hover:bg-[#222B3C]'
            }`}
            title="Play Active Pattern"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{transport.isPlaying && project.playbackMode === 'pattern' ? 'Playing' : 'Play'}</span>
          </button>

          <button
            onClick={onStop}
            className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] hover:text-white flex items-center justify-center shrink-0"
            title="Stop Playback"
            aria-label="Stop Pattern"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>

          <select
            value={activePattern.instrumentId}
            onChange={(e) =>
              updatePattern((mp) => ({ ...mp, instrumentId: e.target.value }))
            }
            className="h-9 px-2.5 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs font-medium text-[var(--studio-accent-text)]"
            title="Target Instrument"
          >
            {project.instruments.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.name}
              </option>
            ))}
          </select>

          <select
            value={activePattern.lengthBeats}
            onChange={(e) =>
              updatePattern((mp) => ({ ...mp, lengthBeats: parseInt(e.target.value, 10) }))
            }
            className="h-9 px-2.5 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs font-mono-tabular text-[#CBD5E1]"
            title="Pattern Length"
          >
            <option value={4}>1 Bar</option>
            <option value={8}>2 Bars</option>
            <option value={16}>4 Bars</option>
          </select>

          <select
            value=""
            onChange={(e) => {
              if (e.target.value) handleLoadChordProgression(e.target.value);
            }}
            className="h-9 px-2.5 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] max-w-[170px]"
            title="Insert Guitar or Realistic Piano Chord Progression"
          >
            <option value="">+ Insert Chords...</option>
            {CHORD_PROGRESSIONS.map((prog) => (
              <option key={prog.id} value={prog.id}>
                {prog.style === 'guitar' ? 'Guitar' : 'Piano'}: {prog.genreTag}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Tools */}
          <div className="flex items-center bg-[#090B0F] border border-[#222A39] rounded-md p-0.5">
            <button
              onClick={() => setTool('draw')}
              className={`h-8 px-2.5 rounded text-xs font-medium flex items-center gap-1 ${
                tool === 'draw' ? 'bg-[var(--studio-accent)] text-[#0B0D11]' : 'text-[#8C98B0] hover:text-white'
              }`}
              title="Draw / Move Notes"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Draw</span>
            </button>
            <button
              onClick={() => setTool('select')}
              className={`h-8 px-2.5 rounded text-xs font-medium flex items-center gap-1 ${
                tool === 'select' ? 'bg-[var(--studio-accent)] text-[#0B0D11]' : 'text-[#8C98B0] hover:text-white'
              }`}
              title="Select & Move Notes"
            >
              <MousePointer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Select</span>
            </button>
            <button
              onClick={() => setTool('erase')}
              className={`h-8 px-2.5 rounded text-xs font-medium flex items-center gap-1 ${
                tool === 'erase' ? 'bg-red-500 text-white' : 'text-[#8C98B0] hover:text-white'
              }`}
              title="Tap Note to Delete"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Erase</span>
            </button>
          </div>

          {/* Snap / Quantize */}
          <select
            value={quantize}
            onChange={(e) => setQuantize(e.target.value as QuantizeGrid)}
            className="h-9 px-2 rounded-md bg-[#181E2B] border border-[#2A3346] font-mono-tabular text-xs text-white"
            title="Grid Snap & Quantize"
          >
            <option value="1/4">1/4</option>
            <option value="1/8">1/8</option>
            <option value="1/16">1/16</option>
            <option value="1/32">1/32</option>
            <option value="1/16T">1/16T</option>
            <option value="off">Snap Off</option>
          </select>

          <button
            onClick={handleQuantizeAll}
            className="h-9 px-2.5 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] flex items-center gap-1"
            title="Quantize Notes to Grid"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Quantize</span>
          </button>

          <button
            onClick={() => handleTranspose(1)}
            className="h-9 w-8 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
            title="Transpose Up 1 Semitone"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => handleTranspose(-1)}
            className="h-9 w-8 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
            title="Transpose Down 1 Semitone"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>

          {/* Zoom Controls */}
          <button
            onClick={() => setBeatWidth((w) => Math.max(48, w - 16))}
            className="h-9 w-8 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
            title="Zoom Out Horizontally"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setBeatWidth((w) => Math.min(180, w + 16))}
            className="h-9 w-8 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
            title="Zoom In Horizontally"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setRowHeight((h) => (h >= 28 ? 18 : h + 4))}
            className="h-9 w-8 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
            title="Cycle Vertical Zoom"
          >
            <MoveHorizontal className="w-3.5 h-3.5 rotate-90" />
          </button>

          <button
            onClick={() => updatePattern((mp) => ({ ...mp, notes: [] }))}
            className="h-9 w-8 rounded-md bg-[#181E2B] hover:bg-red-950/50 border border-[#2A3346] text-[#CBD5E1] hover:text-red-300 flex items-center justify-center"
            title="Clear MIDI Pattern"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Piano Roll Canvas Area */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Playable Piano Keys */}
          <div className="w-16 sm:w-20 shrink-0 bg-[#0F131B] border-r border-[#222A39] flex flex-col">
            <div className="h-7 shrink-0 border-b border-[#222A39] flex items-center justify-center font-mono-tabular text-[10px] text-[#7D89A0]">
              KEYS
            </div>
            <div
              ref={pianoKeysRef}
              className="flex-1 overflow-hidden select-none"
            >
              <div style={{ height: totalHeight }}>
                <PianoRollKeys
                  pitches={pitches}
                  rowHeight={rowHeight}
                  activeInstrument={activeInstrument}
                />
              </div>
            </div>
          </div>

          {/* Right Note Grid */}
          <div
            ref={gridScrollRef}
            onScroll={handleGridScroll}
            className="flex-1 overflow-auto relative bg-[#0B0D11]"
          >
            {/* Beat Ruler */}
            <div
              className="sticky top-0 z-20 h-7 bg-[#11151E] border-b border-[#222A39] flex"
              style={{ width: totalWidth }}
            >
              {Array.from({ length: activePattern.lengthBeats }, (_, b) => (
                <div
                  key={b}
                  style={{ width: beatWidth }}
                  className="shrink-0 border-r border-[#283247] px-2 flex items-center font-mono-tabular text-[11px] font-semibold text-[#9AA6BD]"
                >
                  {Math.floor(b / 4) + 1}.{(b % 4) + 1}
                </div>
              ))}
            </div>

            {/* Grid & Notes */}
            <div
              onPointerDown={handleGridPointerDown}
              onPointerMove={handleGridPointerMove}
              onPointerUp={handleGridPointerUp}
              onPointerCancel={() => {
                tapStartRef.current = null;
              }}
              onContextMenu={(e) => e.preventDefault()}
              className="relative select-none cursor-crosshair"
              style={{ width: totalWidth, height: totalHeight }}
            >
              <PianoRollBackgroundGrid
                pitches={pitches}
                rowHeight={rowHeight}
                lengthBeats={activePattern.lengthBeats}
                subStep={subStep}
                beatWidth={beatWidth}
              />

              {/* MIDI Notes */}
              {activePattern.notes.map((note) => {
                const rowIdx = MAX_MIDI - note.pitch;
                if (rowIdx < 0 || rowIdx >= pitches.length) return null;
                const isSelected = selectedNoteIds.has(note.id);
                const left = note.startBeat * beatWidth;
                const width = Math.max(12, note.durationBeats * beatWidth);
                const top = rowIdx * rowHeight + 1;

                return (
                  <div
                    key={note.id}
                    onPointerDown={(e) => handleNotePointerDown(e, note, 'move')}
                    style={{
                      left,
                      top,
                      width,
                      height: rowHeight - 2,
                      backgroundColor: activeInstrument?.color || 'var(--studio-accent)',
                      opacity: 0.45 + note.velocity * 0.55,
                    }}
                    className={`absolute rounded-sm flex items-center justify-between pl-1.5 pr-0.5 text-[10px] font-mono-tabular font-bold text-[#0B0D11] cursor-grab active:cursor-grabbing select-none touch-none ${
                      isSelected ? 'ring-2 ring-white z-10' : 'border border-black/30'
                    }`}
                  >
                    <span className="truncate pointer-events-none">
                      {width > 34 ? midiLabel(note.pitch) : ''}
                    </span>
                    {/* Resize Handle */}
                    <div
                      onPointerDown={(e) => handleNotePointerDown(e, note, 'resize')}
                      className="w-4 sm:w-5 h-full cursor-ew-resize bg-black/20 hover:bg-black/40 rounded-r-sm shrink-0 touch-none"
                      title="Drag to resize note"
                    />
                  </div>
                );
              })}

              {/* Live Playhead */}
              {transport.isPlaying && (
                <div
                  className="absolute top-0 bottom-0 left-0 w-0.5 bg-white pointer-events-none z-20 will-change-transform"
                  style={{ transform: `translateX(${playheadBeat * beatWidth}px)` }}
                />
              )}
            </div>
          </div>
        </div>

        {/* Velocity Control Lane */}
        <div className="h-24 shrink-0 bg-[#0E121A] border-t border-[#222A39] flex">
          <div className="w-16 sm:w-20 shrink-0 border-r border-[#222A39] flex items-center justify-center font-mono-tabular text-[10px] text-[#7D89A0] px-1 text-center">
            VELOCITY
          </div>
          <div ref={velocityScrollRef} className="flex-1 overflow-x-auto overflow-y-hidden">
            <div
              className="relative h-full bg-[#090B0F]"
              style={{ width: totalWidth }}
            >
              {activePattern.notes.map((note) => {
                const left = note.startBeat * beatWidth;
                const barH = Math.round(note.velocity * 100);
                return (
                  <div
                    key={note.id}
                    onPointerDown={(e) => handleVelocityDrag(e, note)}
                    style={{ left: left + 1 }}
                    className="absolute bottom-0 top-1 w-5 cursor-ns-resize flex flex-col justify-end group touch-none"
                    title={`Velocity: ${Math.round(note.velocity * 100)}%`}
                  >
                    <div
                      className="w-full rounded-t-sm transition-colors group-hover:brightness-125"
                      style={{
                        height: `${barH}%`,
                        backgroundColor: activeInstrument?.color || 'var(--studio-accent)',
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
