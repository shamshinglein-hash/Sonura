import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Upload,
  Download,
  Trash2,
  Check,
} from 'lucide-react';
import { AccentThemeId, StudioProject, StudioSettings } from '../types/studio';
import { ACCENT_THEMES } from '../data/presets';
import { soundEngine } from '../audio/SoundEngine';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  project: StudioProject;
  settings: StudioSettings;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onImportProjectJson: (proj: StudioProject) => void;
  onResetAllData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  project,
  settings,
  onUpdateSettings,
  onImportProjectJson,
  onResetAllData,
}) => {
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [micTestActive, setMicTestActive] = useState(false);
  const [micStatus, setMicStatus] = useState<string>('Not tested');
  const [confirmReset, setConfirmReset] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micTestBarRef = useRef<HTMLDivElement>(null);
  const micRafRef = useRef<number>(0);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      stopMicTest();
    };
  }, []);

  const stopMicTest = () => {
    if (micRafRef.current) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = 0;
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
    if (micTestBarRef.current) {
      micTestBarRef.current.style.width = '0%';
    }
    setMicTestActive(false);
  };

  const startMicTest = async () => {
    if (micTestActive) {
      stopMicTest();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioInputs(devices.filter((d) => d.kind === 'audioinput'));
      setMicStatus('Microphone permission granted');
      setMicTestActive(true);

      const ctx = soundEngine.ensureContext(settings.audioLatencyMode);
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      micSourceRef.current = src;
      micAnalyserRef.current = analyser;
      const data = new Uint8Array(analyser.frequencyBinCount);

      let lastTs = 0;
      const tick = (ts: number) => {
        if (ts - lastTs >= 40) {
          lastTs = ts;
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i++) {
            const val = Math.abs((data[i] - 128) / 128);
            if (val > peak) peak = val;
          }
          const level = Math.min(1, peak * 2.2);
          if (micTestBarRef.current) {
            micTestBarRef.current.style.width = `${Math.round(level * 100)}%`;
            micTestBarRef.current.style.backgroundColor =
              level > 0.85 ? '#EF4444' : '#10B981';
          }
        }
        micRafRef.current = requestAnimationFrame(tick);
      };
      micRafRef.current = requestAnimationFrame(tick);
    } catch {
      setMicStatus('Permission denied or microphone unavailable');
    }
  };

  const handleExportProjectJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^a-z0-9_-]/gi, '_')}.sonora.json`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setImportMsg('Project JSON downloaded.');
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as StudioProject;
      if (!parsed.id || !parsed.drumPatterns || !parsed.mixerChannels) {
        setImportMsg('Invalid Sonora project file.');
        return;
      }
      onImportProjectJson({
        ...parsed,
        id: `proj_${Date.now()}`,
        name: `${parsed.name} (Imported)`,
        updatedAt: Date.now(),
      });
      setImportMsg(`Imported "${parsed.name}" successfully.`);
    } catch {
      setImportMsg('Could not parse project JSON file.');
    }
    e.target.value = '';
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D11] p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Studio Settings</h1>
          <p className="text-sm text-[#8C98B0] mt-1">
            Customize studio colors, audio engine latency, microphone input, and local project backups.
          </p>
        </div>

        {/* Appearance & Accent Colors */}
        <section className="bg-[#12161F] border border-[#222A39] rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-bold text-white">
              Interface Accent Color
            </h2>
            <p className="text-xs text-[#7D89A0] mt-0.5">
              Customize active controls, playhead highlights, and studio faders
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(Object.keys(ACCENT_THEMES) as AccentThemeId[]).map((themeId) => {
              const t = ACCENT_THEMES[themeId];
              const active = settings.accentTheme === themeId;
              return (
                <button
                  key={themeId}
                  onClick={() => onUpdateSettings({ accentTheme: themeId })}
                  className={`p-3 rounded-lg border text-left transition-colors flex items-center gap-2.5 ${
                    active
                      ? 'bg-[#1A2130] border-white text-white'
                      : 'bg-[#0E121A] border-[#222A39] text-[#9AA6BD] hover:text-white'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-sm shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: t.accent }}
                  >
                    {active && <Check className="w-3 h-3 text-[#0B0D11]" />}
                  </span>
                  <span className="text-xs font-medium truncate">{t.label.split(' ')[1]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-[#1D2432]">
            <div>
              <div className="text-xs font-semibold text-white">Screen Orientation</div>
              <div className="text-xs text-[#7D89A0]">
                Landscape mode rotates portrait screens into widescreen studio view
              </div>
            </div>
            <div className="flex items-center bg-[#090B0F] border border-[#222A39] rounded-md p-0.5 shrink-0">
              <button
                onClick={() => onUpdateSettings({ orientationMode: 'landscape' })}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                  settings.orientationMode === 'landscape'
                    ? 'bg-[var(--studio-accent)] text-[#0B0D11]'
                    : 'text-[#8C98B0] hover:text-white'
                }`}
              >
                Landscape
              </button>
              <button
                onClick={() => onUpdateSettings({ orientationMode: 'auto' })}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                  settings.orientationMode === 'auto'
                    ? 'bg-[var(--studio-accent)] text-[#0B0D11]'
                    : 'text-[#8C98B0] hover:text-white'
                }`}
              >
                Auto
              </button>
            </div>
          </div>
        </section>

        {/* Audio Engine & Metronome */}
        <section className="bg-[#12161F] border border-[#222A39] rounded-xl p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-white">
            Audio Engine & Playback
          </h2>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-white">Latency Profile</div>
                <div className="text-xs text-[#7D89A0]">
                  Interactive favors low-latency live keyboard & pad response
                </div>
              </div>
              <select
                value={settings.audioLatencyMode}
                onChange={(e) =>
                  onUpdateSettings({
                    audioLatencyMode: e.target.value as StudioSettings['audioLatencyMode'],
                  })
                }
                className="h-9 px-3 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs text-white"
              >
                <option value="interactive">Low Latency (Interactive)</option>
                <option value="balanced">Balanced</option>
                <option value="playback">High Buffer (Playback)</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#1D2432]">
              <div>
                <div className="text-xs font-semibold text-white">Metronome Volume</div>
                <div className="text-xs text-[#7D89A0]">
                  Click loudness during pattern & song playback
                </div>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={settings.metronomeVolume}
                  onChange={(e) =>
                    onUpdateSettings({ metronomeVolume: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-28"
                />
                <span className="font-mono-tabular text-xs text-white w-9 text-right">
                  {Math.round(settings.metronomeVolume * 100)}%
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#1D2432]">
              <div>
                <div className="text-xs font-semibold text-white">Automatic Saving</div>
                <div className="text-xs text-[#7D89A0]">
                  Continuously persist edits locally to IndexedDB
                </div>
              </div>
              <button
                onClick={() =>
                  onUpdateSettings({ autoSaveEnabled: !settings.autoSaveEnabled })
                }
                className={`h-8 px-3 rounded-md text-xs font-semibold border transition-colors ${
                  settings.autoSaveEnabled
                    ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
                    : 'bg-[#181E2B] border-[#2A3346] text-[#8C98B0]'
                }`}
              >
                {settings.autoSaveEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>
        </section>

        {/* Microphone & Permissions */}
        <section className="bg-[#12161F] border border-[#222A39] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                Microphone & Audio Input
              </h2>
              <p className="text-xs text-[#7D89A0] mt-0.5">{micStatus}</p>
            </div>
            <button
              onClick={startMicTest}
              className={`h-9 px-3.5 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                micTestActive
                  ? 'bg-red-500/20 border-red-500/50 text-red-300'
                  : 'bg-[#181E2B] hover:bg-[#222B3C] border-[#2A3346] text-white'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{micTestActive ? 'Stop Test' : 'Test Microphone'}</span>
            </button>
          </div>

          {micTestActive && (
            <div className="h-2.5 w-full rounded bg-[#0B0D11] border border-[#222A39] overflow-hidden">
              <div
                ref={micTestBarRef}
                className="h-full"
                style={{
                  width: '0%',
                  backgroundColor: '#10B981',
                }}
              />
            </div>
          )}

          {audioInputs.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#1D2432]">
              <span className="text-xs text-[#9AA6BD]">Input Device</span>
              <select
                value={settings.selectedInputDeviceId}
                onChange={(e) =>
                  onUpdateSettings({ selectedInputDeviceId: e.target.value })
                }
                className="h-9 px-3 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs text-white max-w-xs"
              >
                <option value="default">System Default Microphone</option>
                {audioInputs.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Input ${d.deviceId.slice(0, 6)}`}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        {/* Project Backup & Storage */}
        <section className="bg-[#12161F] border border-[#222A39] rounded-xl p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-white">
            Project Backup & Local Storage
          </h2>

          {importMsg && (
            <div className="p-2.5 rounded-lg bg-[#181E2B] border border-[#2A3346] text-xs text-[#CBD5E1]">
              {importMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleExportProjectJson}
              className="h-9 px-3.5 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-white flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Project File (.json)</span>
            </button>

            <button
              onClick={() => jsonInputRef.current?.click()}
              className="h-9 px-3.5 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-white flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Project File</span>
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJsonFile}
              className="hidden"
            />

            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="h-9 px-3.5 rounded-md bg-[#181E2B] hover:bg-red-950/50 border border-[#2A3346] hover:border-red-500/40 text-xs font-medium text-red-300 flex items-center gap-1.5 ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reset All Studio Data</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-xs text-red-300">Confirm reset?</span>
                <button
                  onClick={async () => {
                    await onResetAllData();
                    setConfirmReset(false);
                  }}
                  className="h-8 px-3 rounded bg-red-600 text-white text-xs font-bold"
                >
                  Yes, Reset
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="h-8 px-3 rounded bg-[#181E2B] text-xs text-[#CBD5E1]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#1D2432] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-white">
                Install Sonora Studio on Your Phone
              </div>
              <div className="text-xs text-[#7D89A0]">
                Add to your Android or iPhone home screen for full-screen offline use
              </div>
            </div>
            <PWAInstallButton variant="card" />
          </div>
        </section>
      </div>
    </div>
  );
};
