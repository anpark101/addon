# Custom subtitle font on Nuvio TV

Nuvio on phones already has a subtitle font option. Nuvio TV doesn't. This addon fills that gap: it sends **Styled (ASS)** subtitles to the TV with your font name written into them.

## How it works

1. On the settings page (`/configure`), pick **📺 TV**. That selects **Styled (ASS)**.
2. Type a font name, like `Roboto`, `Noto Sans` or `Verdana`.
3. The TV player draws the subtitles in that font **if the font is on the TV**. If it isn't, the player uses its own default font. Line fixing and alignment still work either way.

## Step 1: Try a font your TV already has

Most Android TV, Google TV and Fire TV devices already have these:

- `Roboto` (the Android default)
- `Noto Sans`
- `Droid Sans`
- `sans-serif`, `serif` and `monospace`

Try one of these first. You don't need to install anything.

## Step 2 (optional): Use a font your TV doesn't have

Many TV players load fonts from a `fonts` folder on the TV's storage:

1. On your phone, download a `.ttf` font file (for example from fonts.google.com).
2. Move the file to the TV with one of these:
   - **Send Files to TV** (a free app, installed on both phone and TV), or
   - The **Downloader** app on Fire TV (open a direct link to the `.ttf` file).
3. Put the file in a folder named `fonts` on the TV's internal storage (`/sdcard/fonts/`).
4. On the settings page, type the font's **exact family name** (the name shown in the font's preview, like `Comic Neue`). Then copy your new install link and reinstall the addon in Nuvio.

## If the font still doesn't change

Some TV players ignore fonts in ASS subtitles. In that case:

- Try **WebVTT** on the settings page. Alignment still works there.
- Check Nuvio TV's player settings. If you can switch the player (for example to ExoPlayer or MPV), MPV-based players support ASS fonts best.
- Line fixing, line count, alignment, timing and removing ads always work, because they change the subtitle text itself.
