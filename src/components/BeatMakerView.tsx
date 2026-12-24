import React, { useState } from 'react';
import {
  Plus,
  Copy,
  ClipboardPaste,
  Trash2,
  Shuffle,
  SlidersHorizontal,
  Volume2,
  Play,
  Square,
  Save,
  Check,
} from 'lucide-react';
import { DemoBeatGenreId, DrumLane, DrumLaneId, DrumPattern, StudioProject, TransportState } from '../types/studio';
import { createDefaultDrumLanes } from '../data/presets';
import { DEMO_BEATS, applyDemoBeatIntoProject } from '../data/demoBeats';
import { soundEngine } from '../audio/SoundEngine';

interface BeatMakerViewProps {
  project: StudioProject;
  transport: TransportState;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onTogglePlayPattern: () => void;
  onStop: () => void;
  onSavePatternNow: () => Promise<void>;
}

export const BeatMakerView: React.FC<BeatMakerViewProps> = ({
  project,
  transport,
  onUpdateProject,
  onTogglePlayPattern,
  onStop,
  onSavePatternNow,
}) => {
  const [editMode, setEditMode] = useState<'toggle' | 'velocity'>('toggle');
  const [expandedLaneId, setExpandedLaneId] = useState<DrumLaneId | null>(null);
  const [copiedPattern, setCopiedPattern] = useState<DrumPattern | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);

  const activePattern =
    project.drumPatterns.find((p) => p.id === project.activeDrumPatternId) ||
    project.drumPatterns[0];

  const updateActivePattern = (updater: (dp: DrumPattern) => DrumPattern) => {
    onUpdateProject((prev) => ({
      ...prev,
      drumPatterns: prev.drumPatterns.map((dp) =>
        dp.id === activePattern.id ? updater(dp) : dp
      ),
    }));
  };

  const handleToggleStep = (laneId: DrumLaneId, stepIdx: number) => {
    const lane = activePattern.lanes.find((l) => l.id === laneId);
    if (!lane) return;

    if (editMode === 'velocity') {
      const currentVel = lane.steps[stepIdx].velocity;
      const nextVel = currentVel >= 0.95 ? 0.45 : Number((currentVel + 0.2).toFixed(2));
      updateActivePattern((dp) => ({
        ...dp,
        lanes: dp.lanes.map((l) =>
          l.id === laneId
            ? {
                ...l,
                steps: l.steps.map((s, idx) =>
                  idx === stepIdx ? { ...s, active: true, velocity: nextVel } : s
                ),
              }
            : l
        ),
      }));
      soundEngine.auditionDrum({ ...lane, volume: lane.volume * nextVel });
      return;
    }

    const willBeActive = !lane.steps[stepIdx].active;
    updateActivePattern((dp) => ({
      ...dp,
      lanes: dp.lanes.map((l) =>
        l.id === laneId
          ? {
              ...l,
              steps: l.steps.map((s, idx) =>
                idx === stepIdx ? { ...s, active: willBeActive } : s
              ),
            }
          : l
      ),
    }));

    if (willBeActive && !transport.isPlaying) {
      soundEngine.auditionDrum(lane);
    }
  };

  const handleCreatePattern = () => {
    const nextNum = project.drumPatterns.length + 1;
    const newId = `dp_${Date.now()}`;
    const newPattern: DrumPattern = {
      id: newId,
      name: `Beat ${String.fromCharCode(64 + Math.min(26, nextNum))}`,
      swing: 0.06,
      lanes: createDefaultDrumLanes('empty'),
    };
    onUpdateProject((prev) => ({
      ...prev,
      drumPatterns: [...prev.drumPatterns, newPattern],
      activeDrumPatternId: newId,
    }));
  };

  const handleCopyPattern = () => {
    setCopiedPattern(JSON.parse(JSON.stringify(activePattern)));
  };

  const handlePastePattern = () => {
    if (!copiedPattern) return;
    updateActivePattern((dp) => ({
      ...dp,
      swing: copiedPattern.swing,
      lanes: JSON.parse(JSON.stringify(copiedPattern.lanes)),
    }));
  };

  const handleClearPattern = () => {
    updateActivePattern((dp) => ({
      ...dp,
      lanes: dp.lanes.map((l) => ({
        ...l,
        steps: l.steps.map((s) => ({ ...s, active: false })),
      })),
    }));
  };

  const handleRandomizeGroove = () => {
    updateActivePattern((dp) => ({
      ...dp,
      lanes: dp.lanes.map((l) => {
        const density =
          l.id === 'kick'
            ? 0.25
            : l.id === 'snare'
              ? 0.16
              : l.id === 'closedHat'
                ? 0.55
                : 0.15;
        return {
          ...l,
          steps: l.steps.map((_, idx) => {
            const forceKick = l.id === 'kick' && idx === 0;
            const forceSnare = l.id === 'snare' && (idx === 4 || idx === 12);
            const active = forceKick || forceSnare || Math.random() < density;
            return {
              active,
              velocity: idx % 4 === 0 ? 0.92 : Number((0.6 + Math.random() * 0.3).toFixed(2)),
            };
          }),
        };
      }),
    }));
  };

  const updateLane = (laneId: DrumLaneId, patch: Partial<DrumLane>) => {
    updateActivePattern((dp) => ({
      ...dp,
      lanes: dp.lanes.map((l) => (l.id === laneId ? { ...l, ...patch } : l)),
    }));
  };

  const isPatternPlaying = transport.isPlaying && project.playbackMode === 'pattern';

  return (
    <div className="flex flex-col h-full bg-[#0B0D11] overflow-hidden">
      {/* Toolbar */}
      <div className="shrink-0 px-4 py-3 bg-[#11151E] border-b border-[#222A39] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="font-display text-base font-bold text-white mr-1">Beat Maker</h1>

          <select
            value={activePattern.id}
            onChange={(e) =>
              onUpdateProject((prev) => ({ ...prev, activeDrumPatternId: e.target.value }))
            }
            className="h-9 px-3 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs font-medium text-white focus:outline-none focus:border-[var(--studio-accent)]"
          >
            {project.drumPatterns.map((dp) => (
              <option key={dp.id} value={dp.id}>
                {dp.name}
              </option>
            ))}
          </select>

          <select
            value=""
            onChange={(e) => {
              const genreId = e.target.value as DemoBeatGenreId;
              if (!genreId) return;
              const beatProj = applyDemoBeatIntoProject(project, genreId);
              const newDrum = beatProj.drumPatterns[0];
              onUpdateProject((prev) => ({
                ...prev,
                bpm: beatProj.bpm,
                drumPatterns: prev.drumPatterns.map((dp) =>
                  dp.id === activePattern.id
                    ? { ...newDrum, id: dp.id, name: newDrum.name }
                    : dp
                ),
              }));
            }}
            className="h-9 px-2.5 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs font-medium text-[var(--studio-accent-text)] focus:outline-none"
            title="Load Genre Demo Beat Drum Pattern"
          >
            <option value="">Demo Beats...</option>
            {DEMO_BEATS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.genreLabel} ({b.bpm} BPM)
              </option>
            ))}
          </select>

          <button
            onClick={handleCreatePattern}
            className="h-9 px-3 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>

          <button
            onClick={onTogglePlayPattern}
            className={`h-10 px-3.5 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              isPatternPlaying
                ? 'bg-[var(--studio-accent)] text-[#0B0D11] border-[var(--studio-accent)]'
                : 'bg-[#181E2B] text-white border-[#2A3346] hover:bg-[#222B3C]'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isPatternPlaying ? 'Playing' : 'Audition Beat'}</span>
          </button>

          <button
            onClick={onStop}
            className="h-10 w-10 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] hover:text-white flex items-center justify-center shrink-0"
            title="Stop Playback"
            aria-label="Stop Beat"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>

          <button
            onClick={async () => {
              await onSavePatternNow();
              setSavedFlash(true);
              window.setTimeout(() => setSavedFlash(false), 1600);
            }}
            className={`h-10 px-3 rounded-md border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              savedFlash
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                : 'bg-[#181E2B] hover:bg-[#222B3C] border-[#2A3346] text-[#CBD5E1] hover:text-white'
            }`}
            title="Save Pattern to Device Storage"
          >
            {savedFlash ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savedFlash ? 'Saved' : 'Save'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Edit Mode: Toggle vs Velocity */}
          <div className="flex items-center bg-[#090B0F] border border-[#222A39] rounded-md p-0.5">
            <button
              onClick={() => setEditMode('toggle')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                editMode === 'toggle'
                  ? 'bg-[#222B3C] text-white'
                  : 'text-[#8492AA] hover:text-white'
              }`}
            >
              Steps
            </button>
            <button
              onClick={() => setEditMode('velocity')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                editMode === 'velocity'
                  ? 'bg-[#222B3C] text-[var(--studio-accent-text)]'
                  : 'text-[#8492AA] hover:text-white'
              }`}
            >
              Velocity
            </button>
          </div>

          {/* Swing */}
          <div className="flex items-center gap-2 px-2.5 h-9 rounded-md bg-[#151A24] border border-[#222A39]">
            <span className="text-[11px] text-[#8C98B0] whitespace-nowrap">Swing</span>
            <input
              type="range"
              min={0}
              max={0.45}
              step={0.01}
              value={activePattern.swing}
              onChange={(e) =>
                updateActivePattern((dp) => ({ ...dp, swing: parseFloat(e.target.value) }))
              }
              className="studio-slider w-16 sm:w-20"
            />
            <span className="font-mono-tabular text-[11px] text-[#CBD5E1] w-8 text-right">
              {Math.round((activePattern.swing / 0.45) * 100)}%
            </span>
          </div>

          <button
            onClick={handleCopyPattern}
            className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
            title="Copy Pattern"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handlePastePattern}
            disabled={!copiedPattern}
            className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-[#222B3C] disabled:opacity-40 border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
            title="Paste Pattern"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleRandomizeGroove}
            className="h-9 px-2.5 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 whitespace-nowrap"
            title="Generate Beat Groove"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Generate</span>
          </button>
          <button
            onClick={handleClearPattern}
            className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-red-950/50 border border-[#2A3346] hover:border-red-500/40 text-[#CBD5E1] hover:text-red-300 flex items-center justify-center"
            title="Clear All Steps"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Sequencer Grid */}
      <div className="flex-1 overflow-auto p-3 sm:p-5 pb-24 lg:pb-6">
        <div className="min-w-[820px] max-w-6xl mx-auto">
          {/* Step Ruler Header */}
          <div className="grid grid-cols-[206px_1fr] sm:grid-cols-[246px_1fr] gap-3 mb-2 items-center">
            <div className="text-[11px] font-medium text-[#7D89A0] px-2">
              Drum Channels ({activePattern.lanes.length})
            </div>
            <div className="grid grid-cols-16 gap-1.5">
              {Array.from({ length: 16 }, (_, idx) => {
                const isCurrent = transport.isPlaying && transport.currentStep === idx;
                const isBeatStart = idx % 4 === 0;
                return (
                  <div
                    key={idx}
                    className={`h-6 rounded flex items-center justify-center font-mono-tabular text-[11px] font-semibold transition-colors ${
                      isCurrent
                        ? 'bg-[var(--studio-accent)] text-[#0B0D11]'
                        : isBeatStart
                          ? 'bg-[#19202D] text-[#E2E8F0]'
                          : 'text-[#6B778D]'
                    }`}
                  >
                    {idx + 1}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Drum Lanes */}
          <div className="space-y-2">
            {activePattern.lanes.map((lane) => {
              const isExpanded = expandedLaneId === lane.id;
              return (
                <div
                  key={lane.id}
                  className="bg-[#12161F] border border-[#222A39] rounded-lg overflow-hidden"
                >
                  <div className="grid grid-cols-[206px_1fr] sm:grid-cols-[246px_1fr] gap-3 p-2 items-center">
                    {/* Lane Header / Audition Pad */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        onPointerDown={() => soundEngine.auditionDrum(lane)}
                        className="flex-1 h-12 px-2.5 rounded-md bg-[#181E2B] hover:bg-[#222A3C] active:scale-[0.97] border border-[#293245] flex items-center gap-2 min-w-0 transition-all text-left select-none"
                        title={`Tap to trigger ${lane.name}`}
                      >
                        <span
                          className="w-2.5 h-6 rounded-sm shrink-0"
                          style={{ backgroundColor: lane.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-white truncate">
                            {lane.name}
                          </div>
                          <div className="font-mono-tabular text-[10px] text-[#7D89A0]">
                            Vol {Math.round(lane.volume * 100)}%
                          </div>
                        </div>
                      </button>

                      <button
                        onClick={() => updateLane(lane.id, { muted: !lane.muted })}
                        className={`w-8 h-12 rounded text-[11px] font-bold border transition-colors ${
                          lane.muted
                            ? 'bg-red-500/20 border-red-500/50 text-red-300'
                            : 'bg-[#171C27] border-[#252D3D] text-[#8492AA] hover:text-white'
                        }`}
                        title="Mute Lane"
                      >
                        M
                      </button>
                      <button
                        onClick={() => updateLane(lane.id, { solo: !lane.solo })}
                        className={`w-8 h-12 rounded text-[11px] font-bold border transition-colors ${
                          lane.solo
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                            : 'bg-[#171C27] border-[#252D3D] text-[#8492AA] hover:text-white'
                        }`}
                        title="Solo Lane"
                      >
                        S
                      </button>
                      <button
                        onClick={() =>
                          setExpandedLaneId(isExpanded ? null : lane.id)
                        }
                        className={`w-8 h-12 rounded flex items-center justify-center border transition-colors ${
                          isExpanded
                            ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
                            : 'bg-[#171C27] border-[#252D3D] text-[#8492AA] hover:text-white'
                        }`}
                        title="Lane Tone & Volume"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* 16 Steps */}
                    <div className="grid grid-cols-16 gap-1.5">
                      {lane.steps.map((step, idx) => {
                        const isBeatAlt = Math.floor(idx / 4) % 2 === 1;
                        const isPlayhead = transport.isPlaying && transport.currentStep === idx;
                        return (
                          <button
                            key={idx}
                            onClick={() => handleToggleStep(lane.id, idx)}
                            className={`relative h-12 rounded-md border transition-transform active:scale-95 overflow-hidden flex flex-col justify-end select-none ${
                              step.active
                                ? 'border-white/25'
                                : isBeatAlt
                                  ? 'bg-[#171D2A] border-[#262F42] hover:border-[#394662]'
                                  : 'bg-[#121620] border-[#222A3A] hover:border-[#394662]'
                            } ${isPlayhead ? 'ring-2 ring-white/80' : ''}`}
                            style={{
                              backgroundColor: step.active ? `${lane.color}28` : undefined,
                              borderColor: step.active ? lane.color : undefined,
                            }}
                            aria-label={`${lane.name} step ${idx + 1}`}
                          >
                            {step.active && (
                              <div
                                className="w-full transition-all"
                                style={{
                                  height: `${Math.round(step.velocity * 100)}%`,
                                  backgroundColor: lane.color,
                                  opacity: 0.85,
                                }}
                              />
                            )}
                            {isPlayhead && !step.active && (
                              <div className="absolute inset-0 bg-white/10 pointer-events-none" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Expanded Lane Sound Controls */}
                  {isExpanded && (
                    <div className="px-4 py-3 bg-[#0E1118] border-t border-[#202736] flex flex-wrap items-center gap-6">
                      <div className="flex items-center gap-2.5 min-w-[170px]">
                        <Volume2 className="w-3.5 h-3.5 text-[#8492AA]" />
                        <span className="text-xs text-[#9AA6BD] w-12">Volume</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          value={lane.volume}
                          onChange={(e) =>
                            updateLane(lane.id, { volume: parseFloat(e.target.value) })
                          }
                          className="studio-slider w-24"
                        />
                        <span className="font-mono-tabular text-[11px] text-white w-9 text-right">
                          {Math.round(lane.volume * 100)}%
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 min-w-[170px]">
                        <span className="text-xs text-[#9AA6BD] w-10">Pitch</span>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={lane.pitch}
                          onChange={(e) =>
                            updateLane(lane.id, { pitch: parseInt(e.target.value, 10) })
                          }
                          className="studio-slider w-24"
                        />
                        <span className="font-mono-tabular text-[11px] text-white w-10 text-right">
                          {lane.pitch > 0 ? `+${lane.pitch}` : lane.pitch} st
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 min-w-[170px]">
                        <span className="text-xs text-[#9AA6BD] w-10">Decay</span>
                        <input
                          type="range"
                          min={0.3}
                          max={2.0}
                          step={0.05}
                          value={lane.decay}
                          onChange={(e) =>
                            updateLane(lane.id, { decay: parseFloat(e.target.value) })
                          }
                          className="studio-slider w-24"
                        />
                        <span className="font-mono-tabular text-[11px] text-white w-10 text-right">
                          {lane.decay.toFixed(2)}x
                        </span>
                      </div>
                    </div>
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
