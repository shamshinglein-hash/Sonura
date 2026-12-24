import React, { useEffect, useState } from 'react';
import { Download, Share2, X, FileAudio, FileJson, CheckCircle2 } from 'lucide-react';
import { StudioProject } from '../types/studio';
import { renderProjectToWav } from '../audio/OfflineRenderer';
import { soundEngine } from '../audio/SoundEngine';

interface ExportModalProps {
  project: StudioProject;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ project, onClose }) => {
  const [scope, setScope] = useState<'song' | 'pattern'>(project.playbackMode);
  const [isRendering, setIsRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [renderedWav, setRenderedWav] = useState<{
    blob: Blob;
    url: string;
    durationSec: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (renderedWav?.url) URL.revokeObjectURL(renderedWav.url);
    };
  }, [renderedWav]);

  const handleRender = async () => {
    setErrorMsg(null);
    setShareNote(null);
    setIsRendering(true);
    setProgress(0.05);

    try {
      soundEngine.unlockAudio();
      const result = await renderProjectToWav(
        project,
        scope,
        soundEngine.getAudioBuffersMap(),
        (p) => setProgress(p)
      );
      if (renderedWav?.url) URL.revokeObjectURL(renderedWav.url);
      const url = URL.createObjectURL(result.blob);
      setRenderedWav({
        blob: result.blob,
        url,
        durationSec: result.durationSec,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to render audio mixdown.'
      );
    } finally {
      setIsRendering(false);
    }
  };

  const baseName = project.name.replace(/[^a-z0-9_-]/gi, '_') || 'sonora_track';
  const safeFilename = `${baseName}_${scope}.wav`;
  const jsonFilename = `${baseName}.sonora.json`;

  const triggerDownload = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadWav = () => {
    if (!renderedWav) return;
    triggerDownload(renderedWav.url, safeFilename);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, jsonFilename);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setShareNote(`Saved project file: ${jsonFilename}`);
  };

  const handleShareFile = async () => {
    if (!renderedWav) return;
    const file = new File([renderedWav.blob], safeFilename, { type: 'audio/wav' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: project.name,
          text: `Exported from Sonora Studio (${project.bpm} BPM)`,
          files: [file],
        });
      } catch {
        // user cancelled share
      }
    } else {
      handleDownloadWav();
      setShareNote('Direct share is not supported in this browser; downloaded WAV instead.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#12161F] border border-[#283247] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileAudio className="w-5 h-5 text-[var(--studio-accent-text)]" />
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Export Audio Mixdown
              </h2>
              <p className="text-xs text-[#8C98B0]">
                {project.name} · 44.1 kHz 16-Bit Stereo PCM WAV
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-md bg-[#1B2230] text-[#9AA6BD] hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Render Scope */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-[#9AA6BD]">Export Scope</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                setScope('song');
                setRenderedWav(null);
              }}
              className={`p-3 rounded-lg border text-left transition-colors ${
                scope === 'song'
                  ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-white'
                  : 'bg-[#0E121A] border-[#222A39] text-[#9AA6BD] hover:text-white'
              }`}
            >
              <div className="text-xs font-bold">Full Song (Playlist)</div>
              <div className="text-[11px] opacity-75 mt-0.5">
                All arranged tracks, clips & recordings
              </div>
            </button>
            <button
              onClick={() => {
                setScope('pattern');
                setRenderedWav(null);
              }}
              className={`p-3 rounded-lg border text-left transition-colors ${
                scope === 'pattern'
                  ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-white'
                  : 'bg-[#0E121A] border-[#222A39] text-[#9AA6BD] hover:text-white'
              }`}
            >
              <div className="text-xs font-bold">Active Pattern Loop</div>
              <div className="text-[11px] opacity-75 mt-0.5">
                Current Beat Maker & Piano Roll loop
              </div>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        {isRendering && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-[#CBD5E1]">
              <span>Rendering offline audio mixdown...</span>
              <span className="font-mono-tabular">{Math.round(progress * 100)}%</span>
            </div>
            <div className="h-2 rounded bg-[#0B0D11] overflow-hidden">
              <div
                className="h-full bg-[var(--studio-accent)] transition-[width] duration-150"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {renderedWav && (
          <div className="p-4 rounded-lg bg-[#0B0D11] border border-[#222A39] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Mixdown Ready</span>
              </span>
              <span className="font-mono-tabular text-[#9AA6BD]">
                {renderedWav.durationSec.toFixed(1)}s ·{' '}
                {(renderedWav.blob.size / (1024 * 1024)).toFixed(2)} MB
              </span>
            </div>
            <audio src={renderedWav.url} controls className="w-full h-9" />
            {shareNote && <p className="text-[11px] text-[#8C98B0]">{shareNote}</p>}
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          {!renderedWav ? (
            <button
              onClick={handleRender}
              disabled={isRendering}
              className="w-full h-11 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] disabled:opacity-50 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <FileAudio className="w-4 h-4" />
              <span>{isRendering ? 'Rendering WAV...' : 'Render Stereo WAV'}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                onClick={handleRender}
                className="h-10 px-4 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white"
              >
                Re-render
              </button>
              <button
                onClick={handleShareFile}
                className="h-10 px-4 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
              <button
                onClick={handleDownloadWav}
                className="h-10 px-5 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download WAV</span>
              </button>
            </div>
          )}

          <div className="pt-2.5 border-t border-[#222A39] flex items-center justify-between gap-3">
            <span className="text-[11px] text-[#8C98B0]">
              Save editable project backup to your phone
            </span>
            <button
              onClick={handleDownloadJson}
              className="h-9 px-3.5 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
            >
              <FileJson className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
              <span>Export JSON</span>
            </button>
          </div>
          {!renderedWav && shareNote && (
            <p className="text-[11px] text-emerald-400">{shareNote}</p>
          )}
        </div>
      </div>
    </div>
  );
};
