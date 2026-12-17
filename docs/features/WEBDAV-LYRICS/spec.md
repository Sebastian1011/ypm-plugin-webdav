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

Use indexed title and artist, plus album and duration when known. Remove bracketed website suffixes from album tags. Try a direct lookup for known durations; after a miss, allow one rate-limited search by title and verify candidates locally. Require the artist and title to match, preserving version markers. Allow a missing Latin subtitle or a Chinese band suffix variant only when album and duration corroborate the match. Require duration within two seconds when known, or a unique strict search match when unknown. Prefer an exact album to resolve ambiguity; skip unresolved ties. Do not retry service errors as misses. Use only bounded, timestamped synchronized lyrics. Treat service failures differently from a confirmed miss. Share pending lookups between the two entry points and keep a short, bounded result window. Apply ADR-002 for persistence and refresh the index after successful creation.

## Affected modules

`index.js` (lookup and playback), `dav.js` (conditional creation), `lrclib.js` (external service), plugin settings, locales, documentation and offline tests.

## Trade-offs and concerns

Strict matching can miss legitimate variants but reduces incorrect permanent saves. Filename-derived metadata can be sent for prefetched tracks. No WebDAV credentials, paths or audio go to LRCLIB. Keep successful lyrics cacheable by the host. With automatic lookup enabled, report missing lyrics as unavailable only at the public lyrics boundary: a successful empty object would persist in the host cache for up to 90 days. Diagnostics and direct callers may see this error; playback handles it as absent lyrics. Reuse confirmed misses in the bounded in-memory cache for up to five minutes. Failed requests are evicted, subject to rate limits. A manual rescan clears this window and invalidates the host's lyrics cache for the plugin, including older cached misses.

## Related ADRs

[ADR-002](../../decisions/ADR-002-webdav-lyrics-writes.md)

## Acceptance criteria

Offline tests demonstrate local precedence, conservative matching, bounded requests, opt-in, playback gating in both event orders, unchanged existing bytes, race and collision protection, and safe failure on read-only and redirecting servers.
