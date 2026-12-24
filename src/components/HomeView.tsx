import React, { useState } from 'react';
import {
  Plus,
  FolderOpen,
  Trash2,
  Copy,
  Pencil,
  Check,
  Search,
  Grid3X3,
  Piano,
  Layers,
  Sliders,
  Download,
  Wand2,
} from 'lucide-react';
import { DemoBeatGenreId, NavSection, StudioProject } from '../types/studio';
import { DEMO_BEATS } from '../data/demoBeats';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  activeProject: StudioProject;
  projects: StudioProject[];
  onCreateProject: (template: 'trap' | 'lofi' | 'house' | 'blank') => void;
  onCreateFromDemoBeat: (beatId: DemoBeatGenreId) => void;
  onOpenProject: (id: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onNavigate: (section: NavSection) => void;
  onOpenExport: () => void;
}

const TEMPLATES: {
  id: 'trap' | 'lofi' | 'house' | 'blank';
  title: string;
  subtitle: string;
  bpm: string;
  color: string;
}[] = [
  {
    id: 'trap',
    title: 'Trap 808 Kit',
    subtitle: 'Punchy drums, tuned 808 sub, and synth lead',
    bpm: '132 BPM',
    color: '#EF4444',
  },
  {
    id: 'lofi',
    title: 'Lo-Fi Chill Keys',
    subtitle: 'Swung groove, warm electric piano chords',
    bpm: '84 BPM',
    color: '#3B82F6',
  },
  {
    id: 'house',
    title: 'House 124 Groove',
    subtitle: 'Four-on-the-floor kick, crisp hats, synth bass',
    bpm: '124 BPM',
    color: '#10B981',
  },
  {
    id: 'blank',
    title: 'Blank Session',
    subtitle: 'Empty sequencer and arrangement ready from scratch',
    bpm: '120 BPM',
    color: '#8B5CF6',
  },
];

export const HomeView: React.FC<HomeViewProps> = ({
  activeProject,
  projects,
  onCreateProject,
  onCreateFromDemoBeat,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onNavigate,
  onOpenExport,
}) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const commitRename = (id: string) => {
    const trimmed = draftName.trim();
    if (trimmed) onRenameProject(id, trimmed);
    setEditingId(null);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D11] p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Active Session Overview */}
        <section className="bg-[#12161F] border border-[#222A39] rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="text-xs text-[#8C98B0] flex items-center gap-2">
              <span>Current Session</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{activeProject.bpm} BPM</span>
              <span aria-hidden="true">·</span>
              <span>{activeProject.tracks.length} Tracks</span>
              <span aria-hidden="true">·</span>
              <span>{activeProject.clips.length} Clips</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white truncate">
              {activeProject.name}
            </h1>
            <p className="text-sm text-[#9AA6BD]">
              Jump straight into step sequencing, piano roll composition, multitrack recording, or mastering.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('ai-studio')}
              className="h-10 px-4 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4" />
              <span>AI Studio &amp; Demo Beats</span>
            </button>
            <button
              onClick={() => onNavigate('beat-maker')}
              className="h-10 px-3.5 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
            >
              <Grid3X3 className="w-4 h-4" />
              <span>Beat Maker</span>
            </button>
            <button
              onClick={() => onNavigate('piano-roll')}
              className="h-10 px-3.5 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Piano className="w-4 h-4" />
              <span>Piano Roll</span>
            </button>
            <button
              onClick={() => onNavigate('playlist')}
              className="h-10 px-3.5 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Layers className="w-4 h-4" />
              <span>Playlist</span>
            </button>
            <button
              onClick={() => onNavigate('mixer')}
              className="h-10 px-3.5 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Sliders className="w-4 h-4" />
              <span>Mixer</span>
            </button>
            <button
              onClick={onOpenExport}
              className="h-10 px-3.5 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Export</span>
            </button>
            <PWAInstallButton variant="compact" />
          </div>
        </section>

        {/* New Project Templates */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">
              Start New Project
            </h2>
            <span className="text-xs text-[#7D89A0]">Instant studio templates</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => onCreateProject(tpl.id)}
                className="text-left p-4 rounded-xl bg-[#12161F] hover:bg-[#171C28] border border-[#222A39] hover:border-[#344059] transition-colors flex flex-col justify-between gap-3 group"
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className="w-3 h-3 rounded-sm"
                    style={{ backgroundColor: tpl.color }}
                  />
                  <span className="font-mono-tabular text-[11px] text-[#7D89A0]">
                    {tpl.bpm}
                  </span>
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-white group-hover:text-[var(--studio-accent-text)] transition-colors flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>{tpl.title}</span>
                  </div>
                  <p className="text-xs text-[#8492AA] mt-1 leading-relaxed">
                    {tpl.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {/* 10 Genre Demo Beats Quick Start */}
          <div className="pt-2 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">
                Genre Demo Beats
              </h3>
              <button
                onClick={() => onNavigate('ai-studio')}
                className="text-xs font-medium text-[var(--studio-accent-text)] hover:underline"
              >
                Open AI Producer
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {DEMO_BEATS.map((beat) => (
                <button
                  key={beat.id}
                  onClick={() => onCreateFromDemoBeat(beat.id)}
                  className="text-left p-3 rounded-lg bg-[#12161F] hover:bg-[#171C28] border border-[#222A39] hover:border-[#344059] transition-colors"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-white truncate">
                      {beat.genreLabel}
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#7D89A0] shrink-0">
                      {beat.bpm}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#8492AA] truncate mt-0.5">
                    {beat.keySignature} · {beat.melodyName}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Saved Projects Library */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Saved Projects ({projects.length})
              </h2>
              <p className="text-xs text-[#7D89A0]">
                Stored locally in your browser database with automatic saving
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#7D89A0] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects..."
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#12161F] border border-[#222A39] text-xs text-white placeholder-[#6B778D] focus:outline-none focus:border-[var(--studio-accent)]"
              />
            </div>
          </div>

          <div className="bg-[#12161F] border border-[#222A39] rounded-xl divide-y divide-[#1D2432] overflow-hidden">
            {filteredProjects.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#8492AA]">
                No projects match "{search}".
              </div>
            ) : (
              filteredProjects.map((proj) => {
                const isCurrent = proj.id === activeProject.id;
                const isEditing = editingId === proj.id;
                return (
                  <div
                    key={proj.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      isCurrent ? 'bg-[#171D2A]' : 'hover:bg-[#151A24]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      {isEditing ? (
                        <div className="flex items-center gap-2 max-w-sm">
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(proj.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="flex-1 h-8 px-2.5 rounded bg-[#0B0D11] border border-[var(--studio-accent)] text-sm text-white focus:outline-none"
                          />
                          <button
                            onClick={() => commitRename(proj.id)}
                            className="h-8 px-2.5 rounded bg-[var(--studio-accent)] text-[#0B0D11] text-xs font-bold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold text-white truncate">
                            {proj.name}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] font-medium text-[var(--studio-accent-text)]">
                              · Active
                            </span>
                          )}
                        </div>
                      )}

                      <div className="text-xs text-[#7D89A0] flex items-center gap-2 flex-wrap">
                        <span className="font-mono-tabular">{proj.bpm} BPM</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.drumPatterns.length} Drum Patterns</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.midiPatterns.length} MIDI Patterns</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Updated {new Date(proj.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isCurrent && (
                        <button
                          onClick={() => onOpenProject(proj.id)}
                          className="h-9 px-3 rounded-md bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>Open</span>
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setEditingId(proj.id);
                          setDraftName(proj.name);
                        }}
                        className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
                        title="Rename Project"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDuplicateProject(proj.id)}
                        className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
                        title="Duplicate Project"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteProject(proj.id)}
                        disabled={projects.length <= 1}
                        className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-red-950/50 disabled:opacity-35 border border-[#2A3346] text-red-300 flex items-center justify-center"
                        title={
                          projects.length <= 1
                            ? 'Keep at least one project'
                            : 'Delete Project'
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
