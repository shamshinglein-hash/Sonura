import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Repeat,
  Download,
  AudioWaveform,
  Minus,
  Plus,
  RectangleHorizontal,
} from 'lucide-react';
import { StudioProject, StudioSettings, TransportState } from '../types/studio';
import { soundEngine } from '../audio/SoundEngine';

interface TransportBarProps {
  project: StudioProject;
  settings: StudioSettings;
  transport: TransportState;
  saveStatus: 'saved' | 'saving';
  onTogglePlay: () => void;
  onStop: () => void;
  onChangeBpm: (bpm: number) => void;
  onToggleLoop: () => void;
  onToggleMetronome: () => void;
  onChangePlaybackMode: (mode: 'pattern' | 'song') => void;
  onOpenExport: () => void;
  onOpenHome: () => void;
  onToggleOrientation: () => void;
}

export const TransportBar: React.FC<TransportBarProps> = ({
  project,
  settings,
  transport,
  saveStatus,
  onTogglePlay,
  onStop,
  onChangeBpm,
  onToggleLoop,
  onToggleMetronome,
  onChangePlaybackMode,
  onOpenExport,
  onOpenHome,
  onToggleOrientation,
}) => {
  const masterBarRef = useRef<HTMLDivElement>(null);
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    let raf = 0;
    let level = 0;
    let lastDraw = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - lastDraw < 30) return;
      lastDraw = now;

      const live = soundEngine.getChannelPeakLevel('master');
      const next = live > level ? live : level * 0.82;
      if (next < 0.004 && level < 0.004) return;
      level = next < 0.004 ? 0 : next;

      const el = masterBarRef.current;
      if (el) {
        el.style.width = `${Math.min(100, Math.round(level * 100))}%`;
        el.style.backgroundColor =
          level > 0.9 ? '#EF4444' : level > 0.72 ? '#F59E0B' : '#10B981';
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleTapTempo = () => {
    const now = performance.now();
    const taps = tapTimesRef.current.filter((t) => now - t < 2200);
    taps.push(now);
    tapTimesRef.current = taps;
    if (taps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < taps.length; i++) {
        sum += taps[i] - taps[i - 1];
      }
      const avgMs = sum / (taps.length - 1);
      const nextBpm = Math.round(60000 / avgMs);
      if (nextBpm >= 40 && nextBpm <= 240) {
        onChangeBpm(nextBpm);
      }
    }
  };

  const beatInBar = (Math.floor(transport.currentBeat) % project.timeSignatureNumerator) + 1;
  const stepInBeat = (transport.currentStep % 4) + 1;
  const barStr = String(transport.currentBar).padStart(3, '0');
  const timecode = `${barStr}:${beatInBar}:${stepInBeat}`;

  return (
    <header className="shrink-0 bg-[#0F131B] border-b border-[#222A39] px-3 sm:px-5 py-2 sm:py-0 sm:h-14 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4 z-30">
      {/* Zone 1: Brand + Project */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <button
          onClick={onOpenHome}
          className="font-display font-bold text-base tracking-tight text-white hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 flex items-center gap-2"
          title="Return to Studio Home"
        >
          <span
            className="w-2.5 h-2.5 rounded-sm shrink-0"
            style={{ backgroundColor: 'var(--studio-accent)' }}
          />
          <span>Glein Studio</span>
        </button>
        <span className="hidden md:inline text-[#3D4961]" aria-hidden="true">
          /
        </span>
        <button
          onClick={onOpenHome}
          className="hidden md:inline-block text-sm text-[#9AA6BD] hover:text-white truncate max-w-[160px] transition-colors"
          title={project.name}
        >
          {project.name}
        </button>
      </div>

      {/* Zone 2: Transport & Tempo Center */}
      <div className="order-3 sm:order-2 w-full sm:w-auto flex items-center justify-between sm:justify-center gap-1.5 sm:gap-2.5 overflow-x-auto no-scrollbar">
        {/* Pattern / Song Mode Switch */}
        <div className="flex items-center bg-[#090B0F] border border-[#222A39] rounded-md p-0.5 shrink-0">
          <button
            onClick={() => onChangePlaybackMode('pattern')}
            className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
              project.playbackMode === 'pattern'
                ? 'bg-[var(--studio-accent)] text-[#0B0D11]'
                : 'text-[#8C98B0] hover:text-white'
            }`}
            title="Play active Beat Pattern and MIDI Pattern"
          >
            PAT
          </button>
          <button
            onClick={() => onChangePlaybackMode('song')}
            className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
              project.playbackMode === 'song'
                ? 'bg-[var(--studio-accent)] text-[#0B0D11]'
                : 'text-[#8C98B0] hover:text-white'
            }`}
            title="Play full Playlist arrangement"
          >
            SONG
          </button>
        </div>

        {/* Play / Pause & Stop */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onTogglePlay}
            className={`h-9 min-w-[40px] px-2.5 rounded-md flex items-center justify-center transition-colors ${
              transport.isPlaying
                ? 'bg-[var(--studio-accent)] text-[#0B0D11]'
                : 'bg-[#1B2230] text-white hover:bg-[#252E42] border border-[#2C364C]'
            }`}
            aria-label={transport.isPlaying ? 'Pause' : 'Play'}
            title={transport.isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          >
            {transport.isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          </button>
          <button
            onClick={onStop}
            className="h-9 w-9 rounded-md bg-[#1B2230] text-[#CBD5E1] hover:text-white hover:bg-[#252E42] border border-[#2C364C] flex items-center justify-center transition-colors"
            aria-label="Stop"
            title="Stop & Return to Start"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        </div>

        {/* Timecode Display */}
        <div className="hidden sm:flex items-center px-2.5 h-9 rounded-md bg-[#090B0F] border border-[#222A39] font-mono-tabular text-xs font-semibold text-[#E2E8F0] tracking-wider shrink-0">
          {timecode}
        </div>

        {/* BPM Stepper + Tap */}
        <div className="flex items-center bg-[#090B0F] border border-[#222A39] rounded-md h-9 px-1 gap-0.5 shrink-0">
          <button
            onClick={() => onChangeBpm(Math.max(40, project.bpm - 1))}
            className="w-7 h-7 rounded flex items-center justify-center text-[#8C98B0] hover:text-white hover:bg-[#1B2230]"
            aria-label="Decrease BPM"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleTapTempo}
            className="px-1.5 font-mono-tabular text-xs font-semibold text-white hover:text-[var(--studio-accent-text)] transition-colors whitespace-nowrap"
            title="Click repeatedly to Tap Tempo"
          >
            {project.bpm} <span className="text-[10px] text-[#78859E] font-normal">BPM</span>
          </button>
          <button
            onClick={() => onChangeBpm(Math.min(240, project.bpm + 1))}
            className="w-7 h-7 rounded flex items-center justify-center text-[#8C98B0] hover:text-white hover:bg-[#1B2230]"
            aria-label="Increase BPM"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Loop & Metronome */}
        <button
          onClick={onToggleLoop}
          className={`h-9 w-9 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
            project.loopEnabled
              ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
              : 'bg-[#151A24] border-[#252D3D] text-[#8C98B0] hover:text-white'
          }`}
          aria-label="Toggle Loop"
          title="Loop Playback"
        >
          <Repeat className="w-4 h-4" />
        </button>

        <button
          onClick={onToggleMetronome}
          className={`h-9 px-2.5 rounded-md flex items-center gap-1.5 border text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
            settings.metronomeEnabled
              ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
              : 'bg-[#151A24] border-[#252D3D] text-[#8C98B0] hover:text-white'
          }`}
          aria-label="Toggle Metronome"
          title="Metronome Click"
        >
          <AudioWaveform className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Click</span>
        </button>
      </div>

      {/* Zone 3: Master Peak + Export Action */}
      <div className="order-2 sm:order-3 flex items-center gap-2 sm:gap-3 shrink-0">
        <span className="hidden xl:inline text-[11px] text-[#7D89A0] whitespace-nowrap">
          {saveStatus === 'saving' ? 'Saving...' : 'Saved'}
        </span>

        {/* Real-time Master Output Level Bar */}
        <div
          className="hidden sm:flex items-center w-16 h-2 bg-[#090B0F] rounded-sm overflow-hidden border border-[#222A39]"
          title="Master Output Level"
        >
          <div
            ref={masterBarRef}
            className="h-full"
            style={{ width: '0%', backgroundColor: '#10B981' }}
          />
        </div>

        <button
          onClick={onToggleOrientation}
          className={`h-9 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            settings.orientationMode === 'landscape'
              ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
              : 'bg-[#151A24] border-[#252D3D] text-[#8C98B0] hover:text-white'
          }`}
          title="Toggle Landscape Studio Orientation"
        >
          <RectangleHorizontal className="w-3.5 h-3.5" />
          <span className="hidden md:inline">
            {settings.orientationMode === 'landscape' ? 'Landscape' : 'Auto'}
          </span>
        </button>

        <button
          onClick={onOpenExport}
          className="h-9 px-3.5 rounded-md bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
