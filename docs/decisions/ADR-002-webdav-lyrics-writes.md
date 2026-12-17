---
adr: 002
status: accepted
feature: WEBDAV-LYRICS
superseded-by: None
---

# ADR-002: Create missing lyric sidecars only on actual playback

## Context

The host asks for lyrics during prefetch and from read-only tools. It may never play those tracks, or may play a cached result without asking for lyrics again. Several audio formats can share one sidecar name. Other clients can create a file after a directory was listed.

## Decision

Keep `lyrics` read-only. Require explicit opt-in and a `nowPlaying` event for this plugin's indexed track before saving an online match. Derive the `.lrc` path solely from the verified audio path. Check the parent listing and source again, reject ambiguous targets and use a create-only PUT with `If-None-Match: *`. Never redirect a write, replace a file or retry without the condition. Only mark the sidecar present after confirmed creation. Do not alter playlist write rules.

## Alternatives considered

Writing from `lyrics` would modify unplayed tracks. Checking existence without a conditional PUT leaves a race. Embedding lyrics would require replacing audio files.

## Consequences

Users can still see lyrics when saving fails. Strict checks may skip saves on incomplete listings, changed files or hosts with ambiguous responses. Concurrency protection requires a WebDAV server that honors HTTP preconditions. Prefetch can still send track metadata to the lyrics service when enabled.
