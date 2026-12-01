// src/manifest.js
// Stremio-protocol manifest. Nuvio installs addons by this manifest URL:
//   https://<your-host>/<config>/manifest.json
// The /configure page builds that URL with the user's settings baked in.

export function getManifest(cfg) {
  const summary = cfg
    ? ` Rewrap ${cfg.maxChars} chars/line, ${cfg.maxLines} line(s), ${cfg.alignH}/${cfg.alignV}, ${cfg.format.toUpperCase()}.`
    : '';
  return {
    id: 'org.anpark.nuvio-subtitle-styler',
    version: '1.1.0',
    name: 'Nuvio Subtitle Styler',
    description:
      'Fixes subtitles that break into 3 lines when 1 line is enough (max characters per line, max lines), adds left/center/right alignment, timing offset and ad removal. Works with Nuvio\'s own subtitle settings (font, size, colors). Uses OpenSubtitles by default — just install.' +
      summary,
    types: ['movie', 'series'],
    resources: [
      { name: 'subtitles', types: ['movie', 'series'], idPrefixes: ['tt', 'tmdb:', 'kitsu:'] },
    ],
    behaviorHints: { configurable: true, configurationRequired: false },
    // Native config UI (Stremio/Nuvio can render these). The full
    // settings page lives at /configure.
    config: [
      { key: 'format', type: 'text', title: 'Output format: ass (styled font) | vtt | srt' },
      { key: 'maxChars', type: 'text', title: 'Max characters per line (e.g. 42)' },
      { key: 'maxLines', type: 'text', title: 'Max lines per subtitle (1–3)' },
      { key: 'alignH', type: 'text', title: 'Horizontal alignment: left | center | right' },
      { key: 'alignV', type: 'text', title: 'Vertical position: bottom | middle | top' },
      { key: 'fontName', type: 'text', title: 'Font name (must be installed on your device)' },
      { key: 'fontSize', type: 'text', title: 'Font size (ASS, e.g. 48)' },
      { key: 'offsetMs', type: 'text', title: 'Timing offset in ms (e.g. 500 = later)' },
      { key: 'upstream', type: 'text', title: 'Upstream subtitle addon manifest URL(s), comma separated' },
    ],
  };
}
