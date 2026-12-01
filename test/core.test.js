import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateConfig, encodeConfig, decodeConfig,
  parseSrt, parseVtt, parseAss,
  rewrapText, transformCues, transformSubtitleText,
  assAlignment, assColor,
} from '../src/core.js';
import { handleRequest } from '../src/addon.js';

test('rewrap joins 3 short lines into 1 (the headline fix)', () => {
  const out = rewrapText('Hello\nthere,\nfriend.', { maxChars: 42, maxLines: 2 });
  assert.equal(out, 'Hello there, friend.');
});

test('rewrap splits long lines into balanced lines', () => {
  const out = rewrapText('I have been looking for this place for a very long time.', {
    maxChars: 20, maxLines: 3, balance: true,
  });
  const lines = out.split('\n');
  assert.ok(lines.length >= 2 && lines.length <= 3, `got ${lines.length} lines: ${out}`);
  for (const l of lines) assert.ok(l.length <= 20, `line too long: ${l}`);
  // Balanced: first and last lines should be similar length (no orphan).
  assert.ok(Math.abs(lines[0].length - lines[lines.length - 1].length) <= 8);
});

test('rewrap keeps speaker label on its own line', () => {
  const out = rewrapText('JOHN: Run! It is right behind you!', { maxChars: 42, maxLines: 2 });
  assert.ok(out.startsWith('JOHN:\n'), out);
});

test('rewrap respects maxLines=1', () => {
  const out = rewrapText('This is a fairly long sentence that would normally wrap.', {
    maxChars: 10, maxLines: 1,
  });
  assert.equal(out.split('\n').length, 1);
});

test('parse SRT / VTT / ASS', () => {
  const srt = parseSrt('1\n00:00:01,000 --> 00:00:03,000\nHello\n\n2\n00:00:04,000 --> 00:00:05,000\nWorld\n');
  assert.equal(srt.length, 2);
  assert.equal(srt[0].startMs, 1000);
  const vtt = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:03.000 line:90%\nHello\n');
  assert.equal(vtt.length, 1);
  assert.equal(vtt[0].text, 'Hello');
  const ass = parseAss('[Script Info]\nTitle: x\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,Hello\\Nworld\n');
  assert.equal(ass.length, 1);
  assert.equal(ass[0].text, 'Hello\nworld');
});

test('transform applies offset, min duration, ad strip, dedupe', () => {
  const cues = [
    { startMs: 1000, endMs: 1100, text: 'Hi' },
    { startMs: 2000, endMs: 4000, text: 'Hi' },
    { startMs: 5000, endMs: 7000, text: '[Downloaded by ExampleSubs]' },
    { startMs: 8000, endMs: 10000, text: 'Real line' },
  ];
  const out = transformCues(cues, validateConfig({ offsetMs: 500, minDurMs: 800 }));
  assert.equal(out[0].startMs, 1500);
  assert.ok(out[0].endMs - out[0].startMs >= 800);
  assert.ok(!out.some((c) => c.text.includes('Downloaded')));
});

test('ASS output contains font, alignment and colors', () => {
  const cfg = validateConfig({ format: 'ass', fontName: 'Verdana', fontSize: 60, alignH: 'left', alignV: 'top', primaryColor: '#FF0000' });
  const { text, format } = transformSubtitleText('1\n00:00:01,000 --> 00:00:03,000\nHello world\n', cfg);
  assert.equal(format, 'ass');
  assert.ok(text.includes('Verdana'));
  assert.ok(text.includes('60'));
  assert.ok(text.includes('Style: Default'));
  assert.equal(assAlignment(cfg), 7); // top-left numpad
  assert.ok(assColor('#FF0000', 100).includes('0000FF')); // BGR order
});

test('VTT output has cue settings; SRT is plain', () => {
  const vtt = transformSubtitleText('1\n00:00:01,000 --> 00:00:03,000\nHello\n', validateConfig({ format: 'vtt', alignH: 'right', alignV: 'top' }));
  assert.ok(vtt.text.startsWith('WEBVTT'));
  assert.ok(vtt.text.includes('align:end'));
  const srt = transformSubtitleText('1\n00:00:01,000 --> 00:00:03,000\nHello\n', validateConfig({ format: 'srt' }));
  assert.ok(srt.text.includes('00:00:01,000 --> 00:00:03,000'));
});

test('config encode/decode round-trips and clamps bad values', () => {
  const cfg = validateConfig({ maxChars: 9999, fontName: 'Verdana', alignH: 'sideways', upstream: ['https://x.example/manifest.json', 'notaurl'] });
  assert.equal(cfg.maxChars, 120);
  assert.equal(cfg.alignH, 'center');
  assert.equal(cfg.upstream.length, 1);
  const round = decodeConfig(encodeConfig(cfg));
  assert.equal(round.fontName, 'Verdana');
  assert.equal(round.maxChars, 120);
});

test('HTTP: manifest, configure, demo subtitles, preview', async () => {
  const base = 'http://localhost:7000';
  const manifest = await handleRequest(new Request(`${base}/manifest.json`));
  assert.equal(manifest.status, 200);
  const m = await manifest.json();
  assert.equal(m.id, 'org.anpark.nuvio-subtitle-styler');
  assert.ok(m.resources.some((r) => r.name === 'subtitles'));

  const conf = await handleRequest(new Request(`${base}/configure`));
  assert.equal(conf.status, 200);
  assert.ok((await conf.text()).includes('Step 1'));

  const list = await handleRequest(new Request(`${base}/subtitles/movie/tt1254207.json`));
  const listJson = await list.json();
  assert.ok(listJson.subtitles.some((s) => s.id === 'demo'));

  const demo = await handleRequest(new Request(`${base}/sub/demo`));
  assert.equal(demo.status, 200);
  const demoText = await demo.text();
  assert.ok(demoText.includes('Hello there, friend.'), 'demo should be rewrapped to 1 line');
  assert.ok(!demoText.includes('Downloaded by'), 'ad cue should be stripped');

  const preview = await handleRequest(new Request(`${base}/preview?text=${encodeURIComponent('Hello\nthere,\nfriend.')}`));
  const previewJson = await preview.json();
  assert.ok(previewJson.after.includes('Hello there, friend.'));

  const health = await handleRequest(new Request(`${base}/health`));
  assert.equal((await health.json()).ok, true);
});

test('HTTP: Nuvio-style request with extra args + default OpenSubtitles upstream', async () => {
  const realFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url) => {
    seen.push(String(url));
    if (String(url).includes('/subtitles/')) {
      return new Response(JSON.stringify({ subtitles: [{ id: '1', url: 'https://subs.example/a.srt', lang: 'eng' }] }), { headers: { 'content-type': 'application/json' } });
    }
    return new Response('1\n00:00:01,000 --> 00:00:03,000\nHello\nthere,\nfriend.\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  };
  try {
    // Exactly how Nuvio TV builds the URL (SubtitleRepositoryImpl.kt).
    const res = await handleRequest(new Request('https://x.workers.dev/subtitles/series/tt0903747%3A1%3A2/videoHash=abc&videoSize=123&filename=Show.S01E02.mkv.json'));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.subtitles.length, 1);
    assert.ok(seen[0].startsWith('https://opensubtitles-v3.strem.io/subtitles/series/tt0903747%3A1%3A2/videoHash=abc'), seen[0]);
    const file = await handleRequest(new Request(body.subtitles[0].url));
    const text = await file.text();
    assert.ok(text.includes('Hello there, friend.'), text);
    assert.ok(text.includes('-->'), 'default output is SRT');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('SRT gets {\\an} tag for non-default alignment', async () => {
  const { text } = transformSubtitleText('1\n00:00:01,000 --> 00:00:03,000\nHi\n', validateConfig({ alignH: 'left' }));
  assert.ok(text.includes('{\\an1}Hi'), text);
});
