import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeWaveformPeaks, encodeAudioBufferToWav } from './OfflineRenderer';

function makeAudioBuffer(channels: Float32Array[], sampleRate = 44100): AudioBuffer {
  return {
    length: channels[0]?.length ?? 0,
    numberOfChannels: channels.length,
    sampleRate,
    getChannelData: (channel: number) => channels[channel],
  } as unknown as AudioBuffer;
}

test('waveform peaks include samples in the final partial bucket', () => {
  const buffer = makeAudioBuffer([Float32Array.from([0, 0, 0, 0, 0.9])]);

  assert.deepEqual(computeWaveformPeaks(buffer, 2), [0, 0.9]);
});

test('WAV encoding clamps and interleaves stereo samples', async () => {
  const buffer = makeAudioBuffer([
    Float32Array.from([-1.2, 0.5]),
    Float32Array.from([1.2, -0.5]),
  ]);

  const wav = encodeAudioBufferToWav(buffer);
  const view = new DataView(await wav.arrayBuffer());

  assert.equal(wav.type, 'audio/wav');
  assert.equal(view.getUint16(22, true), 2);
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => view.getInt16(44 + i * 2, true)),
    [-32768, 32767, 16383, -16384]
  );
});
