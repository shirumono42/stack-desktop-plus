// Run with Node 22.15+: node --test --test-isolation=none scripts/tests/webAudio.test.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, test } from 'node:test';

const location = new URL('https://stack.example.ts.net/');
globalThis.window = {
  location,
  navigator: { userAgent: 'Desktop' },
  localStorage: { getItem: () => null, setItem: () => {} },
};
// Production TypeScript uses Vite's extensionless relative imports.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith('.ts') && specifier.startsWith('.') && !specifier.endsWith('.ts')) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});
const { fetchAudioPreview, sampleAudioUrl, useWebAudioQuality } = await import('../../src/services/audio/webAudio.ts');
const { resolveWebAudioQuality } = await import('../../src/services/audio/webAudioPolicy.ts');
const { BufferCache } = await import('../../src/services/audio/bufferCache.ts');
hooks.deregister();
const nativeFetch = globalThis.fetch;
beforeEach(() => {
  globalThis.fetch = nativeFetch;
  useWebAudioQuality.getState().setQuality('auto');
});

const auto = (hostname, overrides) => resolveWebAudioQuality('auto', {
  hostname, mobile: false, saveData: false, ...overrides,
});

test('Auto preserves LAN desktop and selects saving for mobile, Save-Data and Tailscale', () => {
  for (const host of ['localhost', '127.0.0.1', '192.168.1.23', 'stack.lan', '100.63.1.2', '100.128.1.2']) {
    assert.equal(auto(host), 'original');
  }
  for (const host of ['stack.name.ts.net', '100.64.1.3', '100.127.1.3', '[fd7a:115c:a1e0::1]']) {
    assert.equal(auto(host), 'data-saver');
  }
  assert.equal(auto('stack.lan', { mobile: true }), 'data-saver');
  assert.equal(auto('stack.lan', { saveData: true }), 'data-saver');
  assert.equal(resolveWebAudioQuality('original', { hostname: 'stack.name.ts.net', mobile: true, saveData: true }), 'original');
});

test('Sample URL preserves the path and sets quality only for Data Saver', () => {
  const path = 'C:\\楽器 & ???.wav';
  const saver = new URL(sampleAudioUrl(path), location);
  assert.equal(saver.searchParams.get('path'), path);
  assert.equal(saver.searchParams.get('quality'), 'data-saver');
  useWebAudioQuality.getState().setQuality('original');
  const original = new URL(sampleAudioUrl(path), location);
  assert.equal(original.searchParams.get('path'), path);
  assert.equal(original.searchParams.has('quality'), false);
});

test('Preview fetch deduplicates both playback callers and never retries originals', async () => {
  const url = sampleAudioUrl('/samples/stem.wav');
  const calls = [];
  globalThis.fetch = async (target) => {
    calls.push(target);
    return new Response('Data Saver needs FFmpeg on the Stack host.', { status: 503 });
  };
  const decode = fetchAudioPreview(url);
  const element = fetchAudioPreview(url);
  assert.strictEqual(decode, element);
  await assert.rejects(decode, /needs FFmpeg/);
  assert.deepEqual(calls, [url]);
  globalThis.fetch = async () => new Response('original', { headers: { 'content-type': 'audio/wav' } });
  await assert.rejects(fetchAudioPreview(url), /did not return a Data Saver preview/);
  globalThis.fetch = async () => new Response('compressed', { headers: { 'content-type': 'audio/mp4' } });
  assert.equal(await (await fetchAudioPreview(url)).text(), 'compressed');
});

test('BufferCache does not prefetch and switches representation when toggled', async () => {
  const path = '/samples/stem.wav';
  const calls = [];
  globalThis.OfflineAudioContext = class {
    async decodeAudioData(data) {
      return { length: data.byteLength, numberOfChannels: 1, duration: 1 };
    }
  };
  globalThis.fetch = async (target) => {
    calls.push(target);
    const saver = target.includes('quality=data-saver');
    return new Response(saver ? 'compressed' : 'orig', { headers: { 'content-type': saver ? 'audio/mp4' : 'audio/wav' } });
  };
  const cache = new BufferCache();
  cache.prefetch(path);
  await Promise.resolve();
  assert.equal(calls.length, 0);
  const compressed = await cache.ensure(path);
  useWebAudioQuality.getState().setQuality('original');
  assert.equal(cache.has(path), false);
  const original = await cache.ensure(path);
  assert.notStrictEqual(compressed, original);
  assert.deepEqual(calls.map((url) => new URL(url, location).searchParams.get('quality')), ['data-saver', null]);
});
