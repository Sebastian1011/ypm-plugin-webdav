# WebDAV for YesPlayMusic

English · [简体中文](README.zh-CN.md)

Official WebDAV music source plugin for [YesPlayMusic](https://github.com/qier222/YesPlayMusic) (3.1.0 or later). Plays the music on a WebDAV server (a NAS, Nextcloud, rclone, OpenList / AList…) as a library.

## Installation

- **Option 1 (Recommended)**: Open YesPlayMusic → **Settings → Plugins → Official Plugins**, then install **WebDAV**.
- **Option 2**: Open **Settings → Plugins → Install Plugin** and paste `github.com/qier222/ypm-plugin-webdav`.

## Configuration

1. In **Settings → Plugins → WebDAV → ⋯ → Plugin Settings…**, fill in:
   - **WebDAV address**: can point straight at your music folder, e.g. `http://192.168.1.2:5005/music`
   - **Username** and **Password**
2. Switch to **WebDAV** in Music Source. The first scan walks the whole folder; the library fills in as it goes.

### OpenList / AList

- Use `http://server:5244/dav`, optionally followed by the music folder, e.g. `http://server:5244/dav/drive/Music`.
- The account needs the "WebDAV read" permission.
- Cloud drive storages default to the "302 redirect" WebDAV policy, which sends files to the drive's own links. The plugin only reads music from your server, so it can't read those files' tags and names them after their folders and files (playback still works). For full tags, covers and lyrics, set the storage's WebDAV policy to "Native proxy" then press "Test Connection" in Settings → Plugins → WebDAV to scan again. Audio then streams through the OpenList server.

## Features

- Reads tags from MP3, FLAC, M4A, OGG, Opus, WAV, AIFF, APE and WavPack (ID3v2 / ID3v1, Vorbis comments, MP4, APEv2), including old GBK-encoded Chinese tags
- Reads only the tags, with Range requests, never whole songs; later scans only read new and changed files
- Album covers from `cover.jpg`, `folder.jpg` etc. or embedded in the tags, saved locally so images never need the password
- Lyrics from a matching `.lrc` (and `.trans.lrc` translation, UTF-8 or GBK), or timed lyrics embedded in the tags
- Library, search, album, artist and playlist pages
- Skips folders starting with `.` and Synology's `@eaDir`, `#recycle` and the like

### Automatic lyrics

Enable **Look up missing lyrics and save them to WebDAV** in plugin settings (off by default). Review the new `lrclib.net` network permission when updating.

- The plugin checks a matching `.lrc` first, then embedded timed lyrics. If neither is usable it queries [LRCLIB](https://lrclib.net/) with the title, artist, album and duration, which may be inferred from file and folder names. Queue prefetch can send this metadata too, but never the WebDAV address, path, credentials or audio.
- With a known duration, the plugin removes bracketed website suffixes from album names and tries an exact lookup first. On a miss, it searches once by title and checks the artist and duration locally. A missing English subtitle or a Chinese band suffix variant is accepted only with a matching album and a duration within two seconds. Unresolved ties are skipped.
- Only actual playback can create a file: for `Music/Song.flac` the only target is `Music/Song.lrc` (UTF-8). Skipped prefetches never write. Missing titles or artists, ambiguous versions and plain text alone do not qualify.
- Saving requires write access and a server that enforces `If-None-Match: *`. Audio and existing lyrics are never edited. Matches can still display on read-only shares, if multiple audio formats share a name, or if safe creation cannot be confirmed. Leave the option off on servers that ignore conditional requests.
- With lookup enabled, misses stay in plugin memory for at most five minutes. The next load after expiry retries the lookup; there is no polling. Network failures aren't cached, and rate limits are respected. “No synchronized lyrics found” in diagnostics doesn't affect playback.
- After upgrading, right-click a WebDAV track and choose **Rescan library**. Once the scan finishes, switch away from the track and back to clear any misses cached by older versions.

### Playlists

Open `.m3u`, `.m3u8`, `.pls` and `.xspf` files (up to 2 MiB) in **Library → Playlists** or search by filename. Playlists preserve order and duplicates. Only indexed tracks play; the plugin never fetches external links from a playlist. For a library at `https://nas/dav/music`, entries `../Album/Song.flac`, `/Album/Song.flac` and `https://nas/dav/music/Album/Song.flac` in `Playlists/Commute.m3u8` all refer to the same track. Paths must match exactly; the plugin doesn't guess drive or NAS prefixes.

- Right-click a WebDAV track → **Add to playlist** to create `Name.m3u8` or add it to an existing playlist. Creating and adding the first song are separate operations; a failed addition can leave an empty playlist.
- **Playlist folder** in plugin settings is relative to the WebDAV address. Leave it blank for `/Playlists`. If the NAS root is read-only (HTTP 405 on folder creation), use `/music/Playlists` for `https://nas` or leave it blank for `https://nas/music`. The parent must exist. The plugin only creates the last folder and won't overwrite an existing file. This setting doesn't change the library root or move existing playlists.
- Remove tracks or drag to reorder on the playlist page. Removing a repeated song asks before removing all occurrences. This never deletes audio files. Editing requires WebDAV write access. Scans and connection tests never write to the server. Playback only writes if automatic lyrics are enabled.
- Edits keep the original format, unmatched entries and metadata. Files that can't be safely rewritten (e.g. non-UTF-8, HLS or unsupported extensions) are read-only. The plugin rereads before editing and uses conditional writes with strong ETags. Without one, content comparison cannot prevent a concurrent edit between the check and the write. On conflict, rescan and reopen the playlist before editing.

### Refreshing the library

- **Manually:** Right-click any WebDAV track → **Rescan library**. Even with an empty library, **Test Connection** in plugin settings counts the folders and songs at the address and starts a background scan if the address, username and password match the saved values. Reopen the library or playlist after scanning.
- **Automatically:** The first account or library access after startup starts a scan. Once the last scan is over an hour old, the next access triggers another scan. This isn't a timer or a server push subscription.

## Development

`test/` has scripts that run the plugin under Node; `test/host.mjs` stands in for the app's `host` object:

```sh
node test/try.mjs "http://127.0.0.1:5244/dav/Music" user password      # scan and print the library
node test/rescan.mjs "http://127.0.0.1:5244/dav/Music" user password   # a scan, then a rescan via Test Connection: requests and bytes
node test/errors.mjs "http://127.0.0.1:5244/dav/Music" user password   # messages for common setup mistakes
```

`gbk.js` comes from `node tools/gen-gbk.mjs > gbk.js`, `locales/` from `node tools/locales.mjs`, and the icon's source is `tools/icon.swift`.

## License

[MIT](LICENSE)
