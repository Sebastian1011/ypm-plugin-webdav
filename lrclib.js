// Only song metadata crosses this boundary, never a DAV URL or its headers.
import { timedFetch } from "./dav.js";
import { fold } from "./util.js";

export function usableLyrics(text) {
  if (typeof text !== "string") return false;
  for (const row of text.split("\n")) {
    const line = row.trim();
    const rest = line.replace(/^(?:\[\d{1,3}:[0-5]?\d(?:[.:]\d{1,3})?\]\s*)+/, "");
    if (rest !== line && rest.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, "").trim()) return true;
  }
  return false;
}

const cleanAlbum = (s) => (s || "").replace(/\s*[[【(（]\s*(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/[^\]】)）]*)?\s*[\]】)）]\s*$/i, "").trim();
const bandName = (s) => fold(s).replace(/([\u3400-\u9fff])\s*(?:乐队|樂隊)$/, "$1");
const version = /\b(?:live|remix|mix|edit|demo|cover|version|ver|acoustic|instrumental|remaster(?:ed)?|feat|ft|karaoke|unplugged|radio|extended|session|reprise)\b|现场|現場|演唱会|演唱會/i;

// Search a bilingual title by its Chinese part, but never remove a version.
function searchTitle(title) {
  if (version.test(title)) return title;
  return title.replace(/([\u3400-\u9fff])(?:\s+[-–—]?\s*|\s*[(（])[a-z][a-z .&'’-]*[)）]?$/i, "$1");
}

function selectLyrics(rows, { title, artist, album, ms }) {
  const sameAlbum = (x) => album && fold(cleanAlbum(x.albumName)) === fold(album);
  let matches = rows.filter((x) => {
    if (!x || typeof x.trackName !== "string" || typeof x.artistName !== "string") return false;
    if (ms && (!Number.isFinite(x.duration) || Math.abs(x.duration - ms / 1000) > 2)) return false;
    if (!ms && album && !sameAlbum(x)) return false;
    if (album && !sameAlbum(x) && version.test(x.albumName || "")) return false;
    const sameTitle = fold(x.trackName) === fold(title);
    if (sameTitle && fold(x.artistName) === fold(artist)) return true;
    // Relax spelling only with independent evidence for the same recording.
    return ms && sameAlbum(x) && bandName(x.artistName) === bandName(artist) &&
      (sameTitle || fold(x.trackName) === fold(searchTitle(title)) || fold(searchTitle(x.trackName)) === fold(title));
  });
  if (matches.length > 1 && matches.some(sameAlbum)) matches = matches.filter(sameAlbum);
  if (matches.length !== 1 || matches[0].instrumental) return "";
  const text = matches[0].syncedLyrics;
  if (typeof text !== "string" || text.length > 2 << 20 || new TextEncoder().encode(text).length > 2 << 20) return "";
  return usableLyrics(text) ? text : "";
}

// The host may prefetch five songs together. Both requests share the same
// rate limit, queue deadline and permission check.
let pending = Promise.resolve(), next = 0, blocked = 0;

export function lookupLyrics({ title, artist, album, ms }, current) {
  if (!fold(title) || !fold(artist)) return "";
  const song = { title: title.trim(), artist: artist.trim(), album: cleanAlbum(album), ms };
  const duration = Math.round(ms / 1000);
  if (ms > 0 && !(duration >= 1 && duration <= 3600)) return "";
  const params = new URLSearchParams({ track_name: song.title, artist_name: song.artist });
  if (song.album) params.set("album_name", song.album);
  if (duration) params.set("duration", duration);
  const deadline = Date.now() + 12000;
  const job = pending.then(async () => {
    for (const endpoint of duration ? ["get", "search"] : ["search"]) {
      const delay = next - Date.now();
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      if (Date.now() < blocked || Date.now() > deadline || !current()) throw new Error("Lyrics lookup deferred");
      const query = duration && endpoint === "search" ? new URLSearchParams({ track_name: searchTitle(song.title) }) : params;
      try {
        const rows = await request(endpoint, query);
        const text = selectLyrics(rows, song);
        if (text) return text;
      } finally {
        next = Date.now() + 250;
      }
    }
    return "";
  });
  pending = job.catch(() => {});
  return job;
}

async function request(endpoint, params) {
  const url = `https://lrclib.net/api/${endpoint}?${params}`;
  const res = await timedFetch(url, {
    timeout: 5000, redirect: "error",
    headers: { "Lrclib-Client": "WebDAV Lyrics v0.3.1 (https://github.com/qier222/ypm-plugin-webdav)" },
  });
  if (res.status === 404) return [];
  if (res.status === 429 || res.status === 503) {
    const seconds = Number(res.headers.get("retry-after")) || 60;
    blocked = Date.now() + Math.max(1, seconds) * (1000 + Math.random() * 200);
  }
  if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) throw new Error(`Lyrics service: HTTP ${res.status}`);
  const body = await res.json();
  if (endpoint === "get") return [body];
  if (!Array.isArray(body)) throw new Error("Invalid lyrics search response");
  return body;
}
