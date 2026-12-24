import React, { useEffect, useRef, useState } from 'react';
import { Plus, RotateCcw, Disc3, Wand2 } from 'lucide-react';
import { MasteringConfig, MixerChannelState, StudioProject } from '../types/studio';
import { DEFAULT_MASTERING, MASTERING_PRESETS } from '../data/presets';
import { aiAutoMasterProject } from '../audio/AiProducerEngine';
import { soundEngine } from '../audio/SoundEngine';

interface MixerViewProps {
  project: StudioProject;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
}

function gainToDbLabel(gain: number): string {
  if (gain <= 0.005) return '-∞ dB';
  const db = 20 * Math.log10(gain);
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export const MixerView: React.FC<MixerViewProps> = ({
  project,
  onUpdateProject,
}) => {
  const [selectedChannelId, setSelectedChannelId] = useState<string>(
    project.mixerChannels[1]?.id || 'master'
  );
  const meterBarRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const meterValuesRef = useRef<Record<string, number>>({});

  useEffect(() => {
    let raf = 0;
    let lastDraw = 0;
    const updateMeters = (now: number) => {
      raf = requestAnimationFrame(updateMeters);
      if (now - lastDraw < 40) return;
      lastDraw = now;

      for (const ch of project.mixerChannels) {
        const live = soundEngine.getChannelPeakLevel(ch.id);
        const prev = meterValuesRef.current[ch.id] || 0;
        const next = live > prev ? live : prev * 0.82;
        if (next < 0.004 && prev < 0.004) continue;
        const clamped = next < 0.004 ? 0 : next;
        meterValuesRef.current[ch.id] = clamped;

        const el = meterBarRefs.current[ch.id];
        if (el) {
          el.style.height = `${Math.min(100, Math.round(clamped * 100))}%`;
          el.style.backgroundColor =
            clamped > 0.9 ? '#EF4444' : clamped > 0.72 ? '#F59E0B' : '#10B981';
        }
      }
    };
    raf = requestAnimationFrame(updateMeters);
    return () => cancelAnimationFrame(raf);
  }, [project.mixerChannels]);

  const updateChannel = (channelId: string, patch: Partial<MixerChannelState>) => {
    onUpdateProject((prev) => ({
      ...prev,
      mixerChannels: prev.mixerChannels.map((ch) =>
        ch.id === channelId ? { ...ch, ...patch } : ch
      ),
    }));
  };

  const handleAddChannel = () => {
    const idx = project.mixerChannels.length;
    const id = `ch_${Date.now()}`;
    const newChannel: MixerChannelState = {
      id,
      name: `Aux ${idx}`,
      color: '#06B6D4',
      volume: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      eqLow: 0,
      eqMid: 0,
      eqHigh: 0,
      reverbSend: 0.15,
      delaySend: 0.1,
      drive: 0,
    };
    onUpdateProject((prev) => ({
      ...prev,
      mixerChannels: [...prev.mixerChannels, newChannel],
    }));
    setSelectedChannelId(id);
  };

  const selectedChannel =
    project.mixerChannels.find((c) => c.id === selectedChannelId) ||
    project.mixerChannels[0];

  const mastering: MasteringConfig = project.mastering || DEFAULT_MASTERING;

  const updateMastering = (patch: Partial<MasteringConfig>) => {
    onUpdateProject((prev) => ({
      ...prev,
      mastering: {
        ...(prev.mastering || DEFAULT_MASTERING),
        ...patch,
      },
    }));
  };

  return (
    <div className="flex flex-col h-full bg-[#0B0D11] overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-4 py-3 bg-[#11151E] border-b border-[#222A39] flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-base font-bold text-white">Studio Mixer &amp; Mastering</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelectedChannelId('master')}
            className={`h-9 px-3 rounded-md border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
              selectedChannel.isMaster
                ? 'bg-[var(--studio-accent)] text-[#0B0D11] border-[var(--studio-accent)]'
                : 'bg-[#181E2B] hover:bg-[#222B3C] border-[#2A3346] text-[#CBD5E1]'
            }`}
          >
            <Disc3 className="w-3.5 h-3.5" />
            <span>Mastering</span>
          </button>
          <button
            onClick={handleAddChannel}
            className="h-9 px-3 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Channel</span>
          </button>
        </div>
      </div>

      {/* Main Mixer Body */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Console Strips */}
        <div className="flex-1 overflow-x-auto overflow-y-auto p-4">
          <div className="flex gap-3 min-w-max h-full items-stretch">
            {project.mixerChannels.map((ch) => {
              const isSelected = ch.id === selectedChannel.id;
              return (
                <div
                  key={ch.id}
                  onClick={() => setSelectedChannelId(ch.id)}
                  className={`w-28 sm:w-32 shrink-0 rounded-xl border p-3 flex flex-col justify-between gap-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#171D2B] border-[var(--studio-accent)]'
                      : 'bg-[#12161F] border-[#222A39] hover:border-[#323E56]'
                  }`}
                >
                  {/* Channel Header */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: ch.color }}
                      />
                      <span className="text-xs font-semibold text-white truncate">
                        {ch.name}
                      </span>
                    </div>

                    {/* Pan Control */}
                    {!ch.isMaster && (
                      <div
                        className="space-y-1 pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex justify-between font-mono-tabular text-[10px] text-[#7D89A0]">
                          <span>PAN</span>
                          <span>
                            {ch.pan === 0
                              ? 'C'
                              : ch.pan < 0
                                ? `L${Math.round(Math.abs(ch.pan) * 100)}`
                                : `R${Math.round(ch.pan * 100)}`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={ch.pan}
                          onChange={(e) =>
                            updateChannel(ch.id, { pan: parseFloat(e.target.value) })
                          }
                          className="studio-slider w-full"
                        />
                      </div>
                    )}
                  </div>

                  {/* Vertical Fader + Peak Meter */}
                  <div
                    className="flex-1 min-h-[170px] flex items-center justify-center gap-3 py-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Live VU Meter */}
                    <div className="w-3 h-40 rounded-sm bg-[#090B0F] border border-[#222A39] flex flex-col justify-end overflow-hidden p-0.5">
                      <div
                        ref={(el) => {
                          meterBarRefs.current[ch.id] = el;
                        }}
                        className="w-full rounded-sm"
                        style={{ height: '0%', backgroundColor: '#10B981' }}
                      />
                    </div>

                    {/* Fader Track */}
                    <div className="h-40 flex items-center justify-center">
                      <input
                        type="range"
                        min={0}
                        max={1.25}
                        step={0.01}
                        value={ch.volume}
                        onChange={(e) =>
                          updateChannel(ch.id, { volume: parseFloat(e.target.value) })
                        }
                        style={{
                          writingMode: 'vertical-lr',
                          direction: 'rtl',
                        }}
                        className="h-36 w-9 accent-[var(--studio-accent)] cursor-pointer touch-none"
                        aria-label={`${ch.name} Volume`}
                      />
                    </div>
                  </div>

                  {/* dB Readout + Mute/Solo */}
                  <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                    <div className="text-center font-mono-tabular text-[11px] font-semibold text-[#CBD5E1] bg-[#0B0D11] border border-[#202736] rounded py-1">
                      {gainToDbLabel(ch.volume)}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => updateChannel(ch.id, { muted: !ch.muted })}
                        className={`h-9 rounded text-[11px] font-bold border transition-colors ${
                          ch.muted
                            ? 'bg-red-500/20 border-red-500/50 text-red-300'
                            : 'bg-[#171C27] border-[#252D3D] text-[#8492AA] hover:text-white'
                        }`}
                      >
                        M
                      </button>
                      {!ch.isMaster ? (
                        <button
                          onClick={() => updateChannel(ch.id, { solo: !ch.solo })}
                          className={`h-9 rounded text-[11px] font-bold border transition-colors ${
                            ch.solo
                              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                              : 'bg-[#171C27] border-[#252D3D] text-[#8492AA] hover:text-white'
                          }`}
                        >
                          S
                        </button>
                      ) : (
                        <div className="h-9 rounded bg-[#141822] border border-[#1E2533] flex items-center justify-center text-[10px] text-[#6B778D]">
                          BUS
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right / Bottom Channel Rack: 3-Band EQ & FX Sends */}
        <div className="lg:w-80 shrink-0 bg-[#11151E] border-t lg:border-t-0 lg:border-l border-[#222A39] p-4 overflow-y-auto space-y-5">
          <div className="flex items-center justify-between border-b border-[#202736] pb-3">
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                {selectedChannel.name} Rack
              </h2>
              <p className="text-xs text-[#7D89A0] mt-0.5">
                3-Band Equalizer & Effect Sends
              </p>
            </div>
            {!selectedChannel.isMaster && (
              <button
                onClick={() =>
                  updateChannel(selectedChannel.id, {
                    eqLow: 0,
                    eqMid: 0,
                    eqHigh: 0,
                    reverbSend: 0,
                    delaySend: 0,
                    drive: 0,
                  })
                }
                className="h-8 px-2.5 rounded bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs text-[#CBD5E1] flex items-center gap-1"
                title="Reset EQ & FX"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {selectedChannel.isMaster ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => updateMastering({ enabled: !mastering.enabled })}
                  className={`h-9 px-3 rounded-md border text-xs font-bold transition-colors ${
                    mastering.enabled
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-[#181E2B] border-[#2A3346] text-[#8C98B0]'
                  }`}
                >
                  {mastering.enabled ? 'Mastering: ON' : 'Bypassed'}
                </button>
                <button
                  onClick={() => {
                    const res = aiAutoMasterProject(project);
                    onUpdateProject(() => res.project);
                  }}
                  className="h-9 px-3 rounded-md bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>AI Auto-Master</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#9AA6BD] block">
                  Mastering Target Preset
                </label>
                <select
                  value={mastering.presetId}
                  onChange={(e) => {
                    const found = MASTERING_PRESETS.find((m) => m.id === e.target.value);
                    if (found) updateMastering({ ...found.config });
                  }}
                  className="w-full h-9 px-2.5 rounded-md bg-[#181E2B] border border-[#2A3346] text-xs font-medium text-white"
                >
                  {MASTERING_PRESETS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                  {mastering.presetId === 'custom' && (
                    <option value="custom">Custom Mastering</option>
                  )}
                </select>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#202736]">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Low Sub Warmth (85 Hz)</span>
                    <span className="font-mono-tabular text-white">
                      {mastering.lowBoostDb > 0 ? '+' : ''}
                      {mastering.lowBoostDb.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-4}
                    max={6}
                    step={0.2}
                    value={mastering.lowBoostDb}
                    onChange={(e) =>
                      updateMastering({ presetId: 'custom', lowBoostDb: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Presence Clarity (3.2 kHz)</span>
                    <span className="font-mono-tabular text-white">
                      {mastering.clarityDb > 0 ? '+' : ''}
                      {mastering.clarityDb.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-4}
                    max={6}
                    step={0.2}
                    value={mastering.clarityDb}
                    onChange={(e) =>
                      updateMastering({ presetId: 'custom', clarityDb: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">High Air Shelf (8.8 kHz)</span>
                    <span className="font-mono-tabular text-white">
                      {mastering.airDb > 0 ? '+' : ''}
                      {mastering.airDb.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-4}
                    max={6}
                    step={0.2}
                    value={mastering.airDb}
                    onChange={(e) =>
                      updateMastering({ presetId: 'custom', airDb: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Analog Tape Warmth</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(mastering.warmthDrive * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.6}
                    step={0.02}
                    value={mastering.warmthDrive}
                    onChange={(e) =>
                      updateMastering({ presetId: 'custom', warmthDrive: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Glue Comp Threshold</span>
                    <span className="font-mono-tabular text-white">
                      {mastering.compThreshold.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-24}
                    max={-2}
                    step={0.5}
                    value={mastering.compThreshold}
                    onChange={(e) =>
                      updateMastering({ presetId: 'custom', compThreshold: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Loudness Makeup</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(mastering.makeupGain * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.02}
                    value={mastering.makeupGain}
                    onChange={(e) =>
                      updateMastering({ presetId: 'custom', makeupGain: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Limiter Ceiling</span>
                    <span className="font-mono-tabular text-white">
                      {mastering.limiterCeilingDb.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-3}
                    max={-0.2}
                    step={0.1}
                    value={mastering.limiterCeilingDb}
                    onChange={(e) =>
                      updateMastering({ presetId: 'custom', limiterCeilingDb: parseFloat(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* 3-Band EQ */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-[#CBD5E1]">3-Band Equalizer</h3>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Low Shelf (110 Hz)</span>
                    <span className="font-mono-tabular text-white">
                      {selectedChannel.eqLow > 0 ? '+' : ''}
                      {selectedChannel.eqLow.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={selectedChannel.eqLow}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, {
                        eqLow: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Mid Peak (1.1 kHz)</span>
                    <span className="font-mono-tabular text-white">
                      {selectedChannel.eqMid > 0 ? '+' : ''}
                      {selectedChannel.eqMid.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={selectedChannel.eqMid}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, {
                        eqMid: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">High Shelf (7.5 kHz)</span>
                    <span className="font-mono-tabular text-white">
                      {selectedChannel.eqHigh > 0 ? '+' : ''}
                      {selectedChannel.eqHigh.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={selectedChannel.eqHigh}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, {
                        eqHigh: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              {/* Send Effects */}
              <div className="space-y-3 pt-3 border-t border-[#202736]">
                <h3 className="text-xs font-semibold text-[#CBD5E1]">Effects & Sends</h3>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Studio Reverb</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(selectedChannel.reverbSend * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={selectedChannel.reverbSend}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, {
                        reverbSend: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Tempo Delay</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(selectedChannel.delaySend * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={selectedChannel.delaySend}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, {
                        delaySend: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8C98B0]">Saturation Drive</span>
                    <span className="font-mono-tabular text-white">
                      {Math.round(selectedChannel.drive * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={selectedChannel.drive}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, {
                        drive: parseFloat(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
