// src/core.js
// Pure subtitle logic: parse SRT / WebVTT / ASS, smart-rewrap lines,
// apply alignment + font + color + timing settings, and render output.
// No imports, no Node/Worker-specific APIs — runs in Node, Cloudflare
// Workers, Deno, and browsers (the /configure page reuses a small copy
// of the rewrap logic for its live preview).

export const DEFAULT_CONFIG = {
  // Output format. Default 'srt': Nuvio's own Settings → Subtitles
  // (font, size, colors, outline) keep applying, and this addon only fixes
  // line breaks + alignment. 'ass' bakes our font/colors into the file
  // (Nuvio TV ignores ASS styling unless "customize ASS" is on).
  // 'vtt' = alignment via cue settings.
  format: 'srt',
  // Device preset hint used by the /configure page only.
  device: 'tv', // 'tv' | 'mobile'

  // --- Smart rewrap: the "3 lines that fit in 1" fix ---
  maxChars: 42, // max characters per line (20–84 typical)
  maxWords: 0, // max words per line, 0 = off
  maxLines: 2, // max lines per cue (1–3)
  balance: true, // balance line lengths instead of greedy fill
  respectBreaks: false, // false = join original lines first (the fix)
  keepSpeaker: true, // keep "NAME:" labels on their own line
  breakLongWords: false, // split words longer than maxChars mid-word

  // --- Alignment ---
  alignH: 'center', // 'left' | 'center' | 'right'
  alignV: 'bottom', // 'bottom' | 'middle' | 'top'

  // --- Font & colors (ASS output) — the TV custom-font feature ---
  // fontName must match a font installed on the TV. Nuvio TV has no
  // built-in font picker, so this addon bakes the font name into ASS
  // subtitles. Install the font file on the TV first (see
  // docs/FONT-GUIDE-TV.md), then type its exact name here. If the TV
  // player ignores ASS styling, fall back to 'vtt'/'srt' and use the
  // player's own font setting. Phones already have a font feature, so
  // there the addon defaults to 'srt' and leaves fonts alone.
  fontName: 'Arial',
  fontSize: 56, // ASS points (PlayRes 1280x720) — large for 10-foot TV UI
  bold: false,
  italic: false,
  underline: false,
  primaryColor: '#FFFFFF',
  outlineColor: '#000000',
  outlineWidth: 2, // 0–4
  shadow: 1, // 0–4
  backColor: '#000000',
  backOpacity: 0, // 0 = no box, 1–100 = opaque box (% opaque)

  // --- Timing ---
  offsetMs: 0, // shift all cues, -5000..+5000
  minDurMs: 800, // shortest cue
  maxDurMs: 8000, // longest cue
  mergeGapMs: 0, // merge cues closer than this (0 = off)
  cpsFix: false, // extend cues that are too fast to read
  cpsMax: 25, // max characters per second

  // --- Cleanup ---
  stripAds: true, // drop "[downloaded by ...]" style credit cues
  dedupe: true, // drop consecutive duplicate cues

  // --- Sources ---
  upstream: [], // subtitle addon manifest URLs to proxy + restyle
  langs: [], // preferred languages (ISO 639-2/B or 639-1), [] = all
};

const clampInt = (v, min, max, dflt) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
};
const clampNum = (v, min, max, dflt) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
};
const isHexColor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());

/** Keep only known keys, coerce types, clamp ranges. Never throws. */
export function validateConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cfg = { ...DEFAULT_CONFIG };

  if (['ass', 'vtt', 'srt'].includes(src.format)) cfg.format = src.format;
  if (['mobile', 'tv'].includes(src.device)) cfg.device = src.device;

  cfg.maxChars = clampInt(src.maxChars, 10, 120, DEFAULT_CONFIG.maxChars);
  cfg.maxWords = clampInt(src.maxWords, 0, 30, DEFAULT_CONFIG.maxWords);
  cfg.maxLines = clampInt(src.maxLines, 1, 4, DEFAULT_CONFIG.maxLines);
  cfg.balance = src.balance === undefined ? DEFAULT_CONFIG.balance : !!src.balance;
  cfg.respectBreaks = !!src.respectBreaks;
  cfg.keepSpeaker = src.keepSpeaker === undefined ? DEFAULT_CONFIG.keepSpeaker : !!src.keepSpeaker;
  cfg.breakLongWords = !!src.breakLongWords;

  if (['left', 'center', 'right'].includes(src.alignH)) cfg.alignH = src.alignH;
  if (['bottom', 'middle', 'top'].includes(src.alignV)) cfg.alignV = src.alignV;

  if (typeof src.fontName === 'string') {
    const name = src.fontName.replace(/[{}\n\r<>]/g, '').trim().slice(0, 60);
    if (name) cfg.fontName = name;
  }
  cfg.fontSize = clampInt(src.fontSize, 12, 96, DEFAULT_CONFIG.fontSize);
  cfg.bold = !!src.bold;
  cfg.italic = !!src.italic;
  cfg.underline = !!src.underline;
  if (isHexColor(src.primaryColor)) cfg.primaryColor = src.primaryColor.toUpperCase();
  if (isHexColor(src.outlineColor)) cfg.outlineColor = src.outlineColor.toUpperCase();
  if (isHexColor(src.backColor)) cfg.backColor = src.backColor.toUpperCase();
  cfg.outlineWidth = clampNum(src.outlineWidth, 0, 4, DEFAULT_CONFIG.outlineWidth);
  cfg.shadow = clampNum(src.shadow, 0, 4, DEFAULT_CONFIG.shadow);
  cfg.backOpacity = clampInt(src.backOpacity, 0, 100, DEFAULT_CONFIG.backOpacity);

  cfg.offsetMs = clampInt(src.offsetMs, -10000, 10000, DEFAULT_CONFIG.offsetMs);
  cfg.minDurMs = clampInt(src.minDurMs, 100, 5000, DEFAULT_CONFIG.minDurMs);
  cfg.maxDurMs = clampInt(src.maxDurMs, 1000, 30000, DEFAULT_CONFIG.maxDurMs);
  if (cfg.maxDurMs < cfg.minDurMs) cfg.maxDurMs = cfg.minDurMs;
  cfg.mergeGapMs = clampInt(src.mergeGapMs, 0, 2000, DEFAULT_CONFIG.mergeGapMs);
  cfg.cpsFix = !!src.cpsFix;
  cfg.cpsMax = clampNum(src.cpsMax, 10, 60, DEFAULT_CONFIG.cpsMax);

  cfg.stripAds = src.stripAds === undefined ? DEFAULT_CONFIG.stripAds : !!src.stripAds;
  cfg.dedupe = src.dedupe === undefined ? DEFAULT_CONFIG.dedupe : !!src.dedupe;

  const cleanUrls = (list) =>
    (Array.isArray(list) ? list : [])
      .map((u) => String(u || '').trim())
      .filter((u) => /^https?:\/\/.+/i.test(u) && u.length <= 500)
      .slice(0, 5);
  cfg.upstream = cleanUrls(src.upstream);
  cfg.langs = (Array.isArray(src.langs) ? src.langs : [])
    .map((l) => String(l || '').trim().toLowerCase())
    .filter((l) => /^[a-z]{2,3}$/.test(l))
    .slice(0, 10);

  return cfg;
}

/** Encode only non-default values so install URLs stay short. */
export function encodeConfig(cfg) {
  const clean = validateConfig(cfg);
  const diff = {};
  for (const k of Object.keys(DEFAULT_CONFIG)) {
    if (JSON.stringify(clean[k]) !== JSON.stringify(DEFAULT_CONFIG[k])) diff[k] = clean[k];
  }
  const json = JSON.stringify(diff);
  let b64 = '';
  if (typeof btoa === 'function') {
    b64 = btoa(unescape(encodeURIComponent(json)));
  } else {
    // Node / Workers fallback without Buffer dependency in shared code:
    // Buffer exists in Node; Workers have btoa. Keep both paths.
    b64 = Buffer.from(json, 'utf8').toString('base64');
  }
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeConfig(str) {
  try {
    let b64 = String(str || '').trim().replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    let json;
    if (typeof atob === 'function') {
      json = decodeURIComponent(escape(atob(b64)));
    } else {
      json = Buffer.from(b64, 'base64').toString('utf8');
    }
    return validateConfig(JSON.parse(json));
  } catch {
    return validateConfig({});
  }
}

// ---------------------------------------------------------------------------
// Time helpers
// ---------------------------------------------------------------------------

export function parseTime(str) {
  const m = String(str || '').trim().match(/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/);
  if (!m) return 0;
  const h = Number(m[1] || 0);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number((m[4] || '0').padEnd(3, '0'));
  return ((h * 60 + min) * 60 + sec) * 1000 + ms;
}

const pad = (n, w) => String(n).padStart(w, '0');
export function formatSrtTime(ms) {
  ms = Math.max(0, Math.round(ms));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)},${pad(r, 3)}`;
}
export function formatVttTime(ms) {
  return formatSrtTime(ms).replace(',', '.');
}
export function formatAssTime(ms) {
  ms = Math.max(0, Math.round(ms));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const cs = Math.floor((ms % 1000) / 10);
  return `${h}:${pad(m, 2)}:${pad(s, 2)}.${pad(cs, 2)}`;
}

// ---------------------------------------------------------------------------
// Parsing (SRT / WebVTT / ASS -> [{startMs, endMs, text}])
// ---------------------------------------------------------------------------

const TIMING_RE = /(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})/;

export function parseSrt(text) {
  const cues = [];
  const blocks = String(text || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split('\n');
    const idx = lines.findIndex((l) => TIMING_RE.test(l));
    if (idx === -1) continue;
    const m = lines[idx].match(TIMING_RE);
    const body = lines.slice(idx + 1).join('\n').trim();
    if (!body) continue;
    cues.push({ startMs: parseTime(m[1]), endMs: parseTime(m[2]), text: body });
  }
  return cues;
}

export function parseVtt(text) {
  const cues = [];
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  // Skip WEBVTT header + optional header metadata line.
  if (lines[0] && lines[0].startsWith('WEBVTT')) i = 1;
  while (i < lines.length) {
    // Skip blank lines and NOTE blocks.
    if (!lines[i].trim()) { i++; continue; }
    if (lines[i].startsWith('NOTE')) {
      while (i < lines.length && lines[i].trim()) i++;
      continue;
    }
    // Optional cue identifier line (no -->).
    if (!TIMING_RE.test(lines[i])) i++;
    if (i >= lines.length) break;
    const m = lines[i].match(TIMING_RE);
    if (!m) { i++; continue; }
    i++;
    const body = [];
    while (i < lines.length && lines[i].trim()) { body.push(lines[i]); i++; }
    const joined = body.join('\n').trim();
    if (joined) cues.push({ startMs: parseTime(m[1]), endMs: parseTime(m[2]), text: joined });
  }
  return cues;
}

export function parseAss(text) {
  const cues = [];
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  let startCol = 1, endCol = 2, textCol = 9;
  for (const line of lines) {
    if (line.startsWith('Format:') && line.includes('Start')) {
      const cols = line.slice('Format:'.length).split(',').map((c) => c.trim());
      startCol = Math.max(0, cols.indexOf('Start'));
      endCol = Math.max(0, cols.indexOf('End'));
      textCol = Math.max(0, cols.indexOf('Text'));
      continue;
    }
    if (!line.startsWith('Dialogue:')) continue;
    const parts = line.slice('Dialogue:'.length).split(',');
    if (parts.length <= Math.max(startCol, endCol, textCol)) continue;
    const startMs = parseTime(parts[startCol].trim());
    const endMs = parseTime(parts[endCol].trim());
    let body = parts.slice(textCol).join(',');
    body = body.replace(/\\N/g, '\n').replace(/\{[^}]*\}/g, '').trim();
    if (body) cues.push({ startMs, endMs, text: body });
  }
  return cues;
}

export function detectFormat(text) {
  const t = String(text || '').trimStart();
  if (t.startsWith('WEBVTT')) return 'vtt';
  if (t.includes('[Script Info]') || t.includes('[V4+ Styles]') || t.includes('[Events]')) return 'ass';
  return 'srt';
}

export function parseSubtitles(text) {
  const fmt = detectFormat(text);
  if (fmt === 'vtt') return parseVtt(text);
  if (fmt === 'ass') return parseAss(text);
  return parseSrt(text);
}

// ---------------------------------------------------------------------------
// Smart rewrap — the headline feature.
// Joins badly-broken lines ("Hello" / "there," / "friend.") into one line
// when they fit, and splits long lines into balanced lines otherwise.
// ---------------------------------------------------------------------------

function splitBalanced(text, maxChars, maxWords, maxLines, balance, breakLong) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const total = text.length;
  let n = Math.ceil(total / maxChars);
  if (maxWords > 0) n = Math.max(n, Math.ceil(words.length / maxWords));
  n = Math.min(Math.max(n, 1), maxLines);
  if (n === 1) {
    return breakLong ? hardSplit(text, maxChars) : [text];
  }
  const lines = [];
  let cur = '';
  const target = total / n;
  for (const w of words) {
    if (!cur) { cur = w; continue; }
    const joined = cur + ' ' + w;
    const shouldBreak = balance
      ? cur.length >= target && lines.length < n - 1
      : joined.length > maxChars && lines.length < n - 1;
    if (shouldBreak) { lines.push(cur); cur = w; }
    else cur = joined;
  }
  if (cur) lines.push(cur);
  // Safety: never exceed maxLines; merge overflow into the last line.
  while (lines.length > maxLines) {
    const last = lines.pop();
    lines[lines.length - 1] += ' ' + last;
  }
  if (breakLong) return lines.flatMap((l) => (l.length > maxChars ? hardSplit(l, maxChars) : [l]));
  return lines;
}

function hardSplit(text, maxChars) {
  const out = [];
  let rest = text;
  while (rest.length > maxChars) {
    let cut = rest.lastIndexOf(' ', maxChars);
    if (cut <= 0) cut = maxChars; // single very long word: split mid-word
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export function rewrapText(text, opts = {}) {
  const maxChars = clampInt(opts.maxChars, 10, 120, 42);
  const maxWords = clampInt(opts.maxWords, 0, 30, 0);
  const maxLines = clampInt(opts.maxLines, 1, 4, 2);
  const balance = opts.balance !== false;
  const respectBreaks = !!opts.respectBreaks;
  const keepSpeaker = opts.keepSpeaker !== false;
  const breakLong = !!opts.breakLongWords;

  let raw = String(text ?? '').replace(/\r\n?/g, '\n');
  // Strip simple formatting tags (<i>, <b>, <font ...>) — styling comes
  // from the user's settings, not the source file.
  raw = raw.replace(/<\/?[a-zA-Z][^>]*>/g, '');

  let prefix = '';
  if (keepSpeaker) {
    const m = raw.match(/^\s*([A-Z][A-Z0-9 .'\-]{1,24}:)\s*/);
    if (m) { prefix = m[1]; raw = raw.slice(m[0].length); }
  }

  let lines;
  if (respectBreaks) {
    const parts = raw.split('\n').map((s) => s.trim()).filter(Boolean);
    lines = [];
    let cur = '';
    for (const p of parts) {
      if (!cur) { cur = p; continue; }
      const joined = cur + ' ' + p;
      const wordsOk = maxWords === 0 || joined.split(/\s+/).length <= maxWords;
      if (joined.length <= maxChars && wordsOk) cur = joined;
      else { lines.push(cur); cur = p; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines = splitBalanced(parts.join(' '), maxChars, maxWords, maxLines, balance, breakLong);
    }
  } else {
    const joined = raw.split('\n').map((s) => s.trim()).filter(Boolean).join(' ');
    lines = splitBalanced(joined, maxChars, maxWords, maxLines, balance, breakLong);
  }

  if (prefix) {
    if (maxLines <= 1 || lines.length === 0) lines = [prefix + (lines[0] ? ' ' + lines[0] : '')];
    else lines = [prefix, ...lines];
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Cue transforms: timing, cleanup, rewrap
// ---------------------------------------------------------------------------

const AD_RE = /(\[.*(download|synced|subtitle|advert|www\.|\.com|\.net|\.org).*?\])|^(synced|subtitles?\s+by|downloaded\s+by|advertisement)/i;

export function transformCues(cues, cfg) {
  const c = validateConfig(cfg);
  let out = (cues || []).map((cue) => ({
    startMs: cue.startMs + c.offsetMs,
    endMs: cue.endMs + c.offsetMs,
    text: String(cue.text || ''),
  }));

  out = out.map((cue) => {
    if (cue.endMs <= cue.startMs) cue.endMs = cue.startMs + c.minDurMs;
    let dur = cue.endMs - cue.startMs;
    if (dur < c.minDurMs) cue.endMs = cue.startMs + c.minDurMs;
    if (dur > c.maxDurMs) cue.endMs = cue.startMs + c.maxDurMs;
    return cue;
  });
  out.sort((a, b) => a.startMs - b.startMs);

  if (c.dedupe) {
    out = out.filter((cue, i) => i === 0 || cue.text.trim() !== out[i - 1].text.trim());
  }
  if (c.stripAds) {
    out = out.filter((cue) => !AD_RE.test(cue.text.trim()));
  }
  if (c.mergeGapMs > 0) {
    const merged = [];
    for (const cue of out) {
      const prev = merged[merged.length - 1];
      if (prev && cue.startMs - prev.endMs <= c.mergeGapMs && cue.startMs - prev.endMs >= -200) {
        prev.endMs = Math.max(prev.endMs, cue.endMs);
        prev.text = (prev.text.trim() + ' ' + cue.text.trim()).trim();
      } else merged.push({ ...cue });
    }
    out = merged;
  }
  if (c.cpsFix) {
    out = out.map((cue, i) => {
      const chars = cue.text.replace(/\s+/g, ' ').trim().length;
      const durSec = Math.max(0.1, (cue.endMs - cue.startMs) / 1000);
      if (chars / durSec > c.cpsMax) {
        const needed = Math.ceil((chars / c.cpsMax) * 1000);
        const nextStart = out[i + 1] ? out[i + 1].startMs - 40 : Infinity;
        cue.endMs = Math.min(cue.startMs + needed, cue.startMs + c.maxDurMs, nextStart);
        if (cue.endMs <= cue.startMs) cue.endMs = cue.startMs + c.minDurMs;
      }
      return cue;
    });
  }

  out = out
    .map((cue) => ({ ...cue, text: rewrapText(cue.text, c) }))
    .filter((cue) => cue.text.trim().length > 0);
  return out;
}

// ---------------------------------------------------------------------------
// Rendering (cues -> SRT / WebVTT / ASS)
// ---------------------------------------------------------------------------

export function formatSrt(cues, cfg) {
  // Non-default alignment is written as an {\anN} tag, which Android
  // players (ExoPlayer/Media3, mpv) understand inside SRT.
  const an = cfg ? assAlignment(cfg) : 2;
  const tag = an !== 2 ? `{\\an${an}}` : '';
  return cues
    .map((cue, i) => `${i + 1}\n${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}\n${tag}${cue.text}`)
    .join('\n\n') + '\n';
}

export function assAlignment(cfg) {
  // ASS numpad: bottom row 1-3, middle 4-6, top 7-9.
  const visualRow = cfg.alignV === 'top' ? 0 : cfg.alignV === 'middle' ? 1 : 2;
  const col = cfg.alignH === 'left' ? 0 : cfg.alignH === 'right' ? 2 : 1;
  return (2 - visualRow) * 3 + col + 1;
}

/** '#RRGGBB' + opacity% -> ASS '&HAABBGGRR&' (AA: 00 opaque … FF clear). */
export function assColor(hex, opacityPct = 100) {
  const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex || ''));
  const rr = m ? m[1].slice(0, 2) : 'FF';
  const gg = m ? m[1].slice(2, 4) : 'FF';
  const bb = m ? m[1].slice(4, 6) : 'FF';
  const alpha = Math.round(255 * (1 - Math.min(100, Math.max(0, opacityPct)) / 100));
  return `&H${alpha.toString(16).toUpperCase().padStart(2, '0')}${bb.toUpperCase()}${gg.toUpperCase()}${rr.toUpperCase()}&`;
}

export function formatAss(cues, cfg) {
  const c = validateConfig(cfg);
  const borderStyle = c.backOpacity > 0 ? 3 : 1; // 3 = opaque box
  const style = [
    'Default', c.fontName, c.fontSize,
    assColor(c.primaryColor, 100), assColor(c.primaryColor, 100),
    assColor(c.outlineColor, 100), assColor(c.backColor, c.backOpacity),
    c.bold ? -1 : 0, c.italic ? -1 : 0, c.underline ? -1 : 0, 0,
    100, 100, 0, 0, borderStyle, c.outlineWidth, c.shadow,
    assAlignment(c), 10, 10, 20, 1,
  ].join(',');
  const header = [
    '[Script Info]',
    'Title: Styled Subtitles (Nuvio Subtitle Styler)',
    'ScriptType: v4.00+',
    'PlayResX: 1280',
    'PlayResY: 720',
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: ${style}`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n');
  const body = cues.map((cue) => {
    const text = cue.text.replace(/\\/g, '/').replace(/[{}]/g, '').replace(/\n/g, '\\N');
    return `Dialogue: 0,${formatAssTime(cue.startMs)},${formatAssTime(cue.endMs)},Default,,0,0,0,,${text}`;
  }).join('\n');
  return header + '\n' + body + '\n';
}

export function vttCueSettings(cfg) {
  const align = cfg.alignH === 'left' ? 'start' : cfg.alignH === 'right' ? 'end' : 'center';
  const position = cfg.alignH === 'left' ? '0%' : cfg.alignH === 'right' ? '100%' : '50%';
  const line = cfg.alignV === 'top' ? '0%' : cfg.alignV === 'middle' ? '50%' : '90%';
  return `line:${line} position:${position} align:${align}`;
}

export function formatVtt(cues, cfg) {
  const c = validateConfig(cfg);
  const settings = vttCueSettings(c);
  const body = cues.map((cue) =>
    `${formatVttTime(cue.startMs)} --> ${formatVttTime(cue.endMs)} ${settings}\n${cue.text}`
  ).join('\n\n');
  return `WEBVTT\n\n${body}\n`;
}

/** Full pipeline: subtitle file text -> styled output text. */
export function transformSubtitleText(text, cfg) {
  const c = validateConfig(cfg);
  const cues = transformCues(parseSubtitles(text), c);
  if (c.format === 'vtt') return { text: formatVtt(cues, c), format: 'vtt' };
  if (c.format === 'srt') return { text: formatSrt(cues, c), format: 'srt' };
  return { text: formatAss(cues, c), format: 'ass' };
}

export function contentTypeFor(format) {
  if (format === 'vtt') return 'text/vtt; charset=utf-8';
  if (format === 'ass') return 'text/x-ssa; charset=utf-8';
  return 'application/x-subrip; charset=utf-8';
}
