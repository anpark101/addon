# Nuvio Subtitle Styler

A subtitle addon for **Nuvio TV and Nuvio on phones** (it also works in Stremio).

## What it does

- **Custom subtitle font on TV.** Nuvio TV has no font option (phones already do). This addon sends styled (ASS) subtitles to the TV with your font, size, colors, bold/italic and outline. See [docs/FONT-GUIDE-TV.md](docs/FONT-GUIDE-TV.md).
- **Fixes the 3-line problem.** A short line of dialogue split over 3 lines gets joined back into 1 line. Long lines are split evenly. You choose the **maximum characters per line** and **maximum lines**.
- **Alignment.** Left, center or right, and bottom, middle or top.
- **More options:**
  - Timing offset, for subtitles that show up early or late
  - Minimum and maximum time on screen
  - Removes "Downloaded from…" ad lines
  - Removes duplicate lines
  - Keeps speaker names (like `JOHN:`) on their own line
  - Language filter

Phones keep their own font setting. Choose **📱 Phone** on the settings page and the addon sends plain SRT, so only line fixing, alignment and timing are applied.

## How it works

Nuvio *plugins* can only find video streams. They can't change subtitles. So this is a **subtitles addon**, the same kind Nuvio installs from a link. It downloads subtitles from another subtitle addon you already use (for example OpenSubtitles), fixes and restyles them, and gives them to Nuvio.

## Install (phone only, no coding)

### Deploy from GitHub (recommended, done once)

GitHub puts the addon on Cloudflare for you, and does it again every time this branch changes. Nothing is merged into `main`. You only need to give GitHub a Cloudflare key, once:

1. **Get a Cloudflare key.** Go to **dash.cloudflare.com → My Profile → API Tokens → Create Token**. Next to **Edit Cloudflare Workers**, tap **Use template**, then **Continue to summary → Create Token**. Copy the key it shows you.
2. **Give the key to GitHub.** On github.com, open this repo and go to **Settings → Secrets and variables → Actions → New repository secret**. For the name, type `CLOUDFLARE_API_TOKEN`. For the value, paste the key. Tap **Add secret**.
3. **Start the deploy.** Open the **Actions** tab, tap the latest **Deploy addon to Cloudflare** run, then tap **Re-run jobs**.
4. When it shows ✅, the run's summary shows your settings link (`https://addon.<you>.workers.dev/configure`).

If the deploy says you need a workers.dev subdomain, open **Workers & Pages** in Cloudflare once and choose a subdomain name. Then re-run.

### Other ways (no GitHub key needed)

- **Copy and paste:** copy the one-file version (`cloudflare-worker.js`) into a "Hello World" Worker.
- **Import a repository:** import the repo in Cloudflare, then go to **Settings → Build → Branch control** and choose `arena/81a9c0d2-addon`.

### After it is deployed (just install, no settings page needed)

1. In Nuvio, go to **Settings → Addons → Add by URL** and paste `https://<your-worker-url>/manifest.json`. That's it: it uses OpenSubtitles and the default line fixing (42 characters, 2 lines max).
2. Play something, open the subtitles menu, and pick a subtitle from **Nuvio Subtitle Styler**.
3. *(Optional)* To change the characters per line, alignment or timing, open `https://<your-worker-url>/configure`, then copy and install that link instead.

Nuvio's own **Settings → Playback → Subtitles** (font, size, colors, outline) still apply on top. **Custom font on TV:** Nuvio TV **1.2.0-beta.2 and newer** can import a font from your phone in its subtitle settings. The stable 1.1.1 can't.

### Why these options can't appear inside Nuvio's own settings

Nuvio addons and plugins can't add items to the app's settings screens. Only the Nuvio developers can, by changing the app itself. The addon's options live in its install link instead.

**Test it:** search for *Big Buck Bunny* (tt1254207). A demo subtitle shows the 3-line fix.

## For developers

```
npm start          # node server.js on port 7000 (no dependencies)
npm test           # 10 tests
npm run build:worker  # rebuilds cloudflare-worker.js (the one-file version) from src/
```

| File | Purpose |
|---|---|
| `src/core.js` | Reads SRT, VTT and ASS files; line fixing; timing; writes SRT, VTT and ASS |
| `src/addon.js` | Web routes (shared by the Node and Workers versions) |
| `src/configure.js` | Phone-friendly settings page |
| `server.js` / `worker.js` | Node and Cloudflare Workers entry points |
| `cloudflare-worker.js` | All of `src/` bundled into one file, for copying into Cloudflare |

Routes:

- `/configure`
- `/:config/manifest.json`
- `/:config/subtitles/:type/:id.json`
- `/:config/sub/:token`
- `/preview?text=…`
- `/health`

All settings are stored in the install link itself, so nothing is saved on the server.
