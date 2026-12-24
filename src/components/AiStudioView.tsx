import React, { useEffect, useState } from 'react';
import {
  Wand2,
  Play,
  Square,
  Music2,
  Sliders,
  Mic,
  Guitar,
  Piano,
  Disc3,
  Plus,
  Check,
  Volume2,
  Sparkles,
  Download,
  Loader2,
  FileAudio,
  AlertCircle,
  PenLine,
  Layers,
} from 'lucide-react';
import {
  DemoBeatGenreId,
  MasteringPresetId,
  NavSection,
  StudioProject,
  TransportState,
  VoiceFxPresetId,
} from '../types/studio';
import {
  MASTERING_PRESETS,
  VOICE_FX_PRESETS,
} from '../data/presets';
import {
  DEMO_BEATS,
  DemoBeatDefinition,
  applyDemoBeatIntoProject,
} from '../data/demoBeats';
import {
  aiAutoMasterProject,
  aiAutoMixProject,
  aiEnhanceDrumGroove,
  aiGenerateBassline,
  aiGenerateChords,
  runAiProducerPrompt,
} from '../audio/AiProducerEngine';
import {
  AiVoicePersonaId,
  buildAiSongProject,
  fetchAiGeneratedVoice,
  fetchAiLyrics,
  fetchAiSongBlueprint,
} from '../audio/AiSongStudioClient';

interface AiStudioViewProps {
  project: StudioProject;
  transport: TransportState;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onApplyAndPlayProject: (nextProject: StudioProject, mode: 'pattern' | 'song') => void;
  onCreateFromDemoBeat: (beatId: DemoBeatGenreId) => void;
  onStopPlayback: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenExport: () => void;
}

interface GeneratedSongStage {
  title: string;
  genreLabel: string;
  bpm: number;
  keySignature: string;
  vocalistLabel: string;
  durationSec: number;
  songBars: number;
  vocalUrl: string;
  voiceFxName: string;
  masterName: string;
  producerNotes: string;
}

const VOICE_PERSONAS: {
  id: AiVoicePersonaId | 'duet';
  label: string;
  role: string;
}[] = [
  { id: 'Zephyr', label: 'Zephyr', role: 'Warm Melodic Pop / Afro' },
  { id: 'Kore', label: 'Kore', role: 'Bright Soul / Gospel' },
  { id: 'Fenrir', label: 'Fenrir', role: 'Deep Baritone Rap / Drill' },
  { id: 'Puck', label: 'Puck', role: 'Energetic Club / Gengetone' },
  { id: 'Charon', label: 'Charon', role: 'Gritty Dark Trap / Boom Bap' },
  { id: 'duet', label: 'Duet Mode', role: 'Zephyr Lead + Puck Hype Ad-Libs' },
];

const LYRIC_TEMPLATES: {
  id: string;
  label: string;
  title: string;
  genre: DemoBeatGenreId;
  instrument: 'auto' | 'guitar' | 'piano';
  voice: AiVoicePersonaId | 'duet';
  lyrics: string;
}[] = [
  {
    id: 'afro-love',
    label: 'Afro Sunset Hook',
    title: 'Golden Coastline',
    genre: 'afrobeats',
    instrument: 'guitar',
    voice: 'Zephyr',
    lyrics: `[Verse]
Midnight breeze on the ocean side
Your silhouette moving in golden light
Heartbeat steady like a Lagos drum
We dancing slow till the morning come

[Chorus]
Stay right here don't let go tonight
Underneath the stars we shining bright
Turn the rhythm up let the speakers glow
Every single step got my soul on go`,
  },
  {
    id: 'bongo-acoustic',
    label: 'Modern Bongo Vibe',
    title: 'Moyo Wangu',
    genre: 'bongo',
    instrument: 'guitar',
    voice: 'Kore',
    lyrics: `[Verse]
Acoustic strings playing soft and sweet
City lights glowing down the coastal street
Every word hits closer to my chest
With this rhythm we forget the rest

[Chorus]
Sing it loud feel the Bongo groove
Hands up high let the melody move
From Dar to the world let the bassline roll
Guitar in the pocket warming up my soul`,
  },
  {
    id: 'drill-verse',
    label: 'UK / NY Drill Bars',
    title: 'Midnight Rain 808',
    genre: 'drill',
    instrument: 'piano',
    voice: 'Fenrir',
    lyrics: `[Verse]
Cold night walking under neon rain
Grand piano keys running through my brain
808s sliding heavy through the floor
Started from nothing now we kicking down the door

[Chorus]
Watch the whole block shake when the kick comes in
Dark room studio where the dreams begin
No sleep on the grind keep the cadence tight
Midnight session turning shadows into light`,
  },
  {
    id: 'gospel-praise',
    label: 'Gospel Uplift',
    title: 'Higher Grace',
    genre: 'gospel',
    instrument: 'piano',
    voice: 'Kore',
    lyrics: `[Verse]
Through the quiet storm I hear a brand new song
Every heavy burden turning into strong
Chords ringing out like a morning sky
Lifting up my voice let the spirit fly

[Chorus]
Oh higher grace shining down on me
Open up the heavens set my spirit free
Every voice together in harmony
Joy overflowing endlessly`,
  },
  {
    id: 'genge-club',
    label: 'Gengetone Club',
    title: 'Nairobi Bounce',
    genre: 'gengetone',
    instrument: 'auto',
    voice: 'duet',
    lyrics: `[Verse]
Weekend energy turning up the spot
Subwoofer jumping and the beat is hot
Everybody moving when the rimshot hits
Nairobi sound never ever quits

[Chorus]
Bounce left bounce right let the speaker roar
Hands in the sky shake the whole dance floor
Turn the tempo up till the break of day
We run the night in the loudest way`,
  },
];

const PROMPT_SUGGESTIONS = [
  'UK Drill 142 BPM with dark piano & 808 glides',
  'Modern Bongo Flava 100 BPM with acoustic guitar chords',
  'Amapiano 113 BPM with Rhodes chords & log drum',
  'Roots One-Drop Reggae 76 BPM with guitar skank',
  'Contemporary Gospel 92 BPM with grand piano & choir FX',
  'Nairobi Gengetone 104 BPM club bounce & heavy sub',
  '90s Boom Bap 90 BPM with swung keys & tape master',
  'Atlanta Trap 136 BPM with rolling hats & 808',
];

const DEFAULT_LYRICS = LYRIC_TEMPLATES[0].lyrics;

export const AiStudioView: React.FC<AiStudioViewProps> = ({
  project,
  transport,
  onUpdateProject,
  onApplyAndPlayProject,
  onCreateFromDemoBeat,
  onStopPlayback,
  onNavigate,
  onOpenExport,
}) => {
  // Modern Lyrics-to-Song AI Studio State
  const [songTitle, setSongTitle] = useState('Golden Coastline');
  const [lyricTopic, setLyricTopic] = useState('');
  const [lyrics, setLyrics] = useState(DEFAULT_LYRICS);
  const [selectedGenre, setSelectedGenre] = useState<DemoBeatGenreId>('afrobeats');
  const [instrumentFocus, setInstrumentFocus] = useState<'auto' | 'guitar' | 'piano'>('auto');
  const [targetBpmInput, setTargetBpmInput] = useState<string>('');
  const [voicePersona, setVoicePersona] = useState<AiVoicePersonaId | 'duet'>('Zephyr');
  const [selectedVoiceFx, setSelectedVoiceFx] = useState<VoiceFxPresetId | 'auto'>('auto');
  const [language, setLanguage] = useState('English');

  const [isWritingLyrics, setIsWritingLyrics] = useState(false);
  const [generationPhase, setGenerationPhase] = useState<
    null | 'blueprint' | 'voice' | 'mastering'
  >(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [generatedStage, setGeneratedStage] = useState<GeneratedSongStage | null>(null);

  // Local Co-Producer / Demo Library State
  const [prompt, setPrompt] = useState('');
  const [genreFilter, setGenreFilter] = useState<DemoBeatGenreId | 'all'>('all');
  const [lastAiSummary, setLastAiSummary] = useState<string>(
    'Describe any beat, chord mood, or mix goal — or tap a genre below to compose and play instantly for free.'
  );
  const [lastAiDetails, setLastAiDetails] = useState<string[]>([]);
  const [recommendedVoiceId, setRecommendedVoiceId] = useState<VoiceFxPresetId>('studio-pop');
  const [appliedVoiceFlash, setAppliedVoiceFlash] = useState(false);

  // Revoke previous object URL when replaced or unmounted
  useEffect(() => {
    const url = generatedStage?.vocalUrl;
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [generatedStage?.vocalUrl]);

  const handleSelectLyricStarter = (tpl: (typeof LYRIC_TEMPLATES)[number]) => {
    setSongTitle(tpl.title);
    setLyrics(tpl.lyrics);
    setSelectedGenre(tpl.genre);
    setInstrumentFocus(tpl.instrument);
    setVoicePersona(tpl.voice);
    setAiError(null);
  };

  const handleWriteLyricsWithAi = async () => {
    setAiError(null);
    setIsWritingLyrics(true);
    try {
      const topic =
        lyricTopic.trim() ||
        `a ${DEMO_BEATS.find((b) => b.id === selectedGenre)?.genreLabel || selectedGenre} song titled "${songTitle || 'Midnight Session'}"`;
      const result = await fetchAiLyrics({
        topic,
        genre: selectedGenre,
        language,
      });
      setSongTitle(result.title);
      setLyrics(result.lyrics);
      setTargetBpmInput(String(result.bpm));
      setLastAiSummary(`Wrote "${result.title}" lyrics (${result.keySignature} · ${result.bpm} BPM).`);
      setLastAiDetails([result.moodTip]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not write lyrics.');
    } finally {
      setIsWritingLyrics(false);
    }
  };

  const handleGenerateVoiceAndBeat = async () => {
    const trimmedLyrics = lyrics.trim();
    if (!trimmedLyrics) {
      setAiError('Enter song lyrics or click "Write Lyrics with AI" first.');
      return;
    }

    setAiError(null);
    onStopPlayback();

    const parsedBpm = Number(targetBpmInput);
    const bpmOverride =
      targetBpmInput.trim() && Number.isFinite(parsedBpm) && parsedBpm >= 55 && parsedBpm <= 185
        ? Math.round(parsedBpm)
        : null;

    const voiceMode = voicePersona === 'duet' ? 'duet' : 'single';
    const leadVoice: AiVoicePersonaId = voicePersona === 'duet' ? 'Zephyr' : voicePersona;

    try {
      // 1. Arrange custom beat + chords + bass + vocal performance script
      setGenerationPhase('blueprint');
      const blueprint = await fetchAiSongBlueprint({
        title: songTitle.trim() || undefined,
        lyrics: trimmedLyrics,
        genre: selectedGenre,
        bpm: bpmOverride,
        instrumentFocus,
        voiceStyleNotes: `Language: ${language}. Deliver with rhythmic pocket matching ${selectedGenre} at ${bpmOverride || 'genre'} BPM.`,
        voiceMode,
      });

      // 2. Synthesize real AI vocal audio via Gemini 3.8 Flash TTS
      setGenerationPhase('voice');
      const voiceRes = await fetchAiGeneratedVoice({
        vocalScript: blueprint.leadVocalScript || trimmedLyrics,
        adlibVocalScript: blueprint.adlibVocalScript,
        styleDirection: blueprint.vocalStyleDirection,
        voiceMode,
        voiceName: leadVoice,
        duetVoiceName: voiceMode === 'duet' ? 'Puck' : undefined,
        language: language === 'English' ? 'en-US' : undefined,
      });

      // 3. Decode vocal WAV, save in IndexedDB, assemble synchronized beat + vocal clips & master
      setGenerationPhase('mastering');
      const built = await buildAiSongProject({
        currentProject: project,
        blueprint,
        vocalWavBlob: voiceRes.audioBlob,
        voiceFxPresetOverride: selectedVoiceFx,
      });

      const vocalUrl = URL.createObjectURL(voiceRes.audioBlob);
      const genreLabel =
        DEMO_BEATS.find((b) => b.id === blueprint.genre)?.genreLabel || blueprint.genre;
      const voiceFxName =
        VOICE_FX_PRESETS.find((v) => v.id === built.appliedVoiceFx)?.name || 'Pop Vocal Doubler';
      const masterName =
        MASTERING_PRESETS.find((m) => m.id === built.appliedMaster)?.name || 'Balanced Studio';
      const vocalistLabel =
        voiceMode === 'duet' ? `${voiceRes.voiceName} + ${voiceRes.duetVoiceName || 'Puck'}` : voiceRes.voiceName;

      setGeneratedStage({
        title: built.project.name,
        genreLabel,
        bpm: built.project.bpm,
        keySignature: blueprint.keySignature,
        vocalistLabel,
        durationSec: built.vocalDurationSec,
        songBars: built.songBars,
        vocalUrl,
        voiceFxName,
        masterName,
        producerNotes: blueprint.producerNotes,
      });

      setRecommendedVoiceId(built.appliedVoiceFx);
      setLastAiSummary(
        `Generated "${built.project.name}" (${genreLabel} · ${built.project.bpm} BPM · ${blueprint.keySignature}) with AI vocals + full multi-track beat.`
      );
      setLastAiDetails([
        `AI Vocal: ${vocalistLabel} (${built.vocalDurationSec.toFixed(1)}s, ${built.vocalBars} bars)`,
        `Voice FX: ${voiceFxName}`,
        `Mastering: ${masterName}`,
      ]);

      onApplyAndPlayProject(built.project, 'song');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Song generation failed.');
    } finally {
      setGenerationPhase(null);
    }
  };

  const handleRunPrompt = (textOverride?: string) => {
    const query = (textOverride ?? prompt).trim();
    if (!query) return;
    if (textOverride) setPrompt(textOverride);

    const result = runAiProducerPrompt(query, project);
    setLastAiSummary(result.summary);
    setLastAiDetails(result.details);
    setRecommendedVoiceId(result.recommendedVoiceFx.id);
    onApplyAndPlayProject(result.project, 'song');
  };

  const handleLoadFullDemoBeat = (beat: DemoBeatDefinition) => {
    const updated = applyDemoBeatIntoProject(project, beat.id);
    setLastAiSummary(
      `Loaded "${beat.title}" (${beat.genreLabel} · ${beat.bpm} BPM · ${beat.keySignature}) into the current session.`
    );
    setLastAiDetails([
      `Drums: 16-step ${beat.genreLabel} groove (${Math.round((beat.swing / 0.45) * 100)}% swing)`,
      `Melody & Bass: ${beat.melodyName} + ${beat.bassName}`,
      `Mastering: ${MASTERING_PRESETS.find((m) => m.id === beat.recommendedMaster)?.name || 'Balanced'}`,
    ]);
    setRecommendedVoiceId(beat.recommendedVoiceFx);
    onApplyAndPlayProject(updated, 'song');
  };

  const handleLoadDrumsOnly = (beat: DemoBeatDefinition) => {
    const beatProj = applyDemoBeatIntoProject(project, beat.id);
    const newDrumPattern = beatProj.drumPatterns[0];
    onUpdateProject((prev) => ({
      ...prev,
      bpm: beat.bpm,
      drumPatterns: prev.drumPatterns.map((dp) =>
        dp.id === prev.activeDrumPatternId
          ? {
              ...newDrumPattern,
              id: dp.id,
              name: `${beat.genreLabel} Groove`,
            }
          : dp
      ),
    }));
    setLastAiSummary(`Loaded ${beat.genreLabel} 16-step drum pattern at ${beat.bpm} BPM into Beat Maker.`);
    setLastAiDetails([`Open Beat Maker to tweak steps, pitch, or swing.`]);
  };

  const handleAiAction = (
    action: 'piano' | 'guitar' | 'bass' | 'drums' | 'mix' | 'master'
  ) => {
    if (action === 'piano' || action === 'guitar') {
      const res = aiGenerateChords(project, action);
      onApplyAndPlayProject(res.project, 'pattern');
      setLastAiSummary(res.description);
      setLastAiDetails(['Loaded straight into active Piano Roll & Instrument rack.']);
      return;
    }
    if (action === 'bass') {
      const res = aiGenerateBassline(project);
      onApplyAndPlayProject(res.project, 'song');
      setLastAiSummary(res.description);
      setLastAiDetails(['Bassline locked harmonically to your chord progression.']);
      return;
    }
    if (action === 'drums') {
      const res = aiEnhanceDrumGroove(project);
      onApplyAndPlayProject(res.project, 'pattern');
      setLastAiSummary(res.description);
      setLastAiDetails(['Added dynamic hats, percussion syncopation, and swing.']);
      return;
    }
    if (action === 'mix') {
      const res = aiAutoMixProject(project);
      onUpdateProject(() => res.project);
      setLastAiSummary(res.description);
      setLastAiDetails(['Check the Mixer tab to fine-tune individual channel faders and EQ.']);
      return;
    }
    if (action === 'master') {
      const res = aiAutoMasterProject(project);
      onUpdateProject(() => res.project);
      setLastAiSummary(res.description);
      setLastAiDetails(['Active in real-time playback and WAV export.']);
    }
  };

  const handleApplyVoiceFxToAllClips = (presetId: VoiceFxPresetId) => {
    const preset = VOICE_FX_PRESETS.find((v) => v.id === presetId);
    if (!preset) return;
    setRecommendedVoiceId(presetId);
    setSelectedVoiceFx(presetId);
    onUpdateProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) =>
        c.kind === 'audio' ? { ...c, voiceFx: { ...preset.config } } : c
      ),
    }));
    setAppliedVoiceFlash(true);
    window.setTimeout(() => setAppliedVoiceFlash(false), 1400);
    setLastAiSummary(
      `Selected Voice FX preset "${preset.name}".${
        project.audioAssets.length > 0
          ? ' Applied to vocal/audio clips in Playlist.'
          : ' Ready for your next AI or microphone vocal track.'
      }`
    );
  };

  const handleApplyMasteringPreset = (presetId: MasteringPresetId) => {
    const preset = MASTERING_PRESETS.find((m) => m.id === presetId);
    if (!preset) return;
    onUpdateProject((prev) => ({
      ...prev,
      mastering: { ...preset.config, enabled: true },
    }));
    setLastAiSummary(`Applied "${preset.name}" mastering chain to Master Bus.`);
    setLastAiDetails([preset.description]);
  };

  const filteredBeats =
    genreFilter === 'all'
      ? DEMO_BEATS
      : DEMO_BEATS.filter((b) => b.id === genreFilter);

  const activeMasterId = project.mastering?.presetId || 'balanced';
  const wordCount = lyrics.trim() ? lyrics.trim().split(/\s+/).length : 0;
  const lineCount = lyrics.trim() ? lyrics.trim().split(/\n+/).length : 0;
  const isGeneratingSong = generationPhase !== null;

  const phaseText =
    generationPhase === 'blueprint'
      ? '1/3 Designing custom beat, chords & vocal cues...'
      : generationPhase === 'voice'
        ? '2/3 Performing AI studio vocal track...'
        : generationPhase === 'mastering'
          ? '3/3 Syncing voice & beat into mastered timeline...'
          : '';

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D11] p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10">
      <div className="max-w-6xl mx-auto space-y-7">
        {/* Modernized Lyrics-to-Song AI Studio */}
        <section className="bg-[#12161F] border border-[#242D3E] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E2535]">
            <div>
              <div className="text-xs text-[#8C98B0] flex flex-wrap items-center gap-2">
                <span className="text-[var(--studio-accent-text)] font-semibold flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  AI Song &amp; Vocal Studio
                </span>
                <span aria-hidden="true">·</span>
                <span>Lyrics to Voice + Beat</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{project.bpm} BPM</span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white mt-1">
                Write Lyrics, Generate AI Voice &amp; Beat
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {transport.isPlaying ? (
                <button
                  type="button"
                  onClick={onStopPlayback}
                  className="h-10 px-4 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop Audio</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onApplyAndPlayProject(project, 'song')}
                  className="h-10 px-4 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play Session</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Lyrics Editor & AI Songwriter */}
            <div className="lg:col-span-7 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#8C98B0] uppercase tracking-wide">
                    Song Title
                  </label>
                  <input
                    type="text"
                    value={songTitle}
                    onChange={(e) => setSongTitle(e.target.value)}
                    placeholder="Track Title"
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0D11] border border-[#252E40] text-sm text-white placeholder-[#647087] focus:outline-none focus:border-[var(--studio-accent)]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#8C98B0] uppercase tracking-wide">
                    AI Lyric Idea (Optional)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={lyricTopic}
                      onChange={(e) => setLyricTopic(e.target.value)}
                      placeholder="e.g. chasing dreams at midnight"
                      className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-[#0B0D11] border border-[#252E40] text-sm text-white placeholder-[#647087] focus:outline-none focus:border-[var(--studio-accent)]"
                    />
                    <button
                      type="button"
                      onClick={handleWriteLyricsWithAi}
                      disabled={isWritingLyrics || isGeneratingSong}
                      className="h-10 px-3 rounded-lg bg-[#1A2130] hover:bg-[#232D42] disabled:opacity-50 border border-[#2E3A52] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {isWritingLyrics ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <PenLine className="w-3.5 h-3.5 text-[var(--studio-accent)]" />
                      )}
                      <span>{isWritingLyrics ? 'Writing...' : 'Write AI'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Lyric Starters */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <span className="text-[11px] text-[#7D89A0] whitespace-nowrap shrink-0 mr-1">
                  Starters:
                </span>
                {LYRIC_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectLyricStarter(tpl)}
                    className="h-8 px-2.5 rounded-md bg-[#171C28] hover:bg-[#202738] border border-[#263044] text-xs text-[#CBD5E1] hover:text-white whitespace-nowrap shrink-0 transition-colors"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              {/* Lyrics Textarea */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-[#8C98B0] uppercase tracking-wide">
                    Song Lyrics ([Verse] &amp; [Chorus])
                  </label>
                  <span className="font-mono-tabular text-[11px] text-[#7D89A0]">
                    {lineCount} lines · {wordCount} words
                  </span>
                </div>
                <textarea
                  rows={8}
                  value={lyrics}
                  onChange={(e) => setLyrics(e.target.value)}
                  placeholder={`[Verse]\nWrite your verse lines here...\n\n[Chorus]\nWrite a catchy hook here...`}
                  className="w-full p-3.5 rounded-lg bg-[#0B0D11] border border-[#252E40] text-sm text-white leading-relaxed placeholder-[#5F6B82] focus:outline-none focus:border-[var(--studio-accent)] resize-y"
                />
              </div>
            </div>

            {/* Right: Beat Style, Voice Persona & Synthesis Controls */}
            <div className="lg:col-span-5 bg-[#0E1219] border border-[#1E2534] rounded-xl p-4 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                {/* Beat Genre */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-[#8C98B0] uppercase tracking-wide">
                    Beat Style (10 Genres)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-2 gap-1.5">
                    {DEMO_BEATS.map((b) => {
                      const active = selectedGenre === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setSelectedGenre(b.id)}
                          className={`h-9 px-2.5 rounded-md border text-xs font-medium text-left flex items-center gap-2 transition-colors ${
                            active
                              ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
                              : 'bg-[#151A25] border-[#232B3B] text-[#C4CEE0] hover:text-white'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-sm shrink-0"
                            style={{ backgroundColor: b.accentColor }}
                          />
                          <span className="truncate">{b.genreLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Instrument Lead & Tempo */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2 space-y-1">
                    <label className="text-[11px] font-semibold text-[#8C98B0] uppercase tracking-wide">
                      Lead Chords
                    </label>
                    <select
                      value={instrumentFocus}
                      onChange={(e) =>
                        setInstrumentFocus(e.target.value as 'auto' | 'guitar' | 'piano')
                      }
                      className="w-full h-10 px-2.5 rounded-lg bg-[#151A25] border border-[#252E40] text-xs text-white focus:outline-none focus:border-[var(--studio-accent)]"
                    >
                      <option value="auto">Auto-Match Genre</option>
                      <option value="guitar">Guitar Chords (Strummed)</option>
                      <option value="piano">Realistic Piano Chords</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[#8C98B0] uppercase tracking-wide">
                      BPM
                    </label>
                    <input
                      type="number"
                      min={55}
                      max={185}
                      value={targetBpmInput}
                      onChange={(e) => setTargetBpmInput(e.target.value)}
                      placeholder="Auto"
                      className="w-full h-10 px-2.5 rounded-lg bg-[#151A25] border border-[#252E40] font-mono-tabular text-xs text-white placeholder-[#6B778D] focus:outline-none focus:border-[var(--studio-accent)]"
                    />
                  </div>
                </div>

                {/* AI Vocalist Persona & Language */}
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-2">
                  <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2 space-y-1">
                    <label className="text-[11px] font-semibold text-[#8C98B0] uppercase tracking-wide">
                      AI Vocalist
                    </label>
                    <select
                      value={voicePersona}
                      onChange={(e) =>
                        setVoicePersona(e.target.value as AiVoicePersonaId | 'duet')
                      }
                      className="w-full h-10 px-2.5 rounded-lg bg-[#151A25] border border-[#252E40] text-xs text-white focus:outline-none focus:border-[var(--studio-accent)]"
                    >
                      {VOICE_PERSONAS.map((vp) => (
                        <option key={vp.id} value={vp.id}>
                          {vp.label} — {vp.role}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[#8C98B0] uppercase tracking-wide">
                      Language
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-lg bg-[#151A25] border border-[#252E40] text-xs text-white focus:outline-none focus:border-[var(--studio-accent)]"
                    >
                      <option value="English">English</option>
                      <option value="Swahili & Sheng">Swahili / Sheng</option>
                      <option value="Afro Pidgin & English">Pidgin / Afro</option>
                      <option value="Spanish">Spanish</option>
                      <option value="French">French</option>
                    </select>
                  </div>
                </div>

                {/* Voice FX Chain */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#8C98B0] uppercase tracking-wide">
                    Studio Voice FX Chain
                  </label>
                  <select
                    value={selectedVoiceFx}
                    onChange={(e) =>
                      setSelectedVoiceFx(e.target.value as VoiceFxPresetId | 'auto')
                    }
                    className="w-full h-10 px-2.5 rounded-lg bg-[#151A25] border border-[#252E40] text-xs text-white focus:outline-none focus:border-[var(--studio-accent)]"
                  >
                    <option value="auto">Auto-Match Beat Style</option>
                    {VOICE_FX_PRESETS.map((vf) => (
                      <option key={vf.id} value={vf.id}>
                        {vf.name} — {vf.description}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#1D2432]">
                {aiError && (
                  <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                    <span>{aiError}</span>
                  </div>
                )}

                {isGeneratingSong && (
                  <div className="p-3 rounded-lg bg-[#151C29] border border-[#2A364E] text-xs text-[#E2E8F0] flex items-center gap-2.5">
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--studio-accent)] shrink-0" />
                    <span>{phaseText}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleGenerateVoiceAndBeat}
                  disabled={isGeneratingSong || isWritingLyrics}
                  className="w-full h-12 px-4 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] disabled:opacity-60 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  {isGeneratingSong ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generating Voice &amp; Beat...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Generate AI Voice &amp; Beat</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Generated Song Stage Card */}
          {generatedStage && (
            <div className="bg-[#0B0D11] border border-[#2B374E] rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-400 flex items-center gap-1.5">
                    <FileAudio className="w-3.5 h-3.5" />
                    <span>AI Track Ready in Multi-Track DAW</span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {generatedStage.title}
                  </h2>
                  <div className="text-xs text-[#9AA6BD] flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>{generatedStage.genreLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{generatedStage.bpm} BPM</span>
                    <span aria-hidden="true">·</span>
                    <span>{generatedStage.keySignature}</span>
                    <span aria-hidden="true">·</span>
                    <span>Voice: {generatedStage.vocalistLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {generatedStage.durationSec.toFixed(1)}s ({generatedStage.songBars} bars)
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {transport.isPlaying ? (
                    <button
                      type="button"
                      onClick={onStopPlayback}
                      className="h-10 px-4 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Full Song</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onApplyAndPlayProject(project, 'song')}
                      className="h-10 px-4 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play Full Song (Voice + Beat)</span>
                    </button>
                  )}

                  <a
                    href={generatedStage.vocalUrl}
                    download={`${generatedStage.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_vocal.wav`}
                    className="h-10 px-3.5 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Vocal WAV</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => onNavigate('playlist')}
                    className="h-10 px-3.5 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Open Timeline</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenExport}
                    className="h-10 px-3.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-200 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Full Mix</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pt-2 border-t border-[#1D2432]">
                <div className="md:col-span-5 space-y-1">
                  <div className="text-[11px] font-semibold text-[#8C98B0]">
                    Isolated AI Vocal Preview
                  </div>
                  <audio
                    controls
                    src={generatedStage.vocalUrl}
                    className="w-full h-9"
                  />
                </div>
                <div className="md:col-span-7 text-xs text-[#9AA6BD] space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#CBD5E1]">
                    <span>Chain: {generatedStage.voiceFxName}</span>
                    <span aria-hidden="true">·</span>
                    <span>Master: {generatedStage.masterName}</span>
                  </div>
                  <p className="leading-relaxed">{generatedStage.producerNotes}</p>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Instant Offline Beat Co-Producer */}
        <section className="bg-[#12161F] border border-[#222A39] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Instant Beat Co-Producer
              </h2>
              <p className="text-xs text-[#8C98B0]">
                Generate instrumental beats, chord progressions, basslines, or auto-mixes directly in the DAW
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRunPrompt();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Modern Bongo beat at 102 BPM with guitar chords and Afro Silk vocal FX..."
              className="flex-1 h-11 px-4 rounded-lg bg-[#0B0D11] border border-[#263044] text-sm text-white placeholder-[#6B778D] focus:outline-none focus:border-[var(--studio-accent)]"
            />
            <button
              type="submit"
              className="h-11 px-5 rounded-lg bg-[#1A2232] hover:bg-[#232D42] border border-[#2E3A52] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Wand2 className="w-4 h-4 text-[var(--studio-accent)]" />
              <span>Compose Beat</span>
            </button>
          </form>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {PROMPT_SUGGESTIONS.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => handleRunPrompt(example)}
                className="h-9 px-3 rounded-md bg-[#161B26] hover:bg-[#1E2535] border border-[#252D3D] text-xs text-[#CBD5E1] hover:text-white whitespace-nowrap shrink-0 transition-colors"
              >
                {example}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-2 border-t border-[#1D2432]">
            <button
              type="button"
              onClick={() => handleAiAction('piano')}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#161B26] hover:bg-[#1E2636] border border-[#252D3D] text-left flex items-center gap-2 transition-colors"
            >
              <Piano className="w-4 h-4 text-[#60A5FA] shrink-0" />
              <span className="text-xs font-semibold text-white whitespace-nowrap">Piano Chords</span>
            </button>

            <button
              type="button"
              onClick={() => handleAiAction('guitar')}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#161B26] hover:bg-[#1E2636] border border-[#252D3D] text-left flex items-center gap-2 transition-colors"
            >
              <Guitar className="w-4 h-4 text-[#F472B6] shrink-0" />
              <span className="text-xs font-semibold text-white whitespace-nowrap">Guitar Chords</span>
            </button>

            <button
              type="button"
              onClick={() => handleAiAction('bass')}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#161B26] hover:bg-[#1E2636] border border-[#252D3D] text-left flex items-center gap-2 transition-colors"
            >
              <Volume2 className="w-4 h-4 text-[#10B981] shrink-0" />
              <span className="text-xs font-semibold text-white whitespace-nowrap">AI Bass / 808</span>
            </button>

            <button
              type="button"
              onClick={() => handleAiAction('drums')}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#161B26] hover:bg-[#1E2636] border border-[#252D3D] text-left flex items-center gap-2 transition-colors"
            >
              <Music2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span className="text-xs font-semibold text-white whitespace-nowrap">Enhance Drums</span>
            </button>

            <button
              type="button"
              onClick={() => handleAiAction('mix')}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#161B26] hover:bg-[#1E2636] border border-[#252D3D] text-left flex items-center gap-2 transition-colors"
            >
              <Sliders className="w-4 h-4 text-[#A78BFA] shrink-0" />
              <span className="text-xs font-semibold text-white whitespace-nowrap">Auto-Mix</span>
            </button>

            <button
              type="button"
              onClick={() => handleAiAction('master')}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#161B26] hover:bg-[#1E2636] border border-[#252D3D] text-left flex items-center gap-2 transition-colors"
            >
              <Disc3 className="w-4 h-4 text-[#34D399] shrink-0" />
              <span className="text-xs font-semibold text-white whitespace-nowrap">Auto-Master</span>
            </button>
          </div>

          <div className="p-3.5 rounded-lg bg-[#0B0D11] border border-[#1E2534] space-y-1.5">
            <p className="text-xs sm:text-sm font-medium text-white">{lastAiSummary}</p>
            {lastAiDetails.length > 0 && (
              <div className="text-xs text-[#8C98B0] flex flex-wrap items-center gap-x-2 gap-y-1">
                {lastAiDetails.map((d, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <span aria-hidden="true">·</span>}
                    <span>{d}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Demo Beats Library (10 Genres) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Demo Beats Library ({DEMO_BEATS.length} Genres)
              </h2>
              <p className="text-xs text-[#8C98B0]">
                Full multi-track grooves with realistic piano, guitar chords, basslines, and mastering
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                onClick={() => setGenreFilter('all')}
                className={`h-9 px-3 rounded-md text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                  genreFilter === 'all'
                    ? 'bg-[var(--studio-accent)] text-[#0B0D11] border-[var(--studio-accent)]'
                    : 'bg-[#12161F] text-[#9AA6BD] border-[#222A39] hover:text-white'
                }`}
              >
                All Genres
              </button>
              {DEMO_BEATS.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setGenreFilter(b.id)}
                  className={`h-9 px-3 rounded-md text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                    genreFilter === b.id
                      ? 'bg-[var(--studio-accent)] text-[#0B0D11] border-[var(--studio-accent)]'
                      : 'bg-[#12161F] text-[#9AA6BD] border-[#222A39] hover:text-white'
                  }`}
                >
                  {b.genreLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredBeats.map((beat) => (
              <div
                key={beat.id}
                className="bg-[#12161F] border border-[#222A39] rounded-xl p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: beat.accentColor }}
                      />
                      <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                        {beat.title}
                      </h3>
                    </div>
                    <span className="font-mono-tabular text-xs text-[#9AA6BD] shrink-0">
                      {beat.bpm} BPM
                    </span>
                  </div>

                  <div className="text-xs text-[#7D89A0] flex items-center gap-2 flex-wrap">
                    <span>{beat.genreLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{beat.keySignature}</span>
                    <span aria-hidden="true">·</span>
                    <span>{beat.melodyName}</span>
                  </div>

                  <p className="text-xs text-[#9AA6BD] leading-relaxed pt-0.5">
                    {beat.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1D2432]">
                  <button
                    onClick={() => handleLoadFullDemoBeat(beat)}
                    className="h-10 px-3.5 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Load &amp; Play</span>
                  </button>
                  <button
                    onClick={() => handleLoadDrumsOnly(beat)}
                    className="h-10 px-3 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] hover:text-white whitespace-nowrap"
                  >
                    Drums Only
                  </button>
                  <button
                    onClick={() => onCreateFromDemoBeat(beat.id)}
                    className="h-10 px-3 rounded-lg bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-[#CBD5E1] hover:text-white flex items-center gap-1 whitespace-nowrap"
                    title="Create a new saved project from this beat"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Project</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Voice Presets FX & Music Mastering Quick Studio */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#12161F] border border-[#222A39] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Mic className="w-4 h-4 text-[#EC4899]" />
                  <span>Voice FX Presets</span>
                </h2>
                <p className="text-xs text-[#8C98B0] mt-0.5">
                  Match AI or mic vocal tone to Afro, Bongo, Drill, Gospel, or Gengetone beats
                </p>
              </div>
              <button
                onClick={() => onNavigate('playlist')}
                className="h-9 px-3 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-white whitespace-nowrap shrink-0"
              >
                Open Mic Studio
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {VOICE_FX_PRESETS.map((v) => {
                const active = recommendedVoiceId === v.id;
                return (
                  <button
                    key={v.id}
                    onClick={() => handleApplyVoiceFxToAllClips(v.id)}
                    className={`min-h-[48px] p-2.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-accent-text)]'
                        : 'bg-[#161B26] border-[#252D3D] text-[#CBD5E1] hover:text-white hover:border-[#344059]'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate flex items-center justify-between gap-1">
                      <span>{v.name}</span>
                      {active && appliedVoiceFlash && <Check className="w-3 h-3 shrink-0" />}
                    </div>
                    <div className="text-[10px] text-[#8492AA] truncate mt-0.5">
                      {v.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-[#12161F] border border-[#222A39] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Disc3 className="w-4 h-4 text-[#10B981]" />
                  <span>Music Mastering</span>
                </h2>
                <p className="text-xs text-[#8C98B0] mt-0.5">
                  Real-time &amp; WAV export mastering chain on Master Bus
                </p>
              </div>
              <button
                onClick={() => onNavigate('mixer')}
                className="h-9 px-3 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-medium text-white whitespace-nowrap shrink-0"
              >
                Tune Master EQ
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MASTERING_PRESETS.map((m) => {
                const active = activeMasterId === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => handleApplyMasteringPreset(m.id)}
                    className={`min-h-[48px] p-2.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200'
                        : 'bg-[#161B26] border-[#252D3D] text-[#CBD5E1] hover:text-white hover:border-[#344059]'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{m.name}</div>
                    <div className="text-[10px] text-[#8492AA] truncate mt-0.5">
                      {m.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
