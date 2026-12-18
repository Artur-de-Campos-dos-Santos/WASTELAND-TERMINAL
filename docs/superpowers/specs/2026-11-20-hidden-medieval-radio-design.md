# Hidden Medieval Radio Station

> **Implementation type:** Client-side playback, isolated from the server-authoritative station
> **Date:** 2026-11-20

## Overview

Add a hidden second station, **Rádio Medieval**, to the `/radio` page. It plays jaunty
medieval music from a dedicated folder, shuffled, with no news blocks and no DJ audio.
It is invisible in the station list unless the page is opened as:

```
/radio?station=medieval
```

The existing **Rádio Delta Roots** behavior is untouched. The hidden station does not use
the socket connection or the `RadioStateMachine`; playback is local to the browser. Two
viewers with the parameter are not synchronized, which is acceptable for a one-off easter egg.

## Activation

- `public/radio/radio.js` reads `new URLSearchParams(location.search).get("station")`.
- `medieval` selects the hidden station. Any other value (or none) keeps current behavior.
- When active:
  - the station list gains a third entry, `<li>` "Rádio Medieval", checked and selectable; it is
    injected by JS, so it does not exist in the HTML and cannot be reached without the parameter;
  - `#overlay-sub` shows "RÁDIO MEDIEVAL" and `document.title` becomes "Rádio Medieval";
  - the DJ line reads "O Trovador".
- Selecting the Delta Roots entry while the medieval station is active navigates to `/radio`
  (plain reload), which restores the normal server-driven station. No in-page station hand-off
  logic is added; the parameter page is a one-off.

## Playlist Endpoint

New route `GET /api/radio/:station` in `server/routes/radio.js`, mounted in `server/server.js`.

- Station whitelist, not user-supplied paths:

  | station | folder |
  |---------|--------|
  | `medieval` | `public/radio/music-medieval` |

- Any other station → `404 { error: "Unknown station" }`. This prevents path traversal.
- Response: `{ tracks: [{ title, filePath }] }`, where `title` is the filename without extension
  and `filePath` is `/radio/music-medieval/<encoded filename>`.
- Accepted extensions: `.m4a`, `.mp3`, `.ogg`, `.wav`, `.flac`.
- Missing or empty folder → `{ tracks: [] }` (200), never a 500.
- Directory listing happens per request, so adding files requires no code change or restart.

## Playback

In `radio.js`, when the medieval station is active:

- On overlay click: fetch the playlist, shuffle it, play the first track.
- `ended` → next track. When the shuffled queue is exhausted, reshuffle and continue.
- 240 s fallback timer per track, mirroring `playPendingSong` in `server/radio.js`, so a corrupt
  file cannot stall the station. Timer is cleared on `play()` and on `ended`.
- `title` is shown in `#track-title`; `#track-type` stays empty (no news/DJ labels).
- Empty playlist → `#track-title` shows "Aguardando..." and a console warning is logged.
- Fetch failure → same idle state, error logged, no exception.

## Files

| File | Change |
|------|--------|
| `server/routes/radio.js` | new — playlist route with station whitelist |
| `server/server.js` | mount `/api/radio` |
| `public/radio/radio.js` | station mode branch, medieval player |
| `public/radio/index.html` | no markup change; station entry injected by JS |
| `public/radio/music-medieval/README.md` | new — public-domain sourcing + file naming rule |

## Public-domain music sources

- **Musopen** (musopen.org) — PD classical/early recordings, direct downloads.
- **IMSLP** (imslp.org) — scores and some PD recordings; check each recording's license.
- **Wikimedia Commons** — PD/CC early music, often with clear license text.
- **Free Music Archive** — filter by CC0/PD.

File naming: `Artist - Title.m4a` (or `.mp3`); the filename becomes the on-screen title. Keep
period instruments and jaunty tempos — estampies, branles, saltarellos, trouvère songs.

## Verification

1. `curl -s localhost:3000/api/radio/medieval` → `{ "tracks": [...] }`.
2. `curl -s localhost:3000/api/radio/..%2f..%2fconfig` → 404.
3. `/radio` → station list has two entries; Delta Roots plays as before.
4. `/radio?station=medieval` → three entries, "Rádio Medieval" checked, overlay says RÁDIO MEDIEVAL.
5. With two files in the folder, tracks advance on end and loop after the shuffle is exhausted.
