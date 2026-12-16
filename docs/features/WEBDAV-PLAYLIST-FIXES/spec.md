---
feature: WEBDAV-PLAYLIST-FIXES
stage: spec
status: accepted
branch: fix/webdav-playlist-fixes
---

# Spec: Playlist folder selection, creation races and timer cleanup

## Requirements

Default to Playlists under the configured library. Allow a library-relative folder for new playlists, including /music/Playlists. Keep current track IDs and search scope. Only create the final folder. A 405 is not proof the folder exists. Release each network timer when its request settles.

## Design

Validate the new setting at creation only. Check the parent listing, create a missing leaf on explicit request, and use PROPFIND after a 405 to verify a collection at the exact path and check for duplicate files. Continue to use If-None-Match. Retain 20 s and 45 s timeouts with explicit cancellation for listings, playback probes, reads and writes.

## Affected modules

index.js, dav.js, plugin.json, tools/locales.mjs, locales and both READMEs. Tests use the in-memory WebDAV host.

## Trade-offs and concerns

The parent must exist. A genuine server restriction still fails rather than redirecting data to another location. No timer should accumulate across sequential requests.

## Related ADRs

[ADR-001](../../decisions/ADR-001-webdav-playlist-writes.md): same explicit-write and conflict rules, with Playlists as the default location.

## Acceptance criteria

Offline tests cover custom and default paths, invalid inputs, direct verification after 405, duplicate protection, failed requests, timeouts and the host limit of 1,000 timers.
