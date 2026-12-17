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

// The host may prefetch five songs together. Space requests out and never
// keep sending queued requests after the service asks us to back off.
let pending = Promise.resolve(), next = 0, blocked = 0;

export function lookupLyrics({ title, artist, album, ms }, current) {
  if (!fold(title) || !fold(artist)) return "";
  const deadline = Date.now() + 12000;
  const job = pending.then(async () => {
    const delay = next - Date.now();
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    if (Date.now() < blocked || Date.now() > deadline || !current()) throw new Error("Lyrics lookup deferred");
    try {
      return await query(title, artist, album, ms);
    } finally {
      next = Date.now() + 250;
    }
  });
  pending = job.catch(() => {});
  return job;
}

async function query(title, artist, album, ms) {
  const params = new URLSearchParams({ track_name: title, artist_name: artist });
  if (album) params.set("album_name", album);
  const duration = Math.round(ms / 1000);
  if (ms > 0 && !(duration >= 1 && duration <= 3600)) return "";
  if (duration) params.set("duration", duration);
  const url = `https://lrclib.net/api/${duration ? "get" : "search"}?${params}`;
  const res = await timedFetch(url, {
    timeout: 5000, redirect: "error",
    headers: { "Lrclib-Client": "WebDAV Lyrics v0.3.0 (https://github.com/qier222/ypm-plugin-webdav)" },
  });
  if (res.status === 404) return "";
  if (res.status === 429 || res.status === 503) {
    const seconds = Number(res.headers.get("retry-after")) || 60;
    blocked = Date.now() + Math.max(1, seconds) * (1000 + Math.random() * 200);
  }
  if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) throw new Error(`Lyrics service: HTTP ${res.status}`);
  const body = await res.json();
  if (!duration && !Array.isArray(body)) throw new Error("Invalid lyrics search response");
  const matches = (duration ? [body] : body).filter((x) =>
    fold(x?.trackName) === fold(title) && fold(x.artistName) === fold(artist) &&
    (duration ? Number.isFinite(x.duration) && Math.abs(x.duration - ms / 1000) <= 2 : !album || fold(x.albumName) === fold(album)));
  if (matches.length !== 1 || matches[0].instrumental) return "";
  const text = matches[0].syncedLyrics;
  if (typeof text !== "string" || text.length > 2 << 20 || new TextEncoder().encode(text).length > 2 << 20) return "";
  return usableLyrics(text) ? text : "";
}
