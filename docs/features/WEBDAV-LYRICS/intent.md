---
feature: WEBDAV-LYRICS
stage: intent
status: accepted
branch: feat/webdav-lyrics
---

# Intent: Find and save missing lyrics for WebDAV music

## Problem

Listeners with missing lyrics have to search for a synchronized copy and upload it by hand for each song. A recording can be listed under a shorter title or a slightly different band name, and album tags sometimes include a download site's address. These variations should not hide a clearly identifiable match.

## Proposed outcome

With explicit opt-in, display matching lyrics automatically and save a new copy beside the song once playback starts. Prefer existing lyrics on subsequent listens. When none are available, allow a future listen to find newly published lyrics without making repeated requests in quick succession.

## Affected users and systems

WebDAV listeners, their music servers and the external lyrics service.

## Constraints

Never overwrite audio, lyrics or other files. Never save for a skipped or merely previewed queue entry. A read-only library must remain playable. Do not disclose credentials or library paths.

## Out of scope

Other music sources, batch retrieval, audio tag editing, translation generation and host changes.

## Open questions

None
