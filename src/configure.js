// src/configure.js
// Phone-friendly /configure page. The user only has a phone, so this page
// is one column, big buttons, plain language, and a live before/after
// preview. The preview uses a small standalone copy of the rewrap logic
// (the server is authoritative — see src/core.js).
//
// TV-first design: Nuvio on phones already has a custom-font feature,
// Nuvio TV does not. So the font picker here targets TV (ASS output),
// while phone mode defaults to plain SRT so it does not override the
// phone's own font setting. Rewrap + alignment work on both.

const PREVIEW_JS = `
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

export function getConfigureHtml(cfg, origin) {
  const initial = JSON.stringify(cfg);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nuvio Subtitle Styler — Settings</title>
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
  <h1>🎬 Nuvio Subtitle Styler</h1>
  <p class="sub">Nuvio on your phone already lets you pick a subtitle font — Nuvio TV does not. This addon adds custom fonts to TV, plus fixes subtitles that take 3 lines when 1 line is enough. Works on TV and phone. Follow the 4 steps — no coding needed.</p>

  <div class="card">
    <h2>Step 1 — TV font &amp; style</h2>
    <label>Which device will use these settings?</label>
    <div class="seg" id="deviceSeg">
      <button type="button" data-v="tv">📺 TV (needs custom font)</button>
      <button type="button" data-v="mobile">📱 Phone (already has font)</button>
    </div>
    <p>TV: uses Styled (ASS) subtitles so your chosen font shows on the TV. Phone: uses Plain (SRT) so it does not override the phone's own font feature — rewrap and alignment still apply.</p>
    <label>Subtitle style</label>
    <div class="seg" id="formatSeg">
      <button type="button" data-v="ass">Styled (ASS) — TV custom font</button>
      <button type="button" data-v="vtt">WebVTT</button>
      <button type="button" data-v="srt">Plain (SRT) — phone</button>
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
    <h2>Step 2 — Fix the 3-line problem (smart rewrap)</h2>
    <p>Short lines are joined back together if they fit. Long lines are split evenly. Try it in the preview below. This works on TV and phone.</p>
    <div class="row">
      <div><label>Max characters per line</label><input type="number" id="maxChars" min="10" max="120"></div>
      <div><label>Max lines per subtitle</label><input type="number" id="maxLines" min="1" max="4"></div>
    </div>
    <div class="check"><input type="checkbox" id="balance"><label style="margin:0">Balance lines evenly (recommended)</label></div>
    <div class="check"><input type="checkbox" id="keepSpeaker"><label style="margin:0">Keep speaker names (JOHN:) on their own line</label></div>
    <label>Timing offset (ms — use if subtitles are early/late)</label>
    <input type="number" id="offsetMs" min="-10000" max="10000">
    <div class="preview" style="margin-top:10px">
      <div class="before" id="pvBefore"></div>
      <div class="after" id="pvAfter"></div>
    </div>
    <label>Try your own line (optional)</label>
    <input type="text" id="pvInput" placeholder="Type a subtitle line to test…">
  </div>

  <div class="card">
    <h2>Step 3 — Where do subtitles come from?</h2>
    <p>This addon restyles subtitles from another subtitle addon. Paste its manifest link below (one per line). Example: <span class="hint">https://opensubtitles-v3.strem.io/manifest.json</span></p>
    <textarea id="upstream" placeholder="https://opensubtitles-v3.strem.io/manifest.json"></textarea>
    <label>Preferred languages (optional, e.g. eng, fil — leave empty for all)</label>
    <input type="text" id="langs" placeholder="eng">
  </div>

  <div class="card">
    <h2>Step 4 — Install in Nuvio</h2>
    <p>Your install link (it contains your settings):</p>
    <div class="urlbox" id="installUrl"></div>
    <button class="btn btn-primary" id="copyBtn" type="button">📋 Copy install link</button>
    <a class="btn btn-green" id="openBtn" href="#" target="_blank" rel="noopener">Open install link</a>
    <p class="hint">In Nuvio: <b>Settings → Content &amp; Discovery → Addons → Add by URL</b>, paste the link, tap Install. Use the same link on TV and phone. Then play a movie and open the subtitle menu (💬 icon).</p>
    <a class="btn btn-ghost" id="demoBtn" href="#" target="_blank" rel="noopener">▶ Test with demo subtitles (Big Buck Bunny)</a>
    <p class="hint" id="copyMsg"></p>
  </div>
  <p class="hint">TV gets the custom font via Styled (ASS) subtitles. Phones keep their own font feature (Plain SRT). Rewrap + alignment work everywhere because they change the subtitle text itself.</p>
</div>
<script>
var INITIAL = ${initial};
${PREVIEW_JS}
var DEFAULTS = {format:'ass',device:'tv',maxChars:42,maxWords:0,maxLines:2,balance:true,respectBreaks:false,keepSpeaker:true,breakLongWords:false,alignH:'center',alignV:'bottom',fontName:'Arial',fontSize:56,bold:false,italic:false,underline:false,primaryColor:'#FFFFFF',outlineColor:'#000000',outlineWidth:2,shadow:1,backColor:'#000000',backOpacity:0,offsetMs:0,minDurMs:800,maxDurMs:8000,mergeGapMs:0,cpsFix:false,cpsMax:25,stripAds:true,dedupe:true,upstream:[],langs:[]};
function $(id){return document.getElementById(id);}
function setSeg(id, val){ var b=$(id).querySelectorAll('button'); for(var i=0;i<b.length;i++){ b[i].classList.toggle('on', b[i].getAttribute('data-v')===val); } }
function getSeg(id){ var b=$(id).querySelectorAll('button.on'); return b.length?b[0].getAttribute('data-v'):null; }
function bindSeg(id, cb){ var b=$(id).querySelectorAll('button'); for(var i=0;i<b.length;i++){ b[i].addEventListener('click', function(){ setSeg(id, this.getAttribute('data-v')); cb(); }); } }
function fill(){
  setSeg('deviceSeg', INITIAL.device||'tv'); setSeg('formatSeg', INITIAL.format||'ass');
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
  c.device=getSeg('deviceSeg')||'tv'; c.format=getSeg('formatSeg')||'ass';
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
  // TV needs the custom font -> Styled ASS + large size.
  // Phone already has a font feature -> Plain SRT, leave fonts alone.
  if(getSeg('deviceSeg')==='tv'){ setSeg('formatSeg','ass'); if(Number($('fontSize').value)<48) $('fontSize').value=56; }
  else { setSeg('formatSeg','srt'); }
  refresh();
});
bindSeg('formatSeg', refresh);
['alignH','alignV','fontName','fontSize','primaryColor','outlineColor','bold','italic','maxChars','maxLines','balance','keepSpeaker','offsetMs','upstream','langs','pvInput'].forEach(function(id){
  $(id).addEventListener('input', refresh); $(id).addEventListener('change', refresh);
});
$('copyBtn').addEventListener('click', function(){
  var url=$('installUrl').textContent;
  function done(){ $('copyMsg').textContent='Copied! Now paste it in Nuvio → Addons → Add by URL.'; }
  if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(url).then(done, function(){ window.prompt('Copy this link:', url); }); }
  else { window.prompt('Copy this link:', url); }
});
fill(); refresh();
</script>
</body>
</html>`;
}
