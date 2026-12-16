---
feature: WEBDAV-PLAYLISTS
stage: spec
status: accepted
branch: feat/webdav-playlists
---

# Spec: WebDAV playlists and manual refresh

## Requirements

Index M3U, M3U8, PLS and XSPF alongside audio. Expose search, library, playlists and playlist detail. Support creating M3U8 and adding, removing and reordering tracks in safely editable files. Provide a song context menu rescan and explain Test Connection.

## Design

Resolve references within the configured library only and preserve duplicates and order. Match relative paths, root-relative paths and same-origin URLs under the configured root exactly. Rejoin references when audio changes. Apply edits to the original document per ADR-001. Confirm before removing all copies of a repeated song. Refresh library and playlist caches after a successful scan or edit.

## Affected modules

index.js: scan, index and host operations; playlists.js: formats and references; dav.js: filesystem operations; plugin.json and locales: help and messages.

## Trade-offs and concerns

Unreadable playlists must not prevent audio scans. Do not attempt destructive conversions. Standard WebDAV has no portable push notification; keep the existing startup and access-triggered scans. The host exposes a track menu, not a customizable settings button.

## Related ADRs

[ADR-001](../../decisions/ADR-001-webdav-playlist-writes.md)

## Acceptance criteria

Offline tests demonstrate all four formats, incremental scans, exact matching, metadata-preserving edits, duplicate handling, failed writes, concurrent changes, and no writes on read paths.
