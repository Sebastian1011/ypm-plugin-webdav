---
feature: WEBDAV-LYRICS
stage: spec
status: accepted
branch: feat/webdav-lyrics
---

# Spec: WebDAV synchronized lyrics fallback

## Requirements

Default off. Preserve existing sidecars, translations and timed tags. If they supply no usable lyrics, look up a confident match on LRCLIB. Display the result even on read-only servers. Save only on actual playback, never during a scan, prefetch or standalone lyrics request.

## Design

Use indexed title and artist, plus album and duration when known. Compare normalized names without dropping version markers. Require duration within two seconds when known, or a unique search match when unknown. Use only bounded, timestamped synchronized lyrics. Treat service failures differently from a confirmed miss. Share pending lookups between the two entry points and keep a short, bounded result window. Apply ADR-002 for persistence and refresh the index after successful creation.

## Affected modules

`index.js` (lookup and playback), `dav.js` (conditional creation), `lrclib.js` (external service), plugin settings, locales, documentation and offline tests.

## Trade-offs and concerns

Strict matching can miss legitimate variants but reduces incorrect permanent saves. Filename-derived metadata can be sent for prefetched tracks. No WebDAV credentials, paths or audio go to LRCLIB. The host may cache lyrics across sessions; a manual rescan refreshes the lyrics cache with this option enabled.

## Related ADRs

[ADR-002](../../decisions/ADR-002-webdav-lyrics-writes.md)

## Acceptance criteria

Offline tests demonstrate local precedence, conservative matching, bounded requests, opt-in, playback gating in both event orders, unchanged existing bytes, race and collision protection, and safe failure on read-only and redirecting servers.
