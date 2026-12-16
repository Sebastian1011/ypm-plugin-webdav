---
feature: WEBDAV-PLAYLISTS
stage: intent
status: accepted
branch: feat/webdav-playlists
---

# Intent: Playlists on a WebDAV music source

## Problem

The library ignores playlist files. Users cannot play their curated order, save edits across devices or readily find the rescan action.

## Proposed outcome

Users can browse, play, create and edit remote playlists and request a rescan without restarting the app.

## Affected users and systems

YesPlayMusic users and their configured WebDAV server.

## Constraints

Keep ordinary use read-only. Never guess which track a path means or silently discard unknown entries or concurrent edits.

## Out of scope

Server push, background polling, cross-source import, renaming or deleting files.

## Open questions

None
