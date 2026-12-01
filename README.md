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

When you import a GitHub repo, Cloudflare always uses the repo's main branch, and you can't pick another one at that point. Use **Option A**, which doesn't need a branch at all.

### Option A: Copy and paste one file (recommended)

1. Open this link on your phone. It's the whole addon in one file:
   `https://raw.githubusercontent.com/anpark101/addon/arena/81a9c0d2-addon/cloudflare-worker.js`
   Long-press the text, tap **Select all**, then tap **Copy**.
2. Go to **dash.cloudflare.com**, then **Workers & Pages → Create → Start with Hello World** (not "Import a repository"). Tap **Deploy**.
3. Tap **Edit code**. Delete all the sample code: long-press, tap **Select all**, then delete. Paste the file you copied and tap **Deploy**.
4. Your addon is now live at `https://<worker-name>.<you>.workers.dev`.

### Option B: You already tried "Import a repository"

1. Open your Worker, then go to **Settings → Build → Branch control**.
2. Change **Production branch** to `arena/81a9c0d2-addon` and save.
3. Go to **Deployments** and tap **Retry build**. Or push any change to the branch. The first build from `main` fails, which is expected, because `main` only has the README.

### Then, for both options

1. Open `https://<your-worker-url>/configure` on your phone.
2. Choose **📺 TV**, then a font, alignment and characters per line. Paste a subtitle source link, like `https://opensubtitles-v3.strem.io/manifest.json`.
3. Tap **Copy install link**.
4. In Nuvio, go to **Settings → Content & Discovery → Addons → Add by URL**. Paste the link and tap Install. Use the same link on TV and phone, or make a separate "Phone" link.
5. Play something, open the subtitles menu, and pick a subtitle labeled **Styler · eng**.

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
