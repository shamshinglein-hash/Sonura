import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const VALID_GENRES = [
  'drill',
  'reggae',
  'gospel',
  'bongo',
  'afrobeats',
  'trap',
  'boombap',
  'gengetone',
  'hiphop',
  'amapiano',
] as const;

const VALID_VOICES = ['Zephyr', 'Fenrir', 'Kore', 'Puck', 'Charon'] as const;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function ensureApiKey(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    res.status(400).json({
      error:
        'GEMINI_API_KEY is not configured. Open Settings > Secrets in AI Studio and add a valid Gemini API key.',
      code: 'API_KEY_MISSING',
    });
    return false;
  }
  return true;
}

function sendGeminiError(res: Response, err: unknown, fallbackLabel: string): void {
  const errObj = err as { status?: number; code?: string | number; message?: string } | undefined;
  const rawMessage = errObj?.message || (err instanceof Error ? err.message : String(err));
  const statusGuess =
    typeof errObj?.status === 'number'
      ? errObj.status
      : /\b403\b|PERMISSION_DENIED/i.test(rawMessage)
        ? 403
        : /\b400\b|API_KEY_INVALID|INVALID_ARGUMENT/i.test(rawMessage)
          ? 400
          : /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(rawMessage)
            ? 429
            : /\b404\b|NOT_FOUND/i.test(rawMessage)
              ? 404
              : 500;

  let friendly = `${fallbackLabel}: ${rawMessage}`;
  let code = 'GEMINI_API_ERROR';

  if (statusGuess === 403 || /PERMISSION_DENIED/i.test(rawMessage)) {
    code = 'PERMISSION_DENIED';
    friendly =
      'Gemini API permission denied (403). Please verify your API key in Settings > Secrets.';
  } else if (statusGuess === 400 && /API_KEY_INVALID|API key not valid/i.test(rawMessage)) {
    code = 'API_KEY_INVALID';
    friendly =
      'Invalid Gemini API key (400). Please check your GEMINI_API_KEY in Settings > Secrets.';
  } else if (statusGuess === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    code = 'RESOURCE_EXHAUSTED';
    friendly =
      'Gemini API quota or rate limit reached (429). Wait a moment and try again, or select a billing-enabled key in Settings > Secrets.';
  }

  console.error(`[AI Studio Server] ${fallbackLabel} (${statusGuess}):`, rawMessage);
  res.status(statusGuess).json({ error: friendly, code, detail: rawMessage });
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function sanitizeJsonText(raw: string | undefined): string {
  const trimmed = (raw || '{}').trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

const app = express();
app.use(express.json({ limit: '4mb' }));

app.use('/api', (req: Request, res: Response, next) => {
  const origin = req.headers.origin;
  if (
    origin === 'https://localhost' ||
    origin === 'http://localhost' ||
    origin === 'capacitor://localhost'
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ),
  });
});

app.post('/api/ai/lyrics', async (req: Request, res: Response) => {
  if (!ensureApiKey(res)) return;

  try {
    const body = req.body as {
      topic?: string;
      genre?: string;
      mood?: string;
      language?: string;
    };
    const topic = (body.topic || '').trim() || 'late night city drive and rising to the top';
    const genre = VALID_GENRES.includes((body.genre || '') as (typeof VALID_GENRES)[number])
      ? (body.genre as string)
      : 'afrobeats';
    const mood = (body.mood || '').trim() || 'confident, melodic, soulful';
    const language = (body.language || '').trim() || 'English';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'You are a hit songwriter and vocal producer. Write concise, musical, rhythmic song lyrics formatted for an 8 to 16 bar performance inside a mobile DAW (about 6 to 10 punchy lines split into [Verse] and [Chorus] sections, ~40-75 words total so they fit cleanly into a live song demo). Avoid clichés and keep every line singable or rapped in pocket.',
      input: `Write original ${genre} song lyrics in ${language} about "${topic}" with a ${mood} vibe. Include a short [Verse] and catchy [Chorus], plus a fitting song title, ideal BPM, key signature, and a 1-sentence vocal delivery tip.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Catchy 2-4 word song title.' },
            genre: { type: 'string', description: 'Target beat genre id.' },
            bpm: { type: 'integer', description: 'Ideal tempo in BPM (55 to 185).' },
            keySignature: { type: 'string', description: 'Musical key such as C Minor or F Major.' },
            moodTip: { type: 'string', description: 'One concise tip for vocal delivery.' },
            lyrics: { type: 'string', description: 'Song lyrics with [Verse] and [Chorus] section headers.' },
          },
          required: ['title', 'genre', 'bpm', 'keySignature', 'moodTip', 'lyrics'],
        },
      },
    });

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text)) as {
      title?: string;
      genre?: string;
      bpm?: number;
      keySignature?: string;
      moodTip?: string;
      lyrics?: string;
    };

    res.json({
      title: parsed.title?.trim() || 'Midnight Session',
      genre: VALID_GENRES.includes((parsed.genre || '') as (typeof VALID_GENRES)[number])
        ? parsed.genre
        : genre,
      bpm: clamp(Math.round(Number(parsed.bpm) || 106), 55, 185),
      keySignature: parsed.keySignature?.trim() || 'C Minor',
      moodTip: parsed.moodTip?.trim() || 'Keep the hook locked on the pocket.',
      lyrics: parsed.lyrics?.trim() || '',
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate lyrics');
  }
});

app.post('/api/ai/song-blueprint', async (req: Request, res: Response) => {
  if (!ensureApiKey(res)) return;

  try {
    const body = req.body as {
      title?: string;
      lyrics?: string;
      genre?: string;
      bpm?: number | null;
      instrumentFocus?: 'auto' | 'guitar' | 'piano';
      voiceStyleNotes?: string;
      voiceMode?: 'single' | 'duet';
    };

    const lyrics = (body.lyrics || '').trim();
    if (!lyrics) {
      res.status(400).json({ error: 'Please enter song lyrics first.', code: 'MISSING_LYRICS' });
      return;
    }

    const genre = VALID_GENRES.includes((body.genre || '') as (typeof VALID_GENRES)[number])
      ? (body.genre as string)
      : 'afrobeats';
    const instrumentFocus = body.instrumentFocus || 'auto';
    const requestedBpm =
      typeof body.bpm === 'number' && Number.isFinite(body.bpm)
        ? clamp(Math.round(body.bpm), 55, 185)
        : null;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'You are a world-class music producer and vocal director designing a synchronized beat and vocal performance for a Web Audio DAW. Generate valid MIDI numbers (chords between MIDI 45-79, bass notes between MIDI 28-48), 16-step drum hit indices (0 to 15), and clean expressive vocal script text without section headers like [Verse] or [Chorus] so the AI singer does not speak bracketed labels aloud. You may insert subtle <breath> cues between sections.',
      input: [
        `Song Title: ${(body.title || '').trim() || 'Untitled AI Track'}`,
        `Target Genre: ${genre}`,
        `Requested BPM: ${requestedBpm ? `${requestedBpm} BPM (keep close to this tempo)` : 'Choose ideal BPM for genre and lyrics'}`,
        `Instrument Focus: ${instrumentFocus} (if 'guitar', voice strummed chords with guitar-acoustic/guitar-afro/guitar-clean; if 'piano', voice realistic chords with piano-realistic/piano-gospel/piano-rhodes; if 'auto', pick the strongest match for ${genre})`,
        `Voice Mode: ${body.voiceMode === 'duet' ? 'duet (return both leadVocalScript and adlibVocalScript with energetic hype ad-libs)' : 'single lead vocalist'}`,
        `Extra Vocal Direction: ${(body.voiceStyleNotes || '').trim() || 'Modern studio recording with rhythmic pocket'}`,
        `Lyrics:\n${lyrics}`,
      ].join('\n'),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            genre: { type: 'string' },
            bpm: { type: 'integer' },
            swing: { type: 'number', description: '0.0 to 0.30' },
            keySignature: { type: 'string' },
            leadInstrumentPresetId: {
              type: 'string',
              description:
                'One of piano-realistic, piano-gospel, piano-rhodes, guitar-acoustic, guitar-clean, guitar-afro, synth-pluck',
            },
            bassInstrumentPresetId: {
              type: 'string',
              description:
                'One of 808-trap-sub, 808-distorted, bass-logdrum, bass-reese, bass-fm-slap',
            },
            recommendedVoiceFx: {
              type: 'string',
              description:
                'One of clean, studio-pop, afro-smooth, trap-gloss, gospel-choir, gengetone-hype, radio, dreamy',
            },
            recommendedMaster: {
              type: 'string',
              description:
                'One of balanced, streaming, club-bass, afro-warm, drill-punch, gospel-wide, boombap-tape',
            },
            drumSteps: {
              type: 'object',
              properties: {
                kick: { type: 'array', items: { type: 'integer' } },
                snare: { type: 'array', items: { type: 'integer' } },
                closedHat: { type: 'array', items: { type: 'integer' } },
                openHat: { type: 'array', items: { type: 'integer' } },
                clap: { type: 'array', items: { type: 'integer' } },
                perc: { type: 'array', items: { type: 'integer' } },
                rim: { type: 'array', items: { type: 'integer' } },
                sub808: { type: 'array', items: { type: 'integer' } },
              },
              required: ['kick', 'snare', 'closedHat', 'openHat', 'clap', 'perc', 'rim', 'sub808'],
            },
            chordsLengthBeats: { type: 'integer', description: '8 or 16' },
            chords: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  startBeat: { type: 'number' },
                  durationBeats: { type: 'number' },
                  pitches: { type: 'array', items: { type: 'integer' } },
                  velocity: { type: 'number' },
                  strumStepBeat: { type: 'number' },
                },
                required: ['startBeat', 'durationBeats', 'pitches'],
              },
            },
            bassNotes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  pitch: { type: 'integer' },
                  startBeat: { type: 'number' },
                  durationBeats: { type: 'number' },
                  velocity: { type: 'number' },
                },
                required: ['pitch', 'startBeat', 'durationBeats'],
              },
            },
            leadVocalScript: {
              type: 'string',
              description:
                'Clean singable/performable lyric lines without [Verse]/[Chorus] bracket labels. May include <breath> pauses.',
            },
            adlibVocalScript: {
              type: 'string',
              description:
                'Short hype ad-libs or backing callouts if duet mode is requested, otherwise empty string.',
            },
            vocalStyleDirection: {
              type: 'string',
              description:
                'Short vocal acting style prompt describing tone, cadence, emotion, and musical phrasing.',
            },
            producerNotes: {
              type: 'string',
              description: '1-2 sentence summary of the beat arrangement and vocal production.',
            },
          },
          required: [
            'title',
            'genre',
            'bpm',
            'swing',
            'keySignature',
            'leadInstrumentPresetId',
            'bassInstrumentPresetId',
            'recommendedVoiceFx',
            'recommendedMaster',
            'drumSteps',
            'chordsLengthBeats',
            'chords',
            'bassNotes',
            'leadVocalScript',
            'adlibVocalScript',
            'vocalStyleDirection',
            'producerNotes',
          ],
        },
      },
    });

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text)) as Record<string, unknown>;
    const normalizedGenre = VALID_GENRES.includes(
      (String(parsed.genre || '') as (typeof VALID_GENRES)[number])
    )
      ? String(parsed.genre)
      : genre;

    res.json({
      ...parsed,
      genre: normalizedGenre,
      bpm: requestedBpm ?? clamp(Math.round(Number(parsed.bpm) || 106), 55, 185),
      swing: clamp(Number(parsed.swing) || 0.08, 0, 0.35),
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to arrange song blueprint');
  }
});

app.post('/api/ai/generate-voice', async (req: Request, res: Response) => {
  if (!ensureApiKey(res)) return;

  try {
    const body = req.body as {
      vocalScript?: string;
      adlibVocalScript?: string;
      styleDirection?: string;
      voiceMode?: 'single' | 'duet';
      voiceName?: string;
      duetVoiceName?: string;
      language?: string;
    };

    const vocalScript = (body.vocalScript || '').trim();
    if (!vocalScript) {
      res.status(400).json({ error: 'Vocal script cannot be empty.', code: 'MISSING_VOCAL_SCRIPT' });
      return;
    }

    const voiceName = VALID_VOICES.includes((body.voiceName || '') as (typeof VALID_VOICES)[number])
      ? (body.voiceName as (typeof VALID_VOICES)[number])
      : 'Zephyr';
    const duetVoiceName = VALID_VOICES.includes(
      (body.duetVoiceName || '') as (typeof VALID_VOICES)[number]
    )
      ? (body.duetVoiceName as (typeof VALID_VOICES)[number])
      : 'Puck';
    const styleDirection =
      (body.styleDirection || '').trim() ||
      'Expressive rhythmic modern music vocalist performing with clear diction and groove';
    const adlibText = (body.adlibVocalScript || '').trim();
    const isDuet = body.voiceMode === 'duet' && adlibText.length > 0 && duetVoiceName !== voiceName;
    const language = (body.language || '').trim() || 'en-US';

    const interaction = isDuet
      ? await audioAi.interactions.create({
          model: 'gemini-3.8-flash-tts',
          input: [
            {
              type: 'text',
              text: `Lead: ${vocalScript}`,
              annotations: [
                {
                  type: 'speech_metadata',
                  speaker: 'Lead',
                  style: styleDirection,
                },
              ],
            },
            {
              type: 'text',
              text: `Hype: ${adlibText}`,
              annotations: [
                {
                  type: 'speech_metadata',
                  speaker: 'Hype',
                  style: 'Energetic hype vocalist delivering punchy studio ad-libs in pocket',
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: {
              speakers: [
                { speaker: 'Lead', voice: voiceName },
                { speaker: 'Hype', voice: duetVoiceName },
              ],
            },
          },
          store: false,
        })
      : await audioAi.interactions.create({
          model: 'gemini-3.8-flash-tts',
          input: [
            {
              type: 'text',
              text: vocalScript,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: styleDirection,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language,
                voice: voiceName,
              },
            ],
          },
          store: false,
        });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({
        error: 'Gemini voice synthesis returned no audio clip. Please try shortening or adjusting your lyrics.',
        code: 'EMPTY_AUDIO_OUTPUT',
      });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voiceName,
      duetVoiceName: isDuet ? duetVoiceName : undefined,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to synthesize AI voice');
  }
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sonora Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
