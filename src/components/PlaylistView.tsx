import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Plus,
  Mic,
  Square,
  Upload,
  Copy,
  ClipboardPaste,
  Trash2,
  Play,
  Scissors,
  ZoomIn,
  ZoomOut,
  X,
  Sparkles,
} from 'lucide-react';
import {
  ClipKind,
  PlaylistClip,
  PlaylistTrack,
  StudioProject,
  StudioSettings,
  TransportState,
  VoiceFxConfig,
  VoiceToneMode,
} from '../types/studio';
import { VOICE_FX_PRESETS } from '../data/presets';
import { soundEngine } from '../audio/SoundEngine';
import { decodeBlobToAudioAsset } from '../audio/OfflineRenderer';
import { saveAudioBlob } from '../storage/projectStorage';

interface PlaylistViewProps {
  project: StudioProject;
  settings: StudioSettings;
  transport: TransportState;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onTogglePlaySong: () => void;
  onStopPlayback: () => void;
}

const PlaylistTrackSlots = React.memo<{
  trackId: string;
  totalBars: number;
  barWidth: number;
  brushName: string;
  onPlaceClip: (trackId: string, barIndex: number) => void;
}>(({ trackId, totalBars, barWidth, brushName, onPlaceClip }) => (
  <>
    {Array.from({ length: totalBars }, (_, bar) => (
      <button
        key={bar}
        onClick={() => onPlaceClip(trackId, bar)}
        style={{ width: barWidth }}
        className="h-full shrink-0 border-r border-[#171D29] hover:bg-white/[0.03] transition-colors text-left"
        title={`Place ${brushName} at Bar ${bar + 1}`}
      />
    ))}
  </>
));

export const PlaylistView: React.FC<PlaylistViewProps> = ({
  project,
  settings,
  transport,
  onUpdateProject,
  onTogglePlaySong,
  onStopPlayback,
}) => {
  const [barWidth, setBarWidth] = useState(88);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [copiedClip, setCopiedClip] = useState<PlaylistClip | null>(null);
  const [brushSource, setBrushSource] = useState<{
    kind: ClipKind;
    sourceId: string;
    name: string;
    color: string;
    lengthBars: number;
  }>({
    kind: 'drum',
    sourceId: project.activeDrumPatternId,
    name:
      project.drumPatterns.find((p) => p.id === project.activeDrumPatternId)?.name ||
      'Beat A',
    color: '#EF4444',
    lengthBars: 1,
  });

  // Audio Recorder State
  const [isRecorderOpen, setIsRecorderOpen] = useState(false);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [recorderVoiceFx, setRecorderVoiceFx] = useState<VoiceFxConfig>(
    () => ({ ...VOICE_FX_PRESETS[0].config })
  );
  const [recordWithBeat, setRecordWithBeat] = useState(false);
  const [monitorVoiceFx, setMonitorVoiceFx] = useState(false);
  const [recordedTakeClipId, setRecordedTakeClipId] = useState<string | null>(null);
  const [isPreviewingTake, setIsPreviewingTake] = useState(false);

  // Audio Clip Trimmer & Voice FX State
  const [editingClipId, setEditingClipId] = useState<string | null>(null);
  const [isPreviewingFx, setIsPreviewingFx] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const trackHeadersScrollRef = useRef<HTMLDivElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micBarRef = useRef<HTMLDivElement>(null);
  const micRafRef = useRef<number>(0);
  const recTimerRef = useRef<number>(0);
  const audioCountRef = useRef<number>(project.audioAssets.length);
  audioCountRef.current = project.audioAssets.length;
  const recorderVoiceFxRef = useRef<VoiceFxConfig>(recorderVoiceFx);
  recorderVoiceFxRef.current = recorderVoiceFx;
  const monitorVoiceFxRef = useRef<boolean>(monitorVoiceFx);
  monitorVoiceFxRef.current = monitorVoiceFx;
  const recordWithBeatRef = useRef<boolean>(recordWithBeat);
  recordWithBeatRef.current = recordWithBeat;
  const isPlayingRef = useRef<boolean>(transport.isPlaying);
  isPlayingRef.current = transport.isPlaying;

  useEffect(() => {
    return () => {
      stopMicResources();
    };
  }, []);

  const stopMicResources = () => {
    soundEngine.stopMicMonitor();
    if (micRafRef.current) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = 0;
    }
    if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
      recTimerRef.current = 0;
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceRef.current = null;
    }
    if (micAnalyserRef.current) {
      try {
        micAnalyserRef.current.disconnect();
      } catch {
        // ignore
      }
      micAnalyserRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micBarRef.current) {
      micBarRef.current.style.width = '0%';
    }
  };

  const startMicRecording = async () => {
    setMicError(null);
    setRecordedTakeClipId(null);
    soundEngine.stopPreviewAudioClip();
    setIsPreviewingTake(false);
    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };
      if (settings.selectedInputDeviceId && settings.selectedInputDeviceId !== 'default') {
        audioConstraints.deviceId = { exact: settings.selectedInputDeviceId };
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      micStreamRef.current = stream;

      const ctx = soundEngine.ensureContext(settings.audioLatencyMode);
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      micSourceRef.current = source;
      micAnalyserRef.current = analyser;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      if (monitorVoiceFxRef.current) {
        soundEngine.startMicMonitorWithFx(stream, recorderVoiceFxRef.current);
      }

      if (recordWithBeatRef.current && !(transport.isPlaying && project.playbackMode === 'song')) {
        onTogglePlaySong();
      }

      let lastMeterTs = 0;
      const updateMeter = (ts: number) => {
        if (ts - lastMeterTs >= 40) {
          lastMeterTs = ts;
          analyser.getByteTimeDomainData(dataArray);
          let peak = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const val = Math.abs((dataArray[i] - 128) / 128);
            if (val > peak) peak = val;
          }
          const level = Math.min(1, peak * 2.2);
          if (micBarRef.current) {
            micBarRef.current.style.width = `${Math.round(level * 100)}%`;
            micBarRef.current.style.backgroundColor =
              level > 0.85 ? '#EF4444' : '#10B981';
          }
        }
        micRafRef.current = requestAnimationFrame(updateMeter);
      };
      micRafRef.current = requestAnimationFrame(updateMeter);

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, { audioBitsPerSecond: 128000 });
      } catch {
        recorder = new MediaRecorder(stream);
      }
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        recordedChunksRef.current = [];
        stopMicResources();
        setIsRecordingMic(false);
        setRecordingSeconds(0);
        if (recordWithBeatRef.current && isPlayingRef.current) {
          onStopPlayback();
        }
        if (blob.size > 0) {
          const takeNum = audioCountRef.current + 1;
          const created = await ingestAudioBlob(blob, `Voice Take ${takeNum}`, recorderVoiceFxRef.current);
          if (created) {
            setRecordedTakeClipId(created.id);
            setIsPreviewingTake(true);
            soundEngine.previewAudioClipWithVoiceFx(
              created.sourceId,
              created.voiceFx,
              created.trimStartSec || 0,
              created.trimEndSec,
              created.gain ?? 1.0,
              () => setIsPreviewingTake(false)
            );
          }
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingMic(true);
      setRecordingSeconds(0);
      recTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setMicError(
        err instanceof Error
          ? err.message
          : 'Microphone access denied or unavailable in this browser.'
      );
      stopMicResources();
    }
  };

  const stopMicRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const ingestAudioBlob = async (
    blob: Blob,
    name: string,
    initialFx?: VoiceFxConfig
  ): Promise<PlaylistClip | null> => {
    try {
      const ctx = soundEngine.ensureContext(settings.audioLatencyMode);
      const { asset, buffer, wavBlob } = await decodeBlobToAudioAsset(blob, name, ctx);
      await saveAudioBlob(asset.id, wavBlob);
      soundEngine.setAudioBuffer(asset.id, buffer);

      const secPerBar = (60 / project.bpm) * project.timeSignatureNumerator;
      const lengthBars = Math.max(0.5, Number((asset.durationSec / secPerBar).toFixed(2)));
      const audioTrack =
        project.tracks.find((t) => t.mixerChannelId === 'ch_audio') ||
        project.tracks[project.tracks.length - 1];

      const newClip: PlaylistClip = {
        id: `clip_${Date.now()}`,
        trackId: audioTrack.id,
        kind: 'audio',
        sourceId: asset.id,
        name: asset.name,
        color: '#EC4899',
        startBar: 0,
        lengthBars,
        trimStartSec: 0,
        trimEndSec: asset.durationSec,
        gain: 1.0,
        fadeInSec: 0.012,
        fadeOutSec: 0.025,
        voiceFx: { ...(initialFx || recorderVoiceFxRef.current) },
      };

      onUpdateProject((prev) => ({
        ...prev,
        audioAssets: [...prev.audioAssets, asset],
        clips: [...prev.clips, newClip],
        totalBars: Math.max(prev.totalBars, Math.ceil(lengthBars) + 4),
      }));
      setSelectedClipId(newClip.id);
      return newClip;
    } catch {
      setMicError('Could not decode audio file format.');
      return null;
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await ingestAudioBlob(file, file.name.replace(/\.[^.]+$/, ''));
    e.target.value = '';
  };

  const handleAddTrack = () => {
    const idx = project.tracks.length + 1;
    const colors = ['#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#8B5CF6'];
    const color = colors[(idx - 1) % colors.length];
    const newTrack: PlaylistTrack = {
      id: `trk_${Date.now()}`,
      name: `Track ${idx}`,
      color,
      mixerChannelId: 'ch_keys',
      muted: false,
      solo: false,
    };
    onUpdateProject((prev) => ({ ...prev, tracks: [...prev.tracks, newTrack] }));
  };

  const brushSourceRef = useRef(brushSource);
  brushSourceRef.current = brushSource;
  const audioAssetsRef = useRef(project.audioAssets);
  audioAssetsRef.current = project.audioAssets;

  const handlePlaceClip = useCallback(
    (trackId: string, barIndex: number) => {
      const brush = brushSourceRef.current;
      const newClip: PlaylistClip = {
        id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        trackId,
        kind: brush.kind,
        sourceId: brush.sourceId,
        name: brush.name,
        color: brush.color,
        startBar: barIndex,
        lengthBars: brush.lengthBars,
        trimStartSec: 0,
        gain: 1.0,
      };
      if (brush.kind === 'audio') {
        const asset = audioAssetsRef.current.find((a) => a.id === brush.sourceId);
        if (asset) newClip.trimEndSec = asset.durationSec;
      }
      onUpdateProject((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
      setSelectedClipId(newClip.id);
    },
    [onUpdateProject]
  );

  const handleClipPointerDown = (
    e: React.PointerEvent,
    clip: PlaylistClip,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    setSelectedClipId(clip.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origBar = clip.startBar;
    const origLen = clip.lengthBars;
    const origTrackIdx = project.tracks.findIndex((t) => t.id === clip.trackId);

    const onMove = (ev: PointerEvent) => {
      const isRotated = document.documentElement.dataset.landscapeRotated === 'true';
      const rawDx = ev.clientX - startX;
      const rawDy = ev.clientY - startY;
      const dx = isRotated ? rawDy : rawDx;
      const dy = isRotated ? -rawDx : rawDy;
      const dBars = Math.round((dx / barWidth) * 4) / 4; // snap to quarter-bar (1 beat)

      onUpdateProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id !== clip.id) return c;
          if (mode === 'resize') {
            return {
              ...c,
              lengthBars: Math.max(0.25, Number((origLen + dBars).toFixed(2))),
            };
          }
          const dTrack = Math.round(dy / 64);
          const nextTrackIdx = Math.max(
            0,
            Math.min(prev.tracks.length - 1, origTrackIdx + dTrack)
          );
          return {
            ...c,
            startBar: Math.max(0, Number((origBar + dBars).toFixed(2))),
            trackId: prev.tracks[nextTrackIdx].id,
          };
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

  const selectedClip = project.clips.find((c) => c.id === selectedClipId) || null;
  const editingClip = project.clips.find((c) => c.id === editingClipId) || null;
  const editingAsset = editingClip
    ? project.audioAssets.find((a) => a.id === editingClip.sourceId) || null
    : null;

  const totalTimelineWidth = project.totalBars * barWidth;
  const isSongPlaying = transport.isPlaying && project.playbackMode === 'song';
  const playheadBar = transport.currentBeat / (project.timeSignatureNumerator || 4);

  return (
    <div className="flex flex-col h-full bg-[#0B0D11] overflow-hidden">
      {/* Playlist Top Toolbar */}
      <div className="shrink-0 px-3 sm:px-4 py-2.5 bg-[#11151E] border-b border-[#222A39] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="font-display text-base font-bold text-white mr-1">Playlist</h1>

          <button
            onClick={onTogglePlaySong}
            className={`h-9 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              isSongPlaying
                ? 'bg-[var(--studio-accent)] text-[#0B0D11] border-[var(--studio-accent)]'
                : 'bg-[#181E2B] text-white border-[#2A3346] hover:bg-[#222B3C]'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isSongPlaying ? 'Playing Song' : 'Play Song'}</span>
          </button>

          <button
            onClick={onStopPlayback}
            className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] hover:text-white flex items-center justify-center shrink-0"
            title="Stop Song"
            aria-label="Stop Song"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>

          <button
            onClick={() => {
              setRecordedTakeClipId(null);
              setIsPreviewingTake(false);
              setMicError(null);
              setIsRecorderOpen(true);
            }}
            className="h-9 px-3 rounded-md bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Record Voice</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Audio</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={handleFileImport}
            className="hidden"
          />

          <button
            onClick={handleAddTrack}
            className="h-9 px-2.5 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Track</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Loop Bars Control */}
          <div className="flex items-center gap-1.5 px-2.5 h-9 rounded-md bg-[#151A24] border border-[#222A39] text-xs">
            <span className="text-[#8492AA]">Loop Bars</span>
            <input
              type="number"
              min={1}
              max={project.loopEndBar}
              value={project.loopStartBar + 1}
              onChange={(e) => {
                const start = Math.max(0, parseInt(e.target.value || '1', 10) - 1);
                onUpdateProject((prev) => ({
                  ...prev,
                  loopStartBar: Math.min(start, prev.loopEndBar - 1),
                }));
              }}
              className="w-10 bg-[#0B0D11] border border-[#252D3D] rounded px-1 py-0.5 text-center font-mono-tabular text-white"
            />
            <span className="text-[#6B778D]">–</span>
            <input
              type="number"
              min={project.loopStartBar + 2}
              max={project.totalBars}
              value={project.loopEndBar}
              onChange={(e) => {
                const end = Math.max(
                  project.loopStartBar + 1,
                  Math.min(project.totalBars, parseInt(e.target.value || '4', 10))
                );
                onUpdateProject((prev) => ({ ...prev, loopEndBar: end }));
              }}
              className="w-10 bg-[#0B0D11] border border-[#252D3D] rounded px-1 py-0.5 text-center font-mono-tabular text-white"
            />
          </div>

          {selectedClip && (
            <>
              {selectedClip.kind === 'audio' && (
                <>
                  <select
                    value={selectedClip.voiceFx?.presetId || 'clean'}
                    onChange={(e) => {
                      const preset = VOICE_FX_PRESETS.find((p) => p.id === e.target.value);
                      if (!preset) return;
                      onUpdateProject((prev) => ({
                        ...prev,
                        clips: prev.clips.map((c) =>
                          c.id === selectedClip.id
                            ? { ...c, voiceFx: { ...preset.config } }
                            : c
                        ),
                      }));
                    }}
                    className="h-9 px-2.5 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs font-medium text-[var(--studio-accent-text)]"
                    title="Voice Effect Preset for Selected Clip"
                  >
                    {VOICE_FX_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        FX: {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => setEditingClipId(selectedClip.id)}
                    className="h-9 px-2.5 rounded-md bg-[var(--studio-accent-soft)] border border-[var(--studio-accent)] text-[var(--studio-accent-text)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                    title="Trim Audio & Fine-Tune Voice Effects"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Voice FX & Trim</span>
                  </button>
                </>
              )}
              <button
                onClick={() => setCopiedClip({ ...selectedClip })}
                className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
                title="Copy Selected Clip"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  onUpdateProject((prev) => ({
                    ...prev,
                    clips: prev.clips.filter((c) => c.id !== selectedClip.id),
                  }));
                  setSelectedClipId(null);
                }}
                className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-red-950/50 border border-[#2A3346] text-red-300 flex items-center justify-center"
                title="Delete Selected Clip"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {copiedClip && (
            <button
              onClick={() => {
                const pasted: PlaylistClip = {
                  ...copiedClip,
                  id: `clip_${Date.now()}`,
                  startBar: copiedClip.startBar + copiedClip.lengthBars,
                };
                onUpdateProject((prev) => ({ ...prev, clips: [...prev.clips, pasted] }));
                setSelectedClipId(pasted.id);
              }}
              className="h-9 px-2.5 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] text-xs flex items-center gap-1"
              title="Paste Clip"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Paste</span>
            </button>
          )}

          <button
            onClick={() => setBarWidth((w) => Math.max(48, w - 16))}
            className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setBarWidth((w) => Math.min(160, w + 16))}
            className="h-9 w-9 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-[#CBD5E1] flex items-center justify-center"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Pattern & Audio Clip Brush Strip */}
      <div className="shrink-0 px-3 sm:px-4 py-2 bg-[#0E121A] border-b border-[#222A39] flex items-center gap-2 overflow-x-auto">
        <span className="text-[11px] font-medium text-[#7D89A0] whitespace-nowrap mr-1">
          Tap slot to place:
        </span>

        {project.drumPatterns.map((dp) => {
          const active = brushSource.kind === 'drum' && brushSource.sourceId === dp.id;
          return (
            <button
              key={dp.id}
              onClick={() =>
                setBrushSource({
                  kind: 'drum',
                  sourceId: dp.id,
                  name: dp.name,
                  color: '#EF4444',
                  lengthBars: 1,
                })
              }
              className={`h-7 px-2.5 rounded text-xs font-medium border whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#EF4444]/20 border-[#EF4444] text-white'
                  : 'bg-[#151A24] border-[#252D3D] text-[#9AA6BD] hover:text-white'
              }`}
            >
              {dp.name}
            </button>
          );
        })}

        {project.midiPatterns.map((mp) => {
          const inst = project.instruments.find((i) => i.id === mp.instrumentId);
          const color = inst?.color || '#3B82F6';
          const active = brushSource.kind === 'midi' && brushSource.sourceId === mp.id;
          return (
            <button
              key={mp.id}
              onClick={() =>
                setBrushSource({
                  kind: 'midi',
                  sourceId: mp.id,
                  name: mp.name,
                  color,
                  lengthBars: Math.max(1, mp.lengthBeats / 4),
                })
              }
              className={`h-7 px-2.5 rounded text-xs font-medium border whitespace-nowrap transition-colors ${
                active
                  ? 'text-white'
                  : 'bg-[#151A24] border-[#252D3D] text-[#9AA6BD] hover:text-white'
              }`}
              style={active ? { backgroundColor: `${color}28`, borderColor: color } : undefined}
            >
              {mp.name}
            </button>
          );
        })}

        {project.audioAssets.map((aud) => {
          const active = brushSource.kind === 'audio' && brushSource.sourceId === aud.id;
          const secPerBar = (60 / project.bpm) * project.timeSignatureNumerator;
          return (
            <button
              key={aud.id}
              onClick={() =>
                setBrushSource({
                  kind: 'audio',
                  sourceId: aud.id,
                  name: aud.name,
                  color: '#EC4899',
                  lengthBars: Math.max(0.5, Number((aud.durationSec / secPerBar).toFixed(2))),
                })
              }
              className={`h-7 px-2.5 rounded text-xs font-medium border whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#EC4899]/20 border-[#EC4899] text-white'
                  : 'bg-[#151A24] border-[#252D3D] text-[#9AA6BD] hover:text-white'
              }`}
            >
              {aud.name} ({aud.durationSec.toFixed(1)}s)
            </button>
          );
        })}
      </div>

      {/* Multitrack Timeline */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Track Headers */}
        <div className="w-36 sm:w-48 shrink-0 bg-[#0F131B] border-r border-[#222A39] flex flex-col">
          <div className="h-8 shrink-0 border-b border-[#222A39] px-3 flex items-center text-[11px] font-medium text-[#7D89A0]">
            Tracks
          </div>
          <div ref={trackHeadersScrollRef} className="flex-1 overflow-y-hidden">
            {project.tracks.map((track) => (
              <div
                key={track.id}
                className="h-16 border-b border-[#1E2534] px-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-8 rounded-sm shrink-0"
                    style={{ backgroundColor: track.color }}
                  />
                  <span className="text-xs font-semibold text-white truncate">
                    {track.name}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        tracks: prev.tracks.map((t) =>
                          t.id === track.id ? { ...t, muted: !t.muted } : t
                        ),
                      }))
                    }
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded text-[10px] font-bold border ${
                      track.muted
                        ? 'bg-red-500/20 border-red-500/50 text-red-300'
                        : 'bg-[#171C27] border-[#252D3D] text-[#8492AA]'
                    }`}
                  >
                    M
                  </button>
                  <button
                    onClick={() =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        tracks: prev.tracks.map((t) =>
                          t.id === track.id ? { ...t, solo: !t.solo } : t
                        ),
                      }))
                    }
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded text-[10px] font-bold border ${
                      track.solo
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                        : 'bg-[#171C27] border-[#252D3D] text-[#8492AA]'
                    }`}
                  >
                    S
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Timeline Grid */}
        <div
          ref={timelineScrollRef}
          onScroll={() => {
            if (trackHeadersScrollRef.current && timelineScrollRef.current) {
              trackHeadersScrollRef.current.scrollTop = timelineScrollRef.current.scrollTop;
            }
          }}
          className="flex-1 overflow-auto relative bg-[#0B0D11]"
        >
          {/* Bar Ruler */}
          <div
            className="sticky top-0 z-20 h-8 bg-[#11151E] border-b border-[#222A39] flex relative"
            style={{ width: totalTimelineWidth }}
          >
            {project.loopEnabled && (
              <div
                className="absolute top-0 bottom-0 bg-[var(--studio-accent-soft)] border-x border-[var(--studio-accent)] pointer-events-none"
                style={{
                  left: project.loopStartBar * barWidth,
                  width: (project.loopEndBar - project.loopStartBar) * barWidth,
                }}
              />
            )}
            {Array.from({ length: project.totalBars }, (_, bar) => (
              <div
                key={bar}
                style={{ width: barWidth }}
                className="shrink-0 border-r border-[#263044] px-2 flex items-center font-mono-tabular text-[11px] font-semibold text-[#9AA6BD]"
              >
                {bar + 1}
              </div>
            ))}
          </div>

          {/* Track Lanes & Clips */}
          <div className="relative" style={{ width: totalTimelineWidth }}>
            {project.tracks.map((track) => {
              const trackClips = project.clips.filter((c) => c.trackId === track.id);
              return (
                <div
                  key={track.id}
                  className="h-16 border-b border-[#1B2230] relative flex"
                >
                  {/* Empty Bar Slots */}
                  <PlaylistTrackSlots
                    trackId={track.id}
                    totalBars={project.totalBars}
                    barWidth={barWidth}
                    brushName={brushSource.name}
                    onPlaceClip={handlePlaceClip}
                  />

                  {/* Placed Clips */}
                  {trackClips.map((clip) => {
                    const isSelected = clip.id === selectedClipId;
                    const asset =
                      clip.kind === 'audio'
                        ? project.audioAssets.find((a) => a.id === clip.sourceId)
                        : null;
                    return (
                      <div
                        key={clip.id}
                        onPointerDown={(e) => handleClipPointerDown(e, clip, 'move')}
                        onDoubleClick={() => {
                          if (clip.kind === 'audio') setEditingClipId(clip.id);
                        }}
                        style={{
                          left: clip.startBar * barWidth + 1,
                          width: Math.max(20, clip.lengthBars * barWidth - 2),
                          backgroundColor: `${clip.color}28`,
                          borderColor: isSelected ? '#FFFFFF' : clip.color,
                        }}
                        className={`absolute top-1.5 bottom-1.5 rounded-md border flex flex-col justify-between overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none ${
                          isSelected ? 'ring-1 ring-white z-10' : ''
                        }`}
                      >
                        <div
                          className="px-2 py-0.5 text-[10px] font-semibold text-white truncate flex items-center justify-between gap-1"
                          style={{ backgroundColor: `${clip.color}55` }}
                        >
                          <span className="truncate">{clip.name}</span>
                          {clip.kind === 'audio' &&
                            clip.voiceFx &&
                            clip.voiceFx.presetId !== 'clean' && (
                              <span className="text-[9px] font-normal opacity-90 shrink-0">
                                {VOICE_FX_PRESETS.find((p) => p.id === clip.voiceFx?.presetId)
                                  ?.name || 'FX'}
                              </span>
                            )}
                        </div>

                        {/* Waveform or Pattern visual inside clip */}
                        <div className="flex-1 px-1.5 flex items-center gap-[1px] opacity-70 pointer-events-none">
                          {asset ? (
                            asset.peaks.slice(0, 48).map((pk, idx) => (
                              <div
                                key={idx}
                                className="flex-1 rounded-full"
                                style={{
                                  height: `${Math.max(12, Math.round(pk * 100))}%`,
                                  backgroundColor: clip.color,
                                }}
                              />
                            ))
                          ) : (
                            <div className="w-full h-1.5 rounded-full opacity-40" style={{ backgroundColor: clip.color }} />
                          )}
                        </div>

                        {/* Right Resize Handle */}
                        <div
                          onPointerDown={(e) => handleClipPointerDown(e, clip, 'resize')}
                          className="absolute right-0 top-0 bottom-0 w-5 cursor-ew-resize bg-white/5 hover:bg-white/25 touch-none"
                          title="Drag to trim/loop clip length"
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Live Song Playhead */}
            {transport.isPlaying && project.playbackMode === 'song' && (
              <div
                className="absolute top-0 bottom-0 left-0 w-0.5 bg-white pointer-events-none z-20 will-change-transform"
                style={{ transform: `translateX(${playheadBar * barWidth}px)` }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Microphone Recording & Voice FX Preset Modal */}
      {isRecorderOpen && (() => {
        const recordedTakeClip = recordedTakeClipId
          ? project.clips.find((c) => c.id === recordedTakeClipId) || null
          : null;
        const activePreset =
          VOICE_FX_PRESETS.find((p) => p.id === recorderVoiceFx.presetId) ||
          VOICE_FX_PRESETS[0];

        const applyRecorderPreset = (config: VoiceFxConfig) => {
          setRecorderVoiceFx({ ...config });
          if (isRecordingMic && monitorVoiceFx && micStreamRef.current) {
            soundEngine.startMicMonitorWithFx(micStreamRef.current, config);
          }
          if (recordedTakeClip) {
            const nextFx = { ...config };
            onUpdateProject((prev) => ({
              ...prev,
              clips: prev.clips.map((c) =>
                c.id === recordedTakeClip.id ? { ...c, voiceFx: nextFx } : c
              ),
            }));
            setIsPreviewingTake(true);
            soundEngine.previewAudioClipWithVoiceFx(
              recordedTakeClip.sourceId,
              nextFx,
              recordedTakeClip.trimStartSec || 0,
              recordedTakeClip.trimEndSec,
              recordedTakeClip.gain ?? 1.0,
              () => setIsPreviewingTake(false)
            );
          }
        };

        return (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
            <div className="w-full max-w-lg max-h-[92%] overflow-y-auto bg-[#12161F] border border-[#283247] rounded-xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    {recordedTakeClip ? 'Voice Take Saved — Audition Preset' : 'Voice Recorder & FX Studio'}
                  </h2>
                  <p className="text-[11px] text-[#8C98B0]">
                    {recordedTakeClip
                      ? `${recordedTakeClip.name} · Switch Voice FX presets to preview instantly`
                      : 'Select a Voice FX preset and record clean vocals'}
                  </p>
                </div>
                <button
                  onClick={() => {
                    if (isRecordingMic) stopMicRecording();
                    soundEngine.stopPreviewAudioClip();
                    setIsPreviewingTake(false);
                    stopMicResources();
                    setIsRecorderOpen(false);
                  }}
                  className="w-8 h-8 rounded-md bg-[#1B2230] text-[#9AA6BD] hover:text-white flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {micError && (
                <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-xs text-red-200">
                  {micError}
                </div>
              )}

              <div className="p-3.5 rounded-lg bg-[#0B0D11] border border-[#222A39] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8C98B0]">
                    {recordedTakeClip ? 'Recorded Take Ready' : 'Microphone Level'}
                  </span>
                  <span className="font-mono-tabular font-semibold text-white">
                    {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                    {String(recordingSeconds % 60).padStart(2, '0')}
                  </span>
                </div>
                <div className="h-3 w-full rounded bg-[#161C28] overflow-hidden">
                  <div
                    ref={micBarRef}
                    className="h-full"
                    style={{
                      width: '0%',
                      backgroundColor: '#10B981',
                    }}
                  />
                </div>

                {/* Recording Options */}
                {!recordedTakeClip && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isRecordingMic}
                      onClick={() => setRecordWithBeat((v) => !v)}
                      className={`h-8 px-2.5 rounded border text-[11px] font-medium transition-colors disabled:opacity-50 ${
                        recordWithBeat
                          ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
                          : 'bg-[#141923] border-[#252D3D] text-[#9AA6BD] hover:text-white'
                      }`}
                    >
                      {recordWithBeat ? 'Beat Sync: ON' : 'Beat Sync: OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !monitorVoiceFx;
                        setMonitorVoiceFx(next);
                        if (isRecordingMic && micStreamRef.current) {
                          if (next) {
                            soundEngine.startMicMonitorWithFx(micStreamRef.current, recorderVoiceFx);
                          } else {
                            soundEngine.stopMicMonitor();
                          }
                        }
                      }}
                      className={`h-8 px-2.5 rounded border text-[11px] font-medium transition-colors ${
                        monitorVoiceFx
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                          : 'bg-[#141923] border-[#252D3D] text-[#9AA6BD] hover:text-white'
                      }`}
                      title="Hear Voice FX live in headphones while recording"
                    >
                      {monitorVoiceFx ? 'FX Monitor: ON' : 'FX Monitor (Headphones)'}
                    </button>
                  </div>
                )}

                {/* Voice Effect Presets */}
                <div className="pt-2 border-t border-[#1D2432] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">Voice Effect Preset</span>
                    <span className="text-[10px] text-[#7D89A0] truncate">
                      {activePreset.description}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {VOICE_FX_PRESETS.map((preset) => {
                      const active = recorderVoiceFx.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyRecorderPreset(preset.config)}
                          className={`px-2.5 py-2 rounded text-left text-[11px] font-medium border transition-colors truncate ${
                            active
                              ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
                              : 'bg-[#141923] border-[#252D3D] text-[#9AA6BD] hover:text-white'
                          }`}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {recordedTakeClip ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isPreviewingTake) {
                        soundEngine.stopPreviewAudioClip();
                        setIsPreviewingTake(false);
                      } else {
                        setIsPreviewingTake(true);
                        soundEngine.previewAudioClipWithVoiceFx(
                          recordedTakeClip.sourceId,
                          recordedTakeClip.voiceFx || recorderVoiceFx,
                          recordedTakeClip.trimStartSec || 0,
                          recordedTakeClip.trimEndSec,
                          recordedTakeClip.gain ?? 1.0,
                          () => setIsPreviewingTake(false)
                        );
                      }
                    }}
                    className="h-10 rounded-lg bg-[#1B2230] hover:bg-[#252E42] border border-[#2E3950] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isPreviewingTake ? 'Stop Preview' : 'Play Take'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.stopPreviewAudioClip();
                      setIsPreviewingTake(false);
                      setRecordedTakeClipId(null);
                    }}
                    className="h-10 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>New Take</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.stopPreviewAudioClip();
                      setIsPreviewingTake(false);
                      setIsRecorderOpen(false);
                      setEditingClipId(recordedTakeClip.id);
                    }}
                    className="col-span-2 sm:col-span-1 h-10 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Fine-Tune FX</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-end gap-2">
                  {!isRecordingMic ? (
                    <button
                      onClick={startMicRecording}
                      className="w-full h-11 rounded-lg bg-red-500 hover:bg-red-600 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Mic className="w-4 h-4" />
                      <span>Start Recording Voice</span>
                    </button>
                  ) : (
                    <button
                      onClick={stopMicRecording}
                      className="w-full h-11 rounded-lg bg-white text-[#0B0D11] hover:bg-slate-200 text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Stop & Preview With Preset</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Audio Clip Trimmer & Voice FX Studio Modal */}
      {editingClip && editingAsset && (() => {
        const fx: VoiceFxConfig = editingClip.voiceFx || VOICE_FX_PRESETS[0].config;
        const updateEditingFx = (patch: Partial<VoiceFxConfig>) => {
          onUpdateProject((prev) => ({
            ...prev,
            clips: prev.clips.map((c) =>
              c.id === editingClip.id
                ? { ...c, voiceFx: { ...fx, ...patch } }
                : c
            ),
          }));
        };
        const previewWithFx = (overrideFx?: VoiceFxConfig) => {
          setIsPreviewingFx(true);
          soundEngine.previewAudioClipWithVoiceFx(
            editingClip.sourceId,
            overrideFx || fx,
            editingClip.trimStartSec || 0,
            editingClip.trimEndSec || editingAsset.durationSec,
            editingClip.gain ?? 1.0,
            () => setIsPreviewingFx(false)
          );
        };

        return (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
            <div className="w-full max-w-2xl max-h-[90%] overflow-y-auto bg-[#12161F] border border-[#283247] rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Scissors className="w-4 h-4 text-[var(--studio-accent-text)]" />
                  <div>
                    <h2 className="font-display text-base font-bold text-white">
                      Voice Effects & Clip Editor
                    </h2>
                    <p className="text-xs text-[#8C98B0]">
                      {editingClip.name} · {editingAsset.durationSec.toFixed(2)}s
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (isPreviewingFx) {
                        soundEngine.stopPreviewAudioClip();
                        setIsPreviewingFx(false);
                      } else {
                        previewWithFx();
                      }
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--studio-accent)] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isPreviewingFx ? 'Stop' : 'Preview Voice FX'}</span>
                  </button>
                  <button
                    onClick={() => {
                      soundEngine.stopPreviewAudioClip();
                      setIsPreviewingFx(false);
                      setEditingClipId(null);
                    }}
                    className="w-8 h-8 rounded-md bg-[#1B2230] text-[#9AA6BD] hover:text-white flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Waveform Display */}
              <div className="h-16 rounded-lg bg-[#0B0D11] border border-[#222A39] p-2.5 flex items-center gap-0.5 relative overflow-hidden">
                {editingAsset.peaks.map((pk, idx) => {
                  const posSec = (idx / editingAsset.peaks.length) * editingAsset.durationSec;
                  const inRange =
                    posSec >= (editingClip.trimStartSec || 0) &&
                    posSec <= (editingClip.trimEndSec || editingAsset.durationSec);
                  return (
                    <div
                      key={idx}
                      className="flex-1 rounded-full transition-opacity"
                      style={{
                        height: `${Math.max(8, Math.round(pk * 100))}%`,
                        backgroundColor: inRange ? '#EC4899' : '#33405A',
                      }}
                    />
                  );
                })}
              </div>

              {/* Voice Effects Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Voice FX Presets</span>
                  <span className="text-[11px] text-[#7D89A0]">Click preset to apply & preview</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {VOICE_FX_PRESETS.map((preset) => {
                    const active = fx.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        onClick={() => {
                          const next = { ...preset.config };
                          updateEditingFx(next);
                          previewWithFx(next);
                        }}
                        className={`p-2 rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-white'
                            : 'bg-[#0E121A] border-[#222A39] text-[#9AA6BD] hover:text-white'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{preset.name}</div>
                        <div className="text-[10px] opacity-75 truncate mt-0.5">
                          {preset.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Voice FX Fine Controls + Trim */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 pt-2 border-t border-[#202736]">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Voice Pitch</span>
                    <span className="font-mono-tabular text-white">
                      {fx.pitchSemitones > 0 ? `+${fx.pitchSemitones}` : fx.pitchSemitones} st
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={fx.pitchSemitones}
                    onChange={(e) =>
                      updateEditingFx({ pitchSemitones: parseInt(e.target.value, 10) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Vocal Tone Filter</span>
                    <span className="text-white capitalize">{fx.toneMode}</span>
                  </div>
                  <select
                    value={fx.toneMode}
                    onChange={(e) =>
                      updateEditingFx({ toneMode: e.target.value as VoiceToneMode })
                    }
                    className="w-full h-8 px-2.5 rounded bg-[#181E2B] border border-[#2A3346] text-xs text-white"
                  >
                    <option value="clean">Clean Studio</option>
                    <option value="warm">Warm Low-End</option>
                    <option value="bright">Bright Pop Air</option>
                    <option value="radio">Vintage Radio / Phone</option>
                    <option value="megaphone">Megaphone PA</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Robot Vocoder</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(fx.robotAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={fx.robotAmount}
                    onChange={(e) =>
                      updateEditingFx({ robotAmount: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Vocal Doubler / Chorus</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(fx.chorusAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={fx.chorusAmount}
                    onChange={(e) =>
                      updateEditingFx({ chorusAmount: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Drive / Grit</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(fx.driveAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={fx.driveAmount}
                    onChange={(e) =>
                      updateEditingFx({ driveAmount: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Echo / Slapback</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(fx.echoAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={fx.echoAmount}
                    onChange={(e) =>
                      updateEditingFx({ echoAmount: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Vocal Reverb</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(fx.reverbAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={fx.reverbAmount}
                    onChange={(e) =>
                      updateEditingFx({ reverbAmount: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Clip Gain</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round((editingClip.gain ?? 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.02}
                    value={editingClip.gain ?? 1.0}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onUpdateProject((prev) => ({
                        ...prev,
                        clips: prev.clips.map((c) =>
                          c.id === editingClip.id ? { ...c, gain: val } : c
                        ),
                      }));
                    }}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Trim Start</span>
                    <span className="font-mono-tabular text-white">
                      {(editingClip.trimStartSec || 0).toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, (editingClip.trimEndSec || editingAsset.durationSec) - 0.1)}
                    step={0.02}
                    value={editingClip.trimStartSec || 0}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onUpdateProject((prev) => ({
                        ...prev,
                        clips: prev.clips.map((c) =>
                          c.id === editingClip.id ? { ...c, trimStartSec: val } : c
                        ),
                      }));
                    }}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#9AA6BD]">Trim End</span>
                    <span className="font-mono-tabular text-white">
                      {(editingClip.trimEndSec || editingAsset.durationSec).toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={(editingClip.trimStartSec || 0) + 0.1}
                    max={editingAsset.durationSec}
                    step={0.02}
                    value={editingClip.trimEndSec || editingAsset.durationSec}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onUpdateProject((prev) => ({
                        ...prev,
                        clips: prev.clips.map((c) =>
                          c.id === editingClip.id ? { ...c, trimEndSec: val } : c
                        ),
                      }));
                    }}
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => {
                    soundEngine.stopPreviewAudioClip();
                    setIsPreviewingFx(false);
                    setEditingClipId(null);
                  }}
                  className="h-10 px-5 rounded-lg bg-[var(--studio-accent)] text-[#0B0D11] text-xs font-bold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
