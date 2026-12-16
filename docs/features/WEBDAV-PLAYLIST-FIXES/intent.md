---
feature: WEBDAV-PLAYLIST-FIXES
stage: intent
status: accepted
branch: fix/webdav-playlist-fixes
---

# Intent: Create playlists on restricted WebDAV shares and complete large scans

## Problem

A server can reject creating a folder at its virtual root. A second client can also create the same folder before the first one does. Large scans exhaust the host timer quota and miss metadata.

## Proposed outcome

Users can choose a writable location for new playlists without changing their library root. A concurrent folder creation should not prevent saving. Large scans should complete without timer exhaustion.

## Affected users and systems

YesPlayMusic WebDAV users, especially users with NAS shares and large libraries.

## Constraints

Keep existing playlists in place. Never write during scanning, fall back to a different folder, or overwrite a namesake.

## Out of scope

Remote configuration, permission changes, migrating existing files and server push.

## Open questions

None
