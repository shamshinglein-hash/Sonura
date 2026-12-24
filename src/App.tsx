import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DemoBeatGenreId,
  NavSection,
  StudioProject,
  StudioSettings,
  TransportState,
} from './types/studio';
import {
  ACCENT_THEMES,
  DEFAULT_SETTINGS,
  createProjectFromTemplate,
} from './data/presets';
import { createProjectFromDemoBeat } from './data/demoBeats';
import {
  clearAllStorage,
  deleteProjectById,
  ensureInitialProject,
  listProjects,
  loadAudioBlob,
  loadProject,
  loadSettings,
  saveProject,
  saveSettings,
} from './storage/projectStorage';
import { soundEngine } from './audio/SoundEngine';
import { TransportBar } from './components/TransportBar';
import { NavigationRail } from './components/NavigationRail';
import { HomeView } from './components/HomeView';
import { AiStudioView } from './components/AiStudioView';
import { BeatMakerView } from './components/BeatMakerView';
import { PianoRollView } from './components/PianoRollView';
import { PlaylistView } from './components/PlaylistView';
import { InstrumentsView } from './components/InstrumentsView';
import { MixerView } from './components/MixerView';
import { SettingsView } from './components/SettingsView';
import { ExportModal } from './components/ExportModal';
import { OfflineIndicator } from './components/OfflineIndicator';

export default function App() {
  const [project, setProject] = useState<StudioProject | null>(null);
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [settings, setSettings] = useState<StudioSettings>(() => loadSettings());
  const [activeSection, setActiveSection] = useState<NavSection>('beat-maker');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [isExportOpen, setIsExportOpen] = useState(false);

  const [transport, setTransport] = useState<TransportState>({
    isPlaying: false,
    isRecording: false,
    currentBeat: 0,
    currentStep: 0,
    currentBar: 1,
  });

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const saveTimerRef = useRef<number | null>(null);
  const saveStatusRef = useRef<'saved' | 'saving'>('saved');
  const pendingProjectRef = useRef<StudioProject | null>(null);
  const autoSaveEnabledRef = useRef<boolean>(settings.autoSaveEnabled);
  autoSaveEnabledRef.current = settings.autoSaveEnabled;

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const isPortraitViewport = viewport.h > viewport.w;
  const isCssRotatedLandscape =
    settings.orientationMode === 'landscape' && isPortraitViewport;
  const isLandscapeLayout =
    settings.orientationMode === 'landscape' || !isPortraitViewport;

  useEffect(() => {
    document.documentElement.dataset.landscapeRotated = isCssRotatedLandscape
      ? 'true'
      : 'false';
  }, [isCssRotatedLandscape]);

  // Apply Accent Theme CSS variables
  useEffect(() => {
    const theme = ACCENT_THEMES[settings.accentTheme] || ACCENT_THEMES.amber;
    const root = document.documentElement;
    root.style.setProperty('--studio-accent', theme.accent);
    root.style.setProperty('--studio-accent-hover', theme.hover);
    root.style.setProperty('--studio-accent-soft', theme.soft);
    root.style.setProperty('--studio-accent-text', theme.text);
    saveSettings(settings);
  }, [settings]);

  // Preload audio blobs for a project into SoundEngine
  const preloadProjectAudioAssets = useCallback(async (proj: StudioProject) => {
    for (const asset of proj.audioAssets) {
      if (!soundEngine.getAudioBuffer(asset.id)) {
        const blob = await loadAudioBlob(asset.id);
        if (blob) {
          try {
            await soundEngine.loadAudioBlobIntoCache(asset.id, blob);
          } catch {
            // ignore corrupt blob
          }
        }
      }
    }
  }, []);

  // Initial load from IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { activeProject, allProjects } = await ensureInitialProject();
      if (!mounted) return;
      setProject(activeProject);
      setProjects(allProjects);
      soundEngine.updateProjectSnapshot(activeProject, settings);
      await preloadProjectAudioAssets(activeProject);
    })();
    return () => {
      mounted = false;
      soundEngine.stopPlayback();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync live project & settings to SoundEngine + debounced auto-save
  useEffect(() => {
    if (!project) return;
    soundEngine.updateProjectSnapshot(project, settings);

    if (!settings.autoSaveEnabled) {
      pendingProjectRef.current = null;
      return;
    }

    pendingProjectRef.current = project;
    if (saveStatusRef.current !== 'saving') {
      saveStatusRef.current = 'saving';
      setSaveStatus('saving');
    }

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(async () => {
      const target = pendingProjectRef.current;
      if (!target) return;
      pendingProjectRef.current = null;
      await saveProject(target);
      const savedCopy = { ...target, updatedAt: Date.now() };
      setProjects((prev) => [
        savedCopy,
        ...prev.filter((p) => p.id !== savedCopy.id),
      ]);
      saveStatusRef.current = 'saved';
      setSaveStatus('saved');
    }, 900);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [project, settings]);

  // Flush pending save and release stuck live voices when app moves to background
  useEffect(() => {
    const flushAndQuiet = () => {
      soundEngine.stopAllLiveVoices();
      const pending = pendingProjectRef.current;
      if (pending && autoSaveEnabledRef.current) {
        pendingProjectRef.current = null;
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        void saveProject(pending).then(() => {
          saveStatusRef.current = 'saved';
          setSaveStatus('saved');
        });
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushAndQuiet();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flushAndQuiet);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flushAndQuiet);
    };
  }, []);

  const handleUpdateProject = useCallback(
    (updater: (prev: StudioProject) => StudioProject) => {
      setProject((prev) => (prev ? updater(prev) : prev));
    },
    []
  );

  const startPlaybackWithMode = useCallback(
    (modeOverride?: 'pattern' | 'song') => {
      if (!project) return;
      const switchingMode = Boolean(modeOverride && modeOverride !== project.playbackMode);
      const targetProject = modeOverride
        ? { ...project, playbackMode: modeOverride }
        : project;
      if (switchingMode) {
        setProject(targetProject);
      }
      const startStep = switchingMode ? 0 : Math.round(transport.currentBeat * 4);
      soundEngine.startPlayback(targetProject, settings, startStep, (beat, step, bar) => {
        setTransport((prev) =>
          prev.isPlaying && prev.currentStep === step && prev.currentBar === bar && prev.currentBeat === beat
            ? prev
            : {
                ...prev,
                isPlaying: true,
                currentBeat: beat,
                currentStep: step,
                currentBar: bar,
              }
        );
      });
      setTransport((prev) => ({
        ...prev,
        isPlaying: true,
        ...(switchingMode ? { currentBeat: 0, currentStep: 0, currentBar: 1 } : {}),
      }));
    },
    [project, settings, transport.currentBeat]
  );

  const handleTogglePlay = useCallback(() => {
    if (!project) return;
    if (transport.isPlaying) {
      soundEngine.pausePlayback();
      setTransport((prev) => ({ ...prev, isPlaying: false }));
    } else {
      startPlaybackWithMode();
    }
  }, [project, transport.isPlaying, startPlaybackWithMode]);

  const handleStop = useCallback(() => {
    soundEngine.stopPlayback();
    setTransport({
      isPlaying: false,
      isRecording: false,
      currentBeat: 0,
      currentStep: 0,
      currentBar: 1,
    });
  }, []);

  const handleSaveProjectNow = useCallback(async () => {
    if (!project) return;
    pendingProjectRef.current = null;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    saveStatusRef.current = 'saving';
    setSaveStatus('saving');
    await saveProject(project);
    const savedCopy = { ...project, updatedAt: Date.now() };
    setProjects((prev) => [
      savedCopy,
      ...prev.filter((p) => p.id !== savedCopy.id),
    ]);
    saveStatusRef.current = 'saved';
    setSaveStatus('saved');
  }, [project]);

  // Spacebar play/pause shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      handleTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay]);

  const handleCreateProject = async (
    template: 'trap' | 'lofi' | 'house' | 'blank'
  ) => {
    handleStop();
    const created = createProjectFromTemplate(template);
    soundEngine.pruneAudioBuffers(new Set(created.audioAssets.map((a) => a.id)));
    await saveProject(created);
    const updatedList = await listProjects();
    setProjects(updatedList);
    setProject(created);
    setActiveSection('beat-maker');
  };

  const handleCreateFromDemoBeat = async (beatId: DemoBeatGenreId) => {
    handleStop();
    const created = createProjectFromDemoBeat(beatId);
    soundEngine.pruneAudioBuffers(new Set(created.audioAssets.map((a) => a.id)));
    await saveProject(created);
    const updatedList = await listProjects();
    setProjects(updatedList);
    setProject(created);
    soundEngine.startPlayback(
      created,
      settings,
      0,
      (beat, step, bar) => {
        setTransport((prev) => ({
          ...prev,
          isPlaying: true,
          currentBeat: beat,
          currentStep: step,
          currentBar: bar,
        }));
      }
    );
    setTransport({
      isPlaying: true,
      isRecording: false,
      currentBeat: 0,
      currentStep: 0,
      currentBar: 1,
    });
    setActiveSection('beat-maker');
  };

  const handleApplyAndPlayProject = useCallback(
    (nextProject: StudioProject, mode: 'pattern' | 'song') => {
      const target: StudioProject = { ...nextProject, playbackMode: mode };
      setProject(target);
      soundEngine.startPlayback(target, settings, 0, (beat, step, bar) => {
        setTransport((prev) => ({
          ...prev,
          isPlaying: true,
          currentBeat: beat,
          currentStep: step,
          currentBar: bar,
        }));
      });
      setTransport({
        isPlaying: true,
        isRecording: false,
        currentBeat: 0,
        currentStep: 0,
        currentBar: 1,
      });
    },
    [settings]
  );

  const handleOpenProject = async (id: string) => {
    handleStop();
    const loaded = await loadProject(id);
    if (!loaded) return;
    soundEngine.pruneAudioBuffers(new Set(loaded.audioAssets.map((a) => a.id)));
    await preloadProjectAudioAssets(loaded);
    await saveProject(loaded);
    setProject(loaded);
    setActiveSection('beat-maker');
  };

  const handleRenameProject = async (id: string, name: string) => {
    if (project && project.id === id) {
      handleUpdateProject((prev) => ({ ...prev, name }));
    } else {
      const target = await loadProject(id);
      if (target) {
        await saveProject({ ...target, name });
        setProjects(await listProjects());
      }
    }
  };

  const handleDuplicateProject = async (id: string) => {
    const source = id === project?.id ? project : await loadProject(id);
    if (!source) return;
    const now = Date.now();
    const copy: StudioProject = {
      ...JSON.parse(JSON.stringify(source)),
      id: `proj_${now}`,
      name: `${source.name} Copy`,
      createdAt: now,
      updatedAt: now,
    };
    await saveProject(copy);
    setProjects(await listProjects());
  };

  const handleDeleteProject = async (id: string) => {
    if (projects.length <= 1) return;
    await deleteProjectById(id);
    const remaining = await listProjects();
    setProjects(remaining);
    if (project?.id === id && remaining.length > 0) {
      handleStop();
      soundEngine.pruneAudioBuffers(
        new Set(remaining[0].audioAssets.map((a) => a.id))
      );
      setProject(remaining[0]);
      await preloadProjectAudioAssets(remaining[0]);
    }
  };

  const handleImportProjectJson = async (imported: StudioProject) => {
    handleStop();
    soundEngine.pruneAudioBuffers(new Set(imported.audioAssets.map((a) => a.id)));
    await saveProject(imported);
    setProjects(await listProjects());
    setProject(imported);
    setActiveSection('home');
  };

  const handleResetAllData = async () => {
    handleStop();
    soundEngine.pruneAudioBuffers(new Set());
    await clearAllStorage();
    setSettings(DEFAULT_SETTINGS);
    const { activeProject, allProjects } = await ensureInitialProject();
    setProject(activeProject);
    setProjects(allProjects);
    setActiveSection('home');
  };

  const handleToggleOrientation = useCallback(() => {
    setSettings((prev) => {
      const nextMode = prev.orientationMode === 'landscape' ? 'auto' : 'landscape';
      if (nextMode === 'landscape') {
        const orientationApi = screen.orientation as unknown as {
          lock?: (mode: string) => Promise<void>;
        };
        orientationApi?.lock?.('landscape')?.catch(() => {});
      }
      return { ...prev, orientationMode: nextMode };
    });
  }, []);

  if (!project) {
    return (
      <div className="h-full w-full bg-[#0B0D11] flex items-center justify-center text-sm text-[#9AA6BD]">
        Initializing Glein Studio...
      </div>
    );
  }

  return (
    <div
      style={
        isCssRotatedLandscape
          ? {
              position: 'fixed',
              top: 0,
              left: 0,
              width: '100dvh',
              height: '100dvw',
              transformOrigin: 'top left',
              transform: 'translateX(100dvw) rotate(90deg)',
            }
          : undefined
      }
      className={`${
        isCssRotatedLandscape ? '' : 'h-full w-full'
      } flex flex-col bg-[#0B0D11] text-[#EDF2F7] overflow-hidden`}
    >
      <TransportBar
        project={project}
        settings={settings}
        transport={transport}
        saveStatus={saveStatus}
        onTogglePlay={handleTogglePlay}
        onStop={handleStop}
        onChangeBpm={(bpm) =>
          handleUpdateProject((prev) => ({ ...prev, bpm }))
        }
        onToggleLoop={() =>
          handleUpdateProject((prev) => ({
            ...prev,
            loopEnabled: !prev.loopEnabled,
          }))
        }
        onToggleMetronome={() =>
          setSettings((prev) => ({
            ...prev,
            metronomeEnabled: !prev.metronomeEnabled,
          }))
        }
        onChangePlaybackMode={(mode) => {
          handleStop();
          handleUpdateProject((prev) => ({ ...prev, playbackMode: mode }));
        }}
        onOpenExport={() => setIsExportOpen(true)}
        onOpenHome={() => setActiveSection('home')}
        onToggleOrientation={handleToggleOrientation}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <NavigationRail
          activeSection={activeSection}
          isLandscapeLayout={isLandscapeLayout}
          onSelectSection={setActiveSection}
        />

        <main
          className={`flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden ${
            !isLandscapeLayout ? 'pb-16 lg:pb-0' : ''
          }`}
        >
          {activeSection === 'home' && (
            <HomeView
              activeProject={project}
              projects={projects}
              onCreateProject={handleCreateProject}
              onCreateFromDemoBeat={handleCreateFromDemoBeat}
              onOpenProject={handleOpenProject}
              onRenameProject={handleRenameProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onNavigate={setActiveSection}
              onOpenExport={() => setIsExportOpen(true)}
            />
          )}

          {activeSection === 'ai-studio' && (
            <AiStudioView
              project={project}
              transport={transport}
              onUpdateProject={handleUpdateProject}
              onApplyAndPlayProject={handleApplyAndPlayProject}
              onCreateFromDemoBeat={handleCreateFromDemoBeat}
              onStopPlayback={handleStop}
              onNavigate={setActiveSection}
              onOpenExport={() => setIsExportOpen(true)}
            />
          )}

          {activeSection === 'beat-maker' && (
            <BeatMakerView
              project={project}
              transport={transport}
              onUpdateProject={handleUpdateProject}
              onTogglePlayPattern={() => {
                if (transport.isPlaying && project.playbackMode === 'pattern') {
                  handleTogglePlay();
                } else {
                  startPlaybackWithMode('pattern');
                }
              }}
              onStop={handleStop}
              onSavePatternNow={handleSaveProjectNow}
            />
          )}

          {activeSection === 'piano-roll' && (
            <PianoRollView
              project={project}
              transport={transport}
              onUpdateProject={handleUpdateProject}
              onTogglePlayPattern={() => {
                if (transport.isPlaying && project.playbackMode === 'pattern') {
                  handleTogglePlay();
                } else {
                  startPlaybackWithMode('pattern');
                }
              }}
              onStop={handleStop}
            />
          )}

          {activeSection === 'playlist' && (
            <PlaylistView
              project={project}
              settings={settings}
              transport={transport}
              onUpdateProject={handleUpdateProject}
              onTogglePlaySong={() => {
                if (transport.isPlaying && project.playbackMode === 'song') {
                  handleTogglePlay();
                } else {
                  startPlaybackWithMode('song');
                }
              }}
              onStopPlayback={handleStop}
            />
          )}

          {activeSection === 'instruments' && (
            <InstrumentsView
              project={project}
              onUpdateProject={handleUpdateProject}
            />
          )}

          {activeSection === 'mixer' && (
            <MixerView
              project={project}
              onUpdateProject={handleUpdateProject}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              project={project}
              settings={settings}
              onUpdateSettings={(patch) =>
                setSettings((prev) => ({ ...prev, ...patch }))
              }
              onImportProjectJson={handleImportProjectJson}
              onResetAllData={handleResetAllData}
            />
          )}
        </main>
      </div>

      {isExportOpen && (
        <ExportModal
          project={project}
          onClose={() => setIsExportOpen(false)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
