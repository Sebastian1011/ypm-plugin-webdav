---
adr: 001
status: accepted
feature: WEBDAV-PLAYLISTS
superseded-by: None
---

# ADR-001: Bound WebDAV playlist writes to explicit, version-checked edits

## Context

Editing one song replaces an entire remote document. Other applications can change it, some servers omit validators, and the visible tracks are only a subset of the file.

## Decision

Only explicit creation and editing may write. Create under Playlists with a no-overwrite precondition. For edits reread the indexed document, check its baseline, preserve original structure and unmatched entries, and use If-Match with a strong ETag. Without one, compare content immediately before writing. Never follow write redirects or retry a failed precondition unconditionally. Publish the new index only on success.

## Alternatives considered

Rebuilding from displayed tracks loses metadata and unresolvable tracks. Requiring strong ETags excludes servers without validators. Blind overwrites lose changes from other devices.

## Consequences

Unsupported documents remain read-only. Conflicts require reloading the playlist. Compatibility mode cannot prevent a change between the last read and PUT. Servers must honor conditional requests. Creation and adding the first song are separate host operations.
