// src/addon.js
// Shared Stremio-protocol handler. Uses only the standard Fetch API
// (Request/Response/fetch), so the same code runs in Node (server.js),
// Cloudflare Workers (worker.js), and Deno. No storage: all settings
// travel in the install URL (/:config/manifest.json), so the addon is
// stateless and free to host.

import {
  validateConfig, encodeConfig, decodeConfig,
  transformSubtitleText, contentTypeFor,
} from './core.js';
import { getManifest } from './manifest.js';
import { getConfigureHtml } from './configure.js';
import { DEMO_SRT, DEMO_LANG } from './demo.js';

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
  });
const html = (body) =>
  new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
  });

// In-memory cache for transformed subtitle files (per instance).
const cache = new Map();
const MAX_CACHE = 300;
function cacheGet(key) {
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); }
  return hit;
}
function cacheSet(key, value) {
  cache.set(key, value);
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
}

async function fetchText(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Nuvio-Subtitle-Styler/1.0' } });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength > 2_000_000) return null; // 2 MB cap
    const charset = (res.headers.get('content-type') || '').match(/charset=([\w-]+)/i)?.[1] || 'utf-8';
    try { return new TextDecoder(charset).decode(buf); }
    catch { return new TextDecoder('utf-8').decode(buf); }
  } catch { return null; }
  finally { clearTimeout(timer); }
}

function encodeToken(payload) {
  const jsonStr = JSON.stringify(payload);
  let b64;
  if (typeof btoa === 'function') b64 = btoa(unescape(encodeURIComponent(jsonStr)));
  else b64 = Buffer.from(jsonStr, 'utf8').toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decodeToken(token) {
  try {
    let b64 = String(token).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const jsonStr = typeof atob === 'function'
      ? decodeURIComponent(escape(atob(b64)))
      : Buffer.from(b64, 'base64').toString('utf8');
    return JSON.parse(jsonStr);
  } catch { return null; }
}

// Used when the install link has no settings, so a plain
// https://<host>/manifest.json install works with zero setup.
export const DEFAULT_UPSTREAM = ['https://opensubtitles-v3.strem.io/manifest.json'];

async function subtitlesResponse(type, id, extra, cfg, prefix, origin) {
  const results = [];
  // Built-in demo (Big Buck Bunny) so the addon is testable immediately.
  if (id === 'tt1254207') {
    results.push({
      id: 'demo',
      url: `${origin}${prefix}/sub/demo`,
      lang: DEMO_LANG,
      label: 'Demo (test) — Styler',
    });
  }
  // Proxy + restyle subtitles from upstream subtitle addons.
  const upstreams = cfg.upstream.length ? cfg.upstream : DEFAULT_UPSTREAM;
  // Nuvio/Stremio send extra info (videoHash, videoSize, filename) as a
  // 4th path segment; pass it on so upstream can match the exact file.
  const extraPart = extra ? `/${extra}` : '';
  const lists = await Promise.all(upstreams.map(async (upstream) => {
    const base = upstream.replace(/\/manifest\.json$/i, '').replace(/\/$/, '');
    const listUrl = `${base}/subtitles/${encodeURIComponent(type)}/${encodeURIComponent(id)}${extraPart}.json`;
    let text = await fetchText(listUrl, 8000);
    if (!text && extraPart) {
      text = await fetchText(`${base}/subtitles/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`, 6000);
    }
    if (!text) return [];
    try { return JSON.parse(text).subtitles || []; } catch { return []; }
  }));
  let n = 0;
  for (const list of lists) {
    for (const s of list) {
      if (!s || !s.url) continue;
      const lang = String(s.lang || 'und').toLowerCase();
      if (cfg.langs.length && !cfg.langs.includes(lang)) continue;
      const token = encodeToken({ url: s.url, lang });
      n += 1;
      results.push({
        id: `styler-${lang}-${n}`,
        url: `${origin}${prefix}/sub/${token}`,
        lang,
        label: `Styler · ${lang}`,
      });
    }
  }
  return json({ subtitles: results });
}

async function subtitleFileResponse(token, cfg) {
  if (token === 'demo') {
    const out = transformSubtitleText(DEMO_SRT, cfg);
    return new Response(out.text, {
      status: 200,
      headers: {
        'Content-Type': contentTypeFor(out.format),
        'Content-Disposition': `inline; filename="demo.${out.format}"`,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }
  const payload = decodeToken(token);
  if (!payload || !payload.url || !/^https?:\/\//i.test(payload.url)) {
    return json({ error: 'Invalid subtitle link' }, 400);
  }
  const key = `${token}:${encodeConfig(cfg)}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  const source = await fetchText(payload.url, 10000);
  if (source === null) return json({ error: 'Could not download subtitle file' }, 502);
  const out = transformSubtitleText(source, cfg);
  const res = new Response(out.text, {
    status: 200,
    headers: {
      'Content-Type': contentTypeFor(out.format),
      'Content-Disposition': `inline; filename="subtitle-${payload.lang}.${out.format}"`,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=86400',
    },
  });
  cacheSet(key, res.clone());
  return res;
}

async function previewResponse(request) {
  let text = '';
  let cfg = validateConfig({});
  if (request.method === 'POST') {
    try {
      const body = await request.json();
      text = String(body.text || '');
      cfg = validateConfig(body.config || {});
    } catch { return json({ error: 'Invalid JSON body' }, 400); }
  } else {
    const u = new URL(request.url);
    text = u.searchParams.get('text') || '';
    const c = u.searchParams.get('config');
    if (c) cfg = decodeConfig(c);
  }
  if (!text) return json({ error: 'Provide ?text=... or POST {"text": "..."}' }, 400);
  // Plain text (no timings) is treated as a single demo cue.
  const input = text.includes('-->') ? text : `1\n00:00:01,000 --> 00:00:04,000\n${text}\n`;
  const out = transformSubtitleText(input, cfg);
  return json({ before: text, after: out.text, format: out.format });
}

function safeDecode(v) {
  try { return decodeURIComponent(v); } catch { return v; }
}

export async function handleRequest(request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const segments = url.pathname.split('/').filter(Boolean);

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    });
  }

  // Optional config prefix: /:config/<route>
  let cfg = validateConfig({});
  let prefix = '';
  let rest = segments;
  const known = ['manifest.json', 'subtitles', 'sub', 'configure', 'preview'];
  if (segments.length >= 2 && known.includes(segments[1])) {
    cfg = decodeConfig(segments[0]);
    prefix = '/' + segments[0];
    rest = segments.slice(1);
  }

  if (rest.length === 0) {
    return html(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nuvio Subtitle Styler</title>
<body style="font-family:system-ui;background:#0f1115;color:#e8eaf0;max-width:640px;margin:0 auto;padding:24px">
<h1>🎬 Nuvio Subtitle Styler</h1>
<p>Custom subtitle fonts for Nuvio TV + smart line fixing for TV and phone.</p>
<p><a style="color:#9fd0ff" href="/configure">Open settings →</a></p>
<p style="color:#9aa3b2;font-size:13px">Install: copy your link from the settings page, then in Nuvio go to Settings → Content &amp; Discovery → Addons → Add by URL.</p>
</body>`);
  }

  if (rest[0] === 'health') return json({ ok: true, addon: 'nuvio-subtitle-styler', version: '1.0.0' });
  if (rest[0] === 'configure') return html(getConfigureHtml(cfg, origin));
  if (rest[0] === 'manifest.json') return json(getManifest(cfg));
  if (rest[0] === 'preview') return previewResponse(request);
  if (rest[0] === 'subtitles' && (rest.length === 3 || rest.length === 4)) {
    // /subtitles/:type/:id.json  or  /subtitles/:type/:id/:extra.json
    const rawId = rest.length === 3 ? rest[2].replace(/\.json$/i, '') : rest[2];
    const extra = rest.length === 4 ? rest[3].replace(/\.json$/i, '') : '';
    const id = safeDecode(rawId);
    return subtitlesResponse(rest[1], id, extra, cfg, prefix, origin);
  }
  if (rest[0] === 'sub' && rest.length === 2) {
    return subtitleFileResponse(rest[1], cfg);
  }
  return json({ error: 'Not found' }, 404);
}
