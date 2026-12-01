// src/core.js
var DEFAULT_CONFIG = {
  // Output format. Default 'srt': Nuvio's own Settings → Subtitles
  // (font, size, colors, outline) keep applying, and this addon only fixes
  // line breaks + alignment. 'ass' bakes our font/colors into the file
  // (Nuvio TV ignores ASS styling unless "customize ASS" is on).
  // 'vtt' = alignment via cue settings.
  format: "srt",
  // Device preset hint used by the /configure page only.
  device: "tv",
  // 'tv' | 'mobile'
  // --- Smart rewrap: the "3 lines that fit in 1" fix ---
  maxChars: 42,
  // max characters per line (20–84 typical)
  maxWords: 0,
  // max words per line, 0 = off
  maxLines: 2,
  // max lines per cue (1–3)
  balance: true,
  // balance line lengths instead of greedy fill
  respectBreaks: false,
  // false = join original lines first (the fix)
  keepSpeaker: true,
  // keep "NAME:" labels on their own line
  breakLongWords: false,
  // split words longer than maxChars mid-word
  // --- Alignment ---
  alignH: "center",
  // 'left' | 'center' | 'right'
  alignV: "bottom",
  // 'bottom' | 'middle' | 'top'
  // --- Font & colors (ASS output) — the TV custom-font feature ---
  // fontName must match a font installed on the TV. Nuvio TV has no
  // built-in font picker, so this addon bakes the font name into ASS
  // subtitles. Install the font file on the TV first (see
  // docs/FONT-GUIDE-TV.md), then type its exact name here. If the TV
  // player ignores ASS styling, fall back to 'vtt'/'srt' and use the
  // player's own font setting. Phones already have a font feature, so
  // there the addon defaults to 'srt' and leaves fonts alone.
  fontName: "Arial",
  fontSize: 56,
  // ASS points (PlayRes 1280x720) — large for 10-foot TV UI
  bold: false,
  italic: false,
  underline: false,
  primaryColor: "#FFFFFF",
  outlineColor: "#000000",
  outlineWidth: 2,
  // 0–4
  shadow: 1,
  // 0–4
  backColor: "#000000",
  backOpacity: 0,
  // 0 = no box, 1–100 = opaque box (% opaque)
  // --- Timing ---
  offsetMs: 0,
  // shift all cues, -5000..+5000
  minDurMs: 800,
  // shortest cue
  maxDurMs: 8e3,
  // longest cue
  mergeGapMs: 0,
  // merge cues closer than this (0 = off)
  cpsFix: false,
  // extend cues that are too fast to read
  cpsMax: 25,
  // max characters per second
  // --- Cleanup ---
  stripAds: true,
  // drop "[downloaded by ...]" style credit cues
  dedupe: true,
  // drop consecutive duplicate cues
  // --- Sources ---
  upstream: [],
  // subtitle addon manifest URLs to proxy + restyle
  langs: []
  // preferred languages (ISO 639-2/B or 639-1), [] = all
};
var clampInt = (v, min, max, dflt) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
};
var clampNum = (v, min, max, dflt) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
};
var isHexColor = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim());
function validateConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const cfg = { ...DEFAULT_CONFIG };
  if (["ass", "vtt", "srt"].includes(src.format)) cfg.format = src.format;
  if (["mobile", "tv"].includes(src.device)) cfg.device = src.device;
  cfg.maxChars = clampInt(src.maxChars, 10, 120, DEFAULT_CONFIG.maxChars);
  cfg.maxWords = clampInt(src.maxWords, 0, 30, DEFAULT_CONFIG.maxWords);
  cfg.maxLines = clampInt(src.maxLines, 1, 4, DEFAULT_CONFIG.maxLines);
  cfg.balance = src.balance === void 0 ? DEFAULT_CONFIG.balance : !!src.balance;
  cfg.respectBreaks = !!src.respectBreaks;
  cfg.keepSpeaker = src.keepSpeaker === void 0 ? DEFAULT_CONFIG.keepSpeaker : !!src.keepSpeaker;
  cfg.breakLongWords = !!src.breakLongWords;
  if (["left", "center", "right"].includes(src.alignH)) cfg.alignH = src.alignH;
  if (["bottom", "middle", "top"].includes(src.alignV)) cfg.alignV = src.alignV;
  if (typeof src.fontName === "string") {
    const name = src.fontName.replace(/[{}\n\r<>]/g, "").trim().slice(0, 60);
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
  cfg.offsetMs = clampInt(src.offsetMs, -1e4, 1e4, DEFAULT_CONFIG.offsetMs);
  cfg.minDurMs = clampInt(src.minDurMs, 100, 5e3, DEFAULT_CONFIG.minDurMs);
  cfg.maxDurMs = clampInt(src.maxDurMs, 1e3, 3e4, DEFAULT_CONFIG.maxDurMs);
  if (cfg.maxDurMs < cfg.minDurMs) cfg.maxDurMs = cfg.minDurMs;
  cfg.mergeGapMs = clampInt(src.mergeGapMs, 0, 2e3, DEFAULT_CONFIG.mergeGapMs);
  cfg.cpsFix = !!src.cpsFix;
  cfg.cpsMax = clampNum(src.cpsMax, 10, 60, DEFAULT_CONFIG.cpsMax);
  cfg.stripAds = src.stripAds === void 0 ? DEFAULT_CONFIG.stripAds : !!src.stripAds;
  cfg.dedupe = src.dedupe === void 0 ? DEFAULT_CONFIG.dedupe : !!src.dedupe;
  const cleanUrls = (list) => (Array.isArray(list) ? list : []).map((u) => String(u || "").trim()).filter((u) => /^https?:\/\/.+/i.test(u) && u.length <= 500).slice(0, 5);
  cfg.upstream = cleanUrls(src.upstream);
  cfg.langs = (Array.isArray(src.langs) ? src.langs : []).map((l) => String(l || "").trim().toLowerCase()).filter((l) => /^[a-z]{2,3}$/.test(l)).slice(0, 10);
  return cfg;
}
function encodeConfig(cfg) {
  const clean = validateConfig(cfg);
  const diff = {};
  for (const k of Object.keys(DEFAULT_CONFIG)) {
    if (JSON.stringify(clean[k]) !== JSON.stringify(DEFAULT_CONFIG[k])) diff[k] = clean[k];
  }
  const json2 = JSON.stringify(diff);
  let b64 = "";
  if (typeof btoa === "function") {
    b64 = btoa(unescape(encodeURIComponent(json2)));
  } else {
    b64 = Buffer.from(json2, "utf8").toString("base64");
  }
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeConfig(str) {
  try {
    let b64 = String(str || "").trim().replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    let json2;
    if (typeof atob === "function") {
      json2 = decodeURIComponent(escape(atob(b64)));
    } else {
      json2 = Buffer.from(b64, "base64").toString("utf8");
    }
    return validateConfig(JSON.parse(json2));
  } catch {
    return validateConfig({});
  }
}
function parseTime(str) {
  const m = String(str || "").trim().match(/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/);
  if (!m) return 0;
  const h = Number(m[1] || 0);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number((m[4] || "0").padEnd(3, "0"));
  return ((h * 60 + min) * 60 + sec) * 1e3 + ms;
}
var pad = (n, w) => String(n).padStart(w, "0");
function formatSrtTime(ms) {
  ms = Math.max(0, Math.round(ms));
  const h = Math.floor(ms / 36e5);
  const m = Math.floor(ms % 36e5 / 6e4);
  const s = Math.floor(ms % 6e4 / 1e3);
  const r = ms % 1e3;
  return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)},${pad(r, 3)}`;
}
function formatVttTime(ms) {
  return formatSrtTime(ms).replace(",", ".");
}
function formatAssTime(ms) {
  ms = Math.max(0, Math.round(ms));
  const h = Math.floor(ms / 36e5);
  const m = Math.floor(ms % 36e5 / 6e4);
  const s = Math.floor(ms % 6e4 / 1e3);
  const cs = Math.floor(ms % 1e3 / 10);
  return `${h}:${pad(m, 2)}:${pad(s, 2)}.${pad(cs, 2)}`;
}
var TIMING_RE = /(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})/;
function parseSrt(text) {
  const cues = [];
  const blocks = String(text || "").replace(/\r\n?/g, "\n").split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split("\n");
    const idx = lines.findIndex((l) => TIMING_RE.test(l));
    if (idx === -1) continue;
    const m = lines[idx].match(TIMING_RE);
    const body = lines.slice(idx + 1).join("\n").trim();
    if (!body) continue;
    cues.push({ startMs: parseTime(m[1]), endMs: parseTime(m[2]), text: body });
  }
  return cues;
}
function parseVtt(text) {
  const cues = [];
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  let i = 0;
  if (lines[0] && lines[0].startsWith("WEBVTT")) i = 1;
  while (i < lines.length) {
    if (!lines[i].trim()) {
      i++;
      continue;
    }
    if (lines[i].startsWith("NOTE")) {
      while (i < lines.length && lines[i].trim()) i++;
      continue;
    }
    if (!TIMING_RE.test(lines[i])) i++;
    if (i >= lines.length) break;
    const m = lines[i].match(TIMING_RE);
    if (!m) {
      i++;
      continue;
    }
    i++;
    const body = [];
    while (i < lines.length && lines[i].trim()) {
      body.push(lines[i]);
      i++;
    }
    const joined = body.join("\n").trim();
    if (joined) cues.push({ startMs: parseTime(m[1]), endMs: parseTime(m[2]), text: joined });
  }
  return cues;
}
function parseAss(text) {
  const cues = [];
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  let startCol = 1, endCol = 2, textCol = 9;
  for (const line of lines) {
    if (line.startsWith("Format:") && line.includes("Start")) {
      const cols = line.slice("Format:".length).split(",").map((c) => c.trim());
      startCol = Math.max(0, cols.indexOf("Start"));
      endCol = Math.max(0, cols.indexOf("End"));
      textCol = Math.max(0, cols.indexOf("Text"));
      continue;
    }
    if (!line.startsWith("Dialogue:")) continue;
    const parts = line.slice("Dialogue:".length).split(",");
    if (parts.length <= Math.max(startCol, endCol, textCol)) continue;
    const startMs = parseTime(parts[startCol].trim());
    const endMs = parseTime(parts[endCol].trim());
    let body = parts.slice(textCol).join(",");
    body = body.replace(/\\N/g, "\n").replace(/\{[^}]*\}/g, "").trim();
    if (body) cues.push({ startMs, endMs, text: body });
  }
  return cues;
}
function detectFormat(text) {
  const t = String(text || "").trimStart();
  if (t.startsWith("WEBVTT")) return "vtt";
  if (t.includes("[Script Info]") || t.includes("[V4+ Styles]") || t.includes("[Events]")) return "ass";
  return "srt";
}
function parseSubtitles(text) {
  const fmt = detectFormat(text);
  if (fmt === "vtt") return parseVtt(text);
  if (fmt === "ass") return parseAss(text);
  return parseSrt(text);
}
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
  let cur = "";
  const target = total / n;
  for (const w of words) {
    if (!cur) {
      cur = w;
      continue;
    }
    const joined = cur + " " + w;
    const shouldBreak = balance ? cur.length >= target && lines.length < n - 1 : joined.length > maxChars && lines.length < n - 1;
    if (shouldBreak) {
      lines.push(cur);
      cur = w;
    } else cur = joined;
  }
  if (cur) lines.push(cur);
  while (lines.length > maxLines) {
    const last = lines.pop();
    lines[lines.length - 1] += " " + last;
  }
  if (breakLong) return lines.flatMap((l) => l.length > maxChars ? hardSplit(l, maxChars) : [l]);
  return lines;
}
function hardSplit(text, maxChars) {
  const out = [];
  let rest = text;
  while (rest.length > maxChars) {
    let cut = rest.lastIndexOf(" ", maxChars);
    if (cut <= 0) cut = maxChars;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}
function rewrapText(text, opts = {}) {
  const maxChars = clampInt(opts.maxChars, 10, 120, 42);
  const maxWords = clampInt(opts.maxWords, 0, 30, 0);
  const maxLines = clampInt(opts.maxLines, 1, 4, 2);
  const balance = opts.balance !== false;
  const respectBreaks = !!opts.respectBreaks;
  const keepSpeaker = opts.keepSpeaker !== false;
  const breakLong = !!opts.breakLongWords;
  let raw = String(text ?? "").replace(/\r\n?/g, "\n");
  raw = raw.replace(/<\/?[a-zA-Z][^>]*>/g, "");
  let prefix = "";
  if (keepSpeaker) {
    const m = raw.match(/^\s*([A-Z][A-Z0-9 .'\-]{1,24}:)\s*/);
    if (m) {
      prefix = m[1];
      raw = raw.slice(m[0].length);
    }
  }
  let lines;
  if (respectBreaks) {
    const parts = raw.split("\n").map((s) => s.trim()).filter(Boolean);
    lines = [];
    let cur = "";
    for (const p of parts) {
      if (!cur) {
        cur = p;
        continue;
      }
      const joined = cur + " " + p;
      const wordsOk = maxWords === 0 || joined.split(/\s+/).length <= maxWords;
      if (joined.length <= maxChars && wordsOk) cur = joined;
      else {
        lines.push(cur);
        cur = p;
      }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines = splitBalanced(parts.join(" "), maxChars, maxWords, maxLines, balance, breakLong);
    }
  } else {
    const joined = raw.split("\n").map((s) => s.trim()).filter(Boolean).join(" ");
    lines = splitBalanced(joined, maxChars, maxWords, maxLines, balance, breakLong);
  }
  if (prefix) {
    if (maxLines <= 1 || lines.length === 0) lines = [prefix + (lines[0] ? " " + lines[0] : "")];
    else lines = [prefix, ...lines];
  }
  return lines.join("\n");
}
var AD_RE = /(\[.*(download|synced|subtitle|advert|www\.|\.com|\.net|\.org).*?\])|^(synced|subtitles?\s+by|downloaded\s+by|advertisement)/i;
function transformCues(cues, cfg) {
  const c = validateConfig(cfg);
  let out = (cues || []).map((cue) => ({
    startMs: cue.startMs + c.offsetMs,
    endMs: cue.endMs + c.offsetMs,
    text: String(cue.text || "")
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
        prev.text = (prev.text.trim() + " " + cue.text.trim()).trim();
      } else merged.push({ ...cue });
    }
    out = merged;
  }
  if (c.cpsFix) {
    out = out.map((cue, i) => {
      const chars = cue.text.replace(/\s+/g, " ").trim().length;
      const durSec = Math.max(0.1, (cue.endMs - cue.startMs) / 1e3);
      if (chars / durSec > c.cpsMax) {
        const needed = Math.ceil(chars / c.cpsMax * 1e3);
        const nextStart = out[i + 1] ? out[i + 1].startMs - 40 : Infinity;
        cue.endMs = Math.min(cue.startMs + needed, cue.startMs + c.maxDurMs, nextStart);
        if (cue.endMs <= cue.startMs) cue.endMs = cue.startMs + c.minDurMs;
      }
      return cue;
    });
  }
  out = out.map((cue) => ({ ...cue, text: rewrapText(cue.text, c) })).filter((cue) => cue.text.trim().length > 0);
  return out;
}
function formatSrt(cues, cfg) {
  const an = cfg ? assAlignment(cfg) : 2;
  const tag = an !== 2 ? `{\\an${an}}` : "";
  return cues.map((cue, i) => `${i + 1}
${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}
${tag}${cue.text}`).join("\n\n") + "\n";
}
function assAlignment(cfg) {
  const visualRow = cfg.alignV === "top" ? 0 : cfg.alignV === "middle" ? 1 : 2;
  const col = cfg.alignH === "left" ? 0 : cfg.alignH === "right" ? 2 : 1;
  return (2 - visualRow) * 3 + col + 1;
}
function assColor(hex, opacityPct = 100) {
  const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex || ""));
  const rr = m ? m[1].slice(0, 2) : "FF";
  const gg = m ? m[1].slice(2, 4) : "FF";
  const bb = m ? m[1].slice(4, 6) : "FF";
  const alpha = Math.round(255 * (1 - Math.min(100, Math.max(0, opacityPct)) / 100));
  return `&H${alpha.toString(16).toUpperCase().padStart(2, "0")}${bb.toUpperCase()}${gg.toUpperCase()}${rr.toUpperCase()}&`;
}
function formatAss(cues, cfg) {
  const c = validateConfig(cfg);
  const borderStyle = c.backOpacity > 0 ? 3 : 1;
  const style = [
    "Default",
    c.fontName,
    c.fontSize,
    assColor(c.primaryColor, 100),
    assColor(c.primaryColor, 100),
    assColor(c.outlineColor, 100),
    assColor(c.backColor, c.backOpacity),
    c.bold ? -1 : 0,
    c.italic ? -1 : 0,
    c.underline ? -1 : 0,
    0,
    100,
    100,
    0,
    0,
    borderStyle,
    c.outlineWidth,
    c.shadow,
    assAlignment(c),
    10,
    10,
    20,
    1
  ].join(",");
  const header = [
    "[Script Info]",
    "Title: Styled Subtitles (Nuvio Subtitle Styler)",
    "ScriptType: v4.00+",
    "PlayResX: 1280",
    "PlayResY: 720",
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: ${style}`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
  ].join("\n");
  const body = cues.map((cue) => {
    const text = cue.text.replace(/\\/g, "/").replace(/[{}]/g, "").replace(/\n/g, "\\N");
    return `Dialogue: 0,${formatAssTime(cue.startMs)},${formatAssTime(cue.endMs)},Default,,0,0,0,,${text}`;
  }).join("\n");
  return header + "\n" + body + "\n";
}
function vttCueSettings(cfg) {
  const align = cfg.alignH === "left" ? "start" : cfg.alignH === "right" ? "end" : "center";
  const position = cfg.alignH === "left" ? "0%" : cfg.alignH === "right" ? "100%" : "50%";
  const line = cfg.alignV === "top" ? "0%" : cfg.alignV === "middle" ? "50%" : "90%";
  return `line:${line} position:${position} align:${align}`;
}
function formatVtt(cues, cfg) {
  const c = validateConfig(cfg);
  const settings = vttCueSettings(c);
  const body = cues.map(
    (cue) => `${formatVttTime(cue.startMs)} --> ${formatVttTime(cue.endMs)} ${settings}
${cue.text}`
  ).join("\n\n");
  return `WEBVTT

${body}
`;
}
function transformSubtitleText(text, cfg) {
  const c = validateConfig(cfg);
  const cues = transformCues(parseSubtitles(text), c);
  if (c.format === "vtt") return { text: formatVtt(cues, c), format: "vtt" };
  if (c.format === "srt") return { text: formatSrt(cues, c), format: "srt" };
  return { text: formatAss(cues, c), format: "ass" };
}
function contentTypeFor(format) {
  if (format === "vtt") return "text/vtt; charset=utf-8";
  if (format === "ass") return "text/x-ssa; charset=utf-8";
  return "application/x-subrip; charset=utf-8";
}

// src/manifest.js
function getManifest(cfg) {
  const summary = cfg ? ` Rewrap ${cfg.maxChars} chars/line, ${cfg.maxLines} line(s), ${cfg.alignH}/${cfg.alignV}, ${cfg.format.toUpperCase()}.` : "";
  return {
    id: "org.anpark.nuvio-subtitle-styler",
    version: "1.1.0",
    name: "Nuvio Subtitle Styler",
    description: "Fixes subtitles that break into 3 lines when 1 line is enough (max characters per line, max lines), adds left/center/right alignment, timing offset and ad removal. Works with Nuvio's own subtitle settings (font, size, colors). Uses OpenSubtitles by default \u2014 just install." + summary,
    types: ["movie", "series"],
    resources: [
      { name: "subtitles", types: ["movie", "series"], idPrefixes: ["tt", "tmdb:", "kitsu:"] }
    ],
    behaviorHints: { configurable: true, configurationRequired: false },
    // Native config UI (Stremio/Nuvio can render these). The full
    // settings page lives at /configure.
    config: [
      { key: "format", type: "text", title: "Output format: ass (styled font) | vtt | srt" },
      { key: "maxChars", type: "text", title: "Max characters per line (e.g. 42)" },
      { key: "maxLines", type: "text", title: "Max lines per subtitle (1\u20133)" },
      { key: "alignH", type: "text", title: "Horizontal alignment: left | center | right" },
      { key: "alignV", type: "text", title: "Vertical position: bottom | middle | top" },
      { key: "fontName", type: "text", title: "Font name (must be installed on your device)" },
      { key: "fontSize", type: "text", title: "Font size (ASS, e.g. 48)" },
      { key: "offsetMs", type: "text", title: "Timing offset in ms (e.g. 500 = later)" },
      { key: "upstream", type: "text", title: "Upstream subtitle addon manifest URL(s), comma separated" }
    ]
  };
}

// src/configure.js
var PREVIEW_JS = `
function pvRewrap(text, maxChars, maxLines, balance) {
  maxChars = Math.max(10, Math.min(120, maxChars || 42));
  maxLines = Math.max(1, Math.min(4, maxLines || 2));
  var words = String(text).replace(/\\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return '';
  var total = words.join(' ').length;
  var n = Math.min(Math.max(Math.ceil(total / maxChars), 1), maxLines);
  if (n === 1) return words.join(' ');
  var lines = [], cur = '', target = total / n;
  for (var i = 0; i < words.length; i++) {
    if (!cur) { cur = words[i]; continue; }
    var joined = cur + ' ' + words[i];
    var brk = balance ? (cur.length >= target && lines.length < n - 1)
                      : (joined.length > maxChars && lines.length < n - 1);
    if (brk) { lines.push(cur); cur = words[i]; } else cur = joined;
  }
  if (cur) lines.push(cur);
  return lines.join('\\n');
}
`;
function getConfigureHtml(cfg, origin) {
  const initial = JSON.stringify(cfg);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nuvio Subtitle Styler \u2014 Settings</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; margin: 0; background: #0f1115; color: #e8eaf0; }
  .wrap { max-width: 640px; margin: 0 auto; padding: 16px 16px 48px; }
  h1 { font-size: 22px; margin: 8px 0 4px; }
  .sub { color: #9aa3b2; font-size: 14px; line-height: 1.5; margin: 0 0 16px; }
  .card { background: #171b22; border: 1px solid #262c38; border-radius: 12px; padding: 14px; margin: 12px 0; }
  .card h2 { font-size: 16px; margin: 0 0 10px; }
  .card p { font-size: 13px; color: #9aa3b2; line-height: 1.5; margin: 6px 0; }
  label { display: block; font-size: 13px; margin: 10px 0 4px; color: #c9d1de; }
  input[type=text], input[type=number], textarea, select {
    width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #333b4a;
    background: #0f1115; color: #e8eaf0; font-size: 15px;
  }
  textarea { min-height: 64px; }
  .row { display: flex; gap: 10px; } .row > div { flex: 1; }
  .check { display: flex; align-items: center; gap: 8px; font-size: 14px; margin: 8px 0; }
  .check input { width: 20px; height: 20px; }
  .btn { display: block; width: 100%; padding: 14px; border: 0; border-radius: 10px;
         font-size: 16px; font-weight: 700; cursor: pointer; margin: 10px 0; text-align: center; text-decoration: none; }
  .btn-primary { background: #2f7cf6; color: #fff; }
  .btn-green { background: #1f9d55; color: #fff; }
  .btn-ghost { background: #222936; color: #e8eaf0; }
  .preview { background: #000; border-radius: 10px; padding: 14px; min-height: 90px; }
  .preview .before { color: #8a93a5; font-size: 13px; white-space: pre-wrap; margin-bottom: 10px; }
  .preview .after { color: #fff; font-size: 17px; line-height: 1.4; white-space: pre-wrap; }
  .urlbox { word-break: break-all; background: #0f1115; border: 1px solid #333b4a; border-radius: 8px; padding: 10px; font-size: 12px; color: #9fd0ff; }
  .hint { font-size: 12px; color: #7d8698; }
  .seg { display: flex; gap: 6px; flex-wrap: wrap; }
  .seg button { flex: 1; padding: 10px 6px; border-radius: 8px; border: 1px solid #333b4a; background: #0f1115; color: #e8eaf0; font-size: 14px; cursor: pointer; }
  .seg button.on { background: #2f7cf6; border-color: #2f7cf6; color: #fff; font-weight: 700; }
</style>
</head>
<body>
<div class="wrap">
  <h1>\u{1F3AC} Nuvio Subtitle Styler</h1>
  <p class="sub">Nuvio on your phone already lets you pick a subtitle font \u2014 Nuvio TV does not. This addon adds custom fonts to TV, plus fixes subtitles that take 3 lines when 1 line is enough. Works on TV and phone. Follow the 4 steps \u2014 no coding needed.</p>

  <div class="card">
    <h2>Step 1 \u2014 TV font &amp; style</h2>
    <label>Which device will use these settings?</label>
    <div class="seg" id="deviceSeg">
      <button type="button" data-v="tv">\u{1F4FA} TV (needs custom font)</button>
      <button type="button" data-v="mobile">\u{1F4F1} Phone (already has font)</button>
    </div>
    <p><b>Recommended: Plain (SRT).</b> Nuvio's own Settings \u2192 Subtitles (font, size, colors, outline) keep working, and this addon fixes line breaks + alignment. Nuvio TV 1.2.0 beta and newer can import a custom font in its own settings. Styled (ASS) bakes the font below into the file instead.</p>
    <label>Subtitle style</label>
    <div class="seg" id="formatSeg">
      <button type="button" data-v="srt">Plain (SRT) \u2014 recommended</button>
      <button type="button" data-v="ass">Styled (ASS) \u2014 font below</button>
      <button type="button" data-v="vtt">WebVTT</button>
    </div>
    <div class="row">
      <div><label>Align left / center / right</label>
        <select id="alignH"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></div>
      <div><label>Position bottom / middle / top</label>
        <select id="alignV"><option value="bottom">Bottom</option><option value="middle">Middle</option><option value="top">Top</option></select></div>
    </div>
    <label>TV font name (must be installed on the TV)</label>
    <input type="text" id="fontName" list="fonts" placeholder="Arial">
    <datalist id="fonts">
      <option value="Arial"></option><option value="Verdana"></option><option value="Tahoma"></option>
      <option value="Roboto"></option><option value="Noto Sans"></option><option value="Comic Sans MS"></option>
    </datalist>
    <p class="hint">How to put a font on your TV: download the .ttf font file on your phone, then use the Downloader app (Fire TV) or a file manager / ADB on Android TV to install it. Then type the exact font name here. Full steps: see FONT-GUIDE-TV in the project docs. If your TV player ignores ASS fonts, try WebVTT instead.</p>
    <div class="row">
      <div><label>Font size (bigger = easier on TV)</label><input type="number" id="fontSize" min="12" max="96"></div>
      <div><label>Text color</label><input type="text" id="primaryColor" placeholder="#FFFFFF"></div>
      <div><label>Outline color</label><input type="text" id="outlineColor" placeholder="#000000"></div>
    </div>
    <div class="check"><input type="checkbox" id="bold"><label style="margin:0">Bold</label></div>
    <div class="check"><input type="checkbox" id="italic"><label style="margin:0">Italic</label></div>
  </div>

  <div class="card">
    <h2>Step 2 \u2014 Fix the 3-line problem (smart rewrap)</h2>
    <p>Short lines are joined back together if they fit. Long lines are split evenly. Try it in the preview below. This works on TV and phone.</p>
    <div class="row">
      <div><label>Max characters per line</label><input type="number" id="maxChars" min="10" max="120"></div>
      <div><label>Max lines per subtitle</label><input type="number" id="maxLines" min="1" max="4"></div>
    </div>
    <div class="check"><input type="checkbox" id="balance"><label style="margin:0">Balance lines evenly (recommended)</label></div>
    <div class="check"><input type="checkbox" id="keepSpeaker"><label style="margin:0">Keep speaker names (JOHN:) on their own line</label></div>
    <label>Timing offset (ms \u2014 use if subtitles are early/late)</label>
    <input type="number" id="offsetMs" min="-10000" max="10000">
    <div class="preview" style="margin-top:10px">
      <div class="before" id="pvBefore"></div>
      <div class="after" id="pvAfter"></div>
    </div>
    <label>Try your own line (optional)</label>
    <input type="text" id="pvInput" placeholder="Type a subtitle line to test\u2026">
  </div>

  <div class="card">
    <h2>Step 3 \u2014 Where do subtitles come from?</h2>
    <p>Leave empty to use <b>OpenSubtitles</b> (default). Or paste other subtitle addon links (one per line).</p>
    <textarea id="upstream" placeholder="https://opensubtitles-v3.strem.io/manifest.json"></textarea>
    <label>Preferred languages (optional, e.g. eng, fil \u2014 leave empty for all)</label>
    <input type="text" id="langs" placeholder="eng">
  </div>

  <div class="card">
    <h2>Step 4 \u2014 Install in Nuvio</h2>
    <p>Your install link (it contains your settings):</p>
    <div class="urlbox" id="installUrl"></div>
    <button class="btn btn-primary" id="copyBtn" type="button">\u{1F4CB} Copy install link</button>
    <a class="btn btn-green" id="openBtn" href="#" target="_blank" rel="noopener">Open install link</a>
    <p class="hint">In Nuvio: <b>Settings \u2192 Content &amp; Discovery \u2192 Addons \u2192 Add by URL</b>, paste the link, tap Install. Use the same link on TV and phone. Then play a movie and open the subtitle menu (\u{1F4AC} icon).</p>
    <a class="btn btn-ghost" id="demoBtn" href="#" target="_blank" rel="noopener">\u25B6 Test with demo subtitles (Big Buck Bunny)</a>
    <p class="hint" id="copyMsg"></p>
  </div>
  <p class="hint">TV gets the custom font via Styled (ASS) subtitles. Phones keep their own font feature (Plain SRT). Rewrap + alignment work everywhere because they change the subtitle text itself.</p>
</div>
<script>
var INITIAL = ${initial};
${PREVIEW_JS}
var DEFAULTS = {format:'srt',device:'tv',maxChars:42,maxWords:0,maxLines:2,balance:true,respectBreaks:false,keepSpeaker:true,breakLongWords:false,alignH:'center',alignV:'bottom',fontName:'Arial',fontSize:56,bold:false,italic:false,underline:false,primaryColor:'#FFFFFF',outlineColor:'#000000',outlineWidth:2,shadow:1,backColor:'#000000',backOpacity:0,offsetMs:0,minDurMs:800,maxDurMs:8000,mergeGapMs:0,cpsFix:false,cpsMax:25,stripAds:true,dedupe:true,upstream:[],langs:[]};
function $(id){return document.getElementById(id);}
function setSeg(id, val){ var b=$(id).querySelectorAll('button'); for(var i=0;i<b.length;i++){ b[i].classList.toggle('on', b[i].getAttribute('data-v')===val); } }
function getSeg(id){ var b=$(id).querySelectorAll('button.on'); return b.length?b[0].getAttribute('data-v'):null; }
function bindSeg(id, cb){ var b=$(id).querySelectorAll('button'); for(var i=0;i<b.length;i++){ b[i].addEventListener('click', function(){ setSeg(id, this.getAttribute('data-v')); cb(); }); } }
function fill(){
  setSeg('deviceSeg', INITIAL.device||'tv'); setSeg('formatSeg', INITIAL.format||'srt');
  $('alignH').value=INITIAL.alignH||'center'; $('alignV').value=INITIAL.alignV||'bottom';
  $('fontName').value=INITIAL.fontName||'Arial'; $('fontSize').value=INITIAL.fontSize||56;
  $('primaryColor').value=INITIAL.primaryColor||'#FFFFFF'; $('outlineColor').value=INITIAL.outlineColor||'#000000';
  $('bold').checked=!!INITIAL.bold; $('italic').checked=!!INITIAL.italic;
  $('maxChars').value=INITIAL.maxChars||42; $('maxLines').value=INITIAL.maxLines||2;
  $('balance').checked=INITIAL.balance!==false; $('keepSpeaker').checked=INITIAL.keepSpeaker!==false;
  $('offsetMs').value=INITIAL.offsetMs||0;
  $('upstream').value=(INITIAL.upstream||[]).join('\\n'); $('langs').value=(INITIAL.langs||[]).join(', ');
}
function read(){
  var c = {};
  for (var k in DEFAULTS) c[k]=DEFAULTS[k];
  c.device=getSeg('deviceSeg')||'tv'; c.format=getSeg('formatSeg')||'srt';
  c.alignH=$('alignH').value; c.alignV=$('alignV').value;
  c.fontName=$('fontName').value||'Arial'; c.fontSize=Number($('fontSize').value)||56;
  c.primaryColor=$('primaryColor').value||'#FFFFFF'; c.outlineColor=$('outlineColor').value||'#000000';
  c.bold=$('bold').checked; c.italic=$('italic').checked;
  c.maxChars=Number($('maxChars').value)||42; c.maxLines=Number($('maxLines').value)||2;
  c.balance=$('balance').checked; c.keepSpeaker=$('keepSpeaker').checked;
  c.offsetMs=Number($('offsetMs').value)||0;
  c.upstream=$('upstream').value.split(/\\n/).map(function(s){return s.trim();}).filter(Boolean);
  c.langs=$('langs').value.split(',').map(function(s){return s.trim().toLowerCase();}).filter(Boolean);
  return c;
}
function encode(c){
  var diff={}; for(var k in DEFAULTS){ if(JSON.stringify(c[k])!==JSON.stringify(DEFAULTS[k])) diff[k]=c[k]; }
  var json=JSON.stringify(diff);
  var b64=btoa(unescape(encodeURIComponent(json)));
  return b64.replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');
}
function refresh(){
  var c=read(); var enc=encode(c);
  var origin=location.origin;
  var url=origin+'/'+enc+'/manifest.json';
  $('installUrl').textContent=url; $('openBtn').href=url;
  $('demoBtn').href=origin+'/'+enc+'/sub/demo';
  var sample=$('pvInput').value.trim()||'Hello\\nthere,\\nfriend.';
  $('pvBefore').textContent='Before:\\n'+sample;
  $('pvAfter').textContent='After:\\n'+pvRewrap(sample, c.maxChars, c.maxLines, c.balance);
}
bindSeg('deviceSeg', function(){
  // Both: Plain SRT keeps Nuvio's own Settings \u2192 Subtitles (font, size,
  // colors) working. Styled ASS is optional for baking a font in.
  setSeg('formatSeg','srt');
  refresh();
});
bindSeg('formatSeg', refresh);
['alignH','alignV','fontName','fontSize','primaryColor','outlineColor','bold','italic','maxChars','maxLines','balance','keepSpeaker','offsetMs','upstream','langs','pvInput'].forEach(function(id){
  $(id).addEventListener('input', refresh); $(id).addEventListener('change', refresh);
});
$('copyBtn').addEventListener('click', function(){
  var url=$('installUrl').textContent;
  function done(){ $('copyMsg').textContent='Copied! Now paste it in Nuvio \u2192 Addons \u2192 Add by URL.'; }
  if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(url).then(done, function(){ window.prompt('Copy this link:', url); }); }
  else { window.prompt('Copy this link:', url); }
});
fill(); refresh();
</script>
</body>
</html>`;
}

// src/demo.js
var DEMO_SRT = `1
00:00:01,000 --> 00:00:03,500
Hello
there,
friend.

2
00:00:04,000 --> 00:00:06,500
The
forest
is
quiet
today.

3
00:00:07,000 --> 00:00:10,000
I have been
looking for
this place
for a very
long time.

4
00:00:11,000 --> 00:00:13,000
[Downloaded by ExampleSubs]

5
00:00:14,000 --> 00:00:17,000
Look, a giant
rabbit is
coming
this way!

6
00:00:18,000 --> 00:00:21,000
We should
hide behind
the big tree
before it
sees us.

7
00:00:22,000 --> 00:00:25,000
Do not worry.
Everything
will be
fine.

8
00:00:26,000 --> 00:00:29,000
JOHN: Run!
It is right
behind you!
`;
var DEMO_LANG = "eng";

// src/addon.js
var json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" }
});
var html = (body) => new Response(body, {
  status: 200,
  headers: { "Content-Type": "text/html; charset=utf-8", "Access-Control-Allow-Origin": "*" }
});
var cache = /* @__PURE__ */ new Map();
var MAX_CACHE = 300;
function cacheGet(key) {
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
  }
  return hit;
}
function cacheSet(key, value) {
  cache.set(key, value);
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
}
async function fetchText(url, timeoutMs = 8e3) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "Nuvio-Subtitle-Styler/1.0" } });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength > 2e6) return null;
    const charset = (res.headers.get("content-type") || "").match(/charset=([\w-]+)/i)?.[1] || "utf-8";
    try {
      return new TextDecoder(charset).decode(buf);
    } catch {
      return new TextDecoder("utf-8").decode(buf);
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
function encodeToken(payload) {
  const jsonStr = JSON.stringify(payload);
  let b64;
  if (typeof btoa === "function") b64 = btoa(unescape(encodeURIComponent(jsonStr)));
  else b64 = Buffer.from(jsonStr, "utf8").toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeToken(token) {
  try {
    let b64 = String(token).replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const jsonStr = typeof atob === "function" ? decodeURIComponent(escape(atob(b64))) : Buffer.from(b64, "base64").toString("utf8");
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}
var DEFAULT_UPSTREAM = ["https://opensubtitles-v3.strem.io/manifest.json"];
async function subtitlesResponse(type, id, extra, cfg, prefix, origin) {
  const results = [];
  if (id === "tt1254207") {
    results.push({
      id: "demo",
      url: `${origin}${prefix}/sub/demo`,
      lang: DEMO_LANG,
      label: "Demo (test) \u2014 Styler"
    });
  }
  const upstreams = cfg.upstream.length ? cfg.upstream : DEFAULT_UPSTREAM;
  const extraPart = extra ? `/${extra}` : "";
  const lists = await Promise.all(upstreams.map(async (upstream) => {
    const base = upstream.replace(/\/manifest\.json$/i, "").replace(/\/$/, "");
    const listUrl = `${base}/subtitles/${encodeURIComponent(type)}/${encodeURIComponent(id)}${extraPart}.json`;
    let text = await fetchText(listUrl, 8e3);
    if (!text && extraPart) {
      text = await fetchText(`${base}/subtitles/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`, 6e3);
    }
    if (!text) return [];
    try {
      return JSON.parse(text).subtitles || [];
    } catch {
      return [];
    }
  }));
  let n = 0;
  for (const list of lists) {
    for (const s of list) {
      if (!s || !s.url) continue;
      const lang = String(s.lang || "und").toLowerCase();
      if (cfg.langs.length && !cfg.langs.includes(lang)) continue;
      const token = encodeToken({ url: s.url, lang });
      n += 1;
      results.push({
        id: `styler-${lang}-${n}`,
        url: `${origin}${prefix}/sub/${token}`,
        lang,
        label: `Styler \xB7 ${lang}`
      });
    }
  }
  return json({ subtitles: results });
}
async function subtitleFileResponse(token, cfg) {
  if (token === "demo") {
    const out2 = transformSubtitleText(DEMO_SRT, cfg);
    return new Response(out2.text, {
      status: 200,
      headers: {
        "Content-Type": contentTypeFor(out2.format),
        "Content-Disposition": `inline; filename="demo.${out2.format}"`,
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=3600"
      }
    });
  }
  const payload = decodeToken(token);
  if (!payload || !payload.url || !/^https?:\/\//i.test(payload.url)) {
    return json({ error: "Invalid subtitle link" }, 400);
  }
  const key = `${token}:${encodeConfig(cfg)}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  const source = await fetchText(payload.url, 1e4);
  if (source === null) return json({ error: "Could not download subtitle file" }, 502);
  const out = transformSubtitleText(source, cfg);
  const res = new Response(out.text, {
    status: 200,
    headers: {
      "Content-Type": contentTypeFor(out.format),
      "Content-Disposition": `inline; filename="subtitle-${payload.lang}.${out.format}"`,
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=86400"
    }
  });
  cacheSet(key, res.clone());
  return res;
}
async function previewResponse(request) {
  let text = "";
  let cfg = validateConfig({});
  if (request.method === "POST") {
    try {
      const body = await request.json();
      text = String(body.text || "");
      cfg = validateConfig(body.config || {});
    } catch {
      return json({ error: "Invalid JSON body" }, 400);
    }
  } else {
    const u = new URL(request.url);
    text = u.searchParams.get("text") || "";
    const c = u.searchParams.get("config");
    if (c) cfg = decodeConfig(c);
  }
  if (!text) return json({ error: 'Provide ?text=... or POST {"text": "..."}' }, 400);
  const input = text.includes("-->") ? text : `1
00:00:01,000 --> 00:00:04,000
${text}
`;
  const out = transformSubtitleText(input, cfg);
  return json({ before: text, after: out.text, format: out.format });
}
function safeDecode(v) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}
async function handleRequest(request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const segments = url.pathname.split("/").filter(Boolean);
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "*"
      }
    });
  }
  let cfg = validateConfig({});
  let prefix = "";
  let rest = segments;
  const known = ["manifest.json", "subtitles", "sub", "configure", "preview"];
  if (segments.length >= 2 && known.includes(segments[1])) {
    cfg = decodeConfig(segments[0]);
    prefix = "/" + segments[0];
    rest = segments.slice(1);
  }
  if (rest.length === 0) {
    return html(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nuvio Subtitle Styler</title>
<body style="font-family:system-ui;background:#0f1115;color:#e8eaf0;max-width:640px;margin:0 auto;padding:24px">
<h1>\u{1F3AC} Nuvio Subtitle Styler</h1>
<p>Custom subtitle fonts for Nuvio TV + smart line fixing for TV and phone.</p>
<p><a style="color:#9fd0ff" href="/configure">Open settings \u2192</a></p>
<p style="color:#9aa3b2;font-size:13px">Install: copy your link from the settings page, then in Nuvio go to Settings \u2192 Content &amp; Discovery \u2192 Addons \u2192 Add by URL.</p>
</body>`);
  }
  if (rest[0] === "health") return json({ ok: true, addon: "nuvio-subtitle-styler", version: "1.0.0" });
  if (rest[0] === "configure") return html(getConfigureHtml(cfg, origin));
  if (rest[0] === "manifest.json") return json(getManifest(cfg));
  if (rest[0] === "preview") return previewResponse(request);
  if (rest[0] === "subtitles" && (rest.length === 3 || rest.length === 4)) {
    const rawId = rest.length === 3 ? rest[2].replace(/\.json$/i, "") : rest[2];
    const extra = rest.length === 4 ? rest[3].replace(/\.json$/i, "") : "";
    const id = safeDecode(rawId);
    return subtitlesResponse(rest[1], id, extra, cfg, prefix, origin);
  }
  if (rest[0] === "sub" && rest.length === 2) {
    return subtitleFileResponse(rest[1], cfg);
  }
  return json({ error: "Not found" }, 404);
}

// worker.js
var worker_default = {
  fetch(request) {
    return handleRequest(request);
  }
};
export {
  worker_default as default
};
