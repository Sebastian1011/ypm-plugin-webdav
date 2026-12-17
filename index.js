// WebDAV for YesPlayMusic: plays the music on any WebDAV server (a NAS,
// Nextcloud, rclone, OpenList / AList through /dav…) like a local library.
//
// The plugin walks the folders, reads each audio file's tags with ranged
// requests (only the tag, never the whole file), and keeps an index in its
// data folder. Later scans only read files that changed. Covers (folder images
// or the ones inside the tags) are saved into the data folder too, so images
// never need the password.
//
// Files a server only hands out as a redirect to another host (OpenList's
// "302 redirect" WebDAV policy for cloud drives) can still be played, but the
// plugin may not read them, so they are named after their path.

import { config, list, locate, readFile, Reader, Redirected, conflict, createFolder, putPlaylist, readDocument, strongTag, createLyrics, lyricPath } from "./dav.js";
import { lookupLyrics, usableLyrics } from "./lrclib.js";
import { parsePlaylist, playlistLimit, playlistPaths, playlistTypes, rewrite } from "./playlists.js";
import { readTags, decodeText } from "./tags.js";

const t = (s) => host.t(s);
const fmt = (s, ...a) => a.reduce((x, v, i) => x.replace(`{${i}}`, v), t(s));

import { audioTypes, coverNames, coverExts, skipDirs, fold, extOf, dirOf, baseOf, stem, albumDir, fromFilename } from "./util.js";

// ── The index ──
//
// Saved as files/index.json:
//   { sig, scanned, files: { path: Entry }, covers: { key: { m, url } }, playlists: { path: { refs, fixed, hash, etag, s, m } } }
// Entry: { s: size, m: modified, t: title, a: [artists], al: album, aa: album
//          artist, y: year, d: disc, n: number, ms: duration, l: has .lrc,
//          tr: has .trans.lrc, r: tags read (1) / redirected (2) / failed (3),
//          pic: cover key or "" }

const version = 1;
let idx = null; // the saved index
let view = null; // lookups built from it
let scan = null; // the running scan: { promise, listed, done, total, error }
let lastScanError = "";
let lastScanCode = "";

function signature(c) {
  return `${version}|${c.base}|${c.user}`;
}

function load(c) {
  const sig = signature(c);
  if (idx && idx.sig === sig) return idx;
  idx = null;
  view = null;
  recentLyrics.clear();
  displayedOrders.clear();
  try {
    const text = host.files.readText("index.json");
    const j = text ? JSON.parse(text) : null;
    if (j && j.sig === sig) idx = j;
    // Another server (or user) before: its covers are of no use.
    else if (j?.covers) for (const c of Object.values(j.covers)) if (c.file) host.files.remove(c.file);
  } catch {}
  if (!idx) idx = { sig, scanned: 0, files: {}, covers: {} };
  idx.playlists ??= {};
  return idx;
}

function save(ix = idx) {
  if (ix !== idx) return; // the settings changed meanwhile
  view = null;
  try {
    host.files.write("index.json", JSON.stringify(idx));
  } catch (e) {
    console.warn(`saving the index: ${e.message || e}`);
  }
}

// ── Lookups ──

const albumId = (aa, al) => `al:${fold(aa)}\u0001${fold(al)}`;
const artistId = (name) => `ar:${fold(name)}`;

function build() {
  if (view) return view;
  const files = idx.files;
  const paths = Object.keys(files).sort();
  // Album artist for albums without one: the most common first artist among
  // the songs of the same album in the same folder (soundtracks, compilations).
  const groups = new Map();
  for (const p of paths) {
    const e = files[p];
    if (!e.al || e.aa) continue;
    const k = `${albumDir(p)}\u0001${fold(e.al)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  const albumArtist = new Map();
  for (const ps of groups.values()) {
    const counts = new Map();
    for (const p of ps) {
      const a = files[p].a?.[0];
      if (a) counts.set(a, (counts.get(a) || 0) + 1);
    }
    let top = "", n = 0;
    for (const [a, c] of counts) if (c > n) [top, n] = [a, c];
    for (const p of ps) albumArtist.set(p, top);
  }

  const byPath = new Map(), byAlbum = new Map(), byArtist = new Map(), artistNames = new Map(), albumCover = new Map();
  const tracks = [];
  for (const p of paths) {
    const e = files[p];
    const aa = e.aa || albumArtist.get(p) || "";
    const aid = e.al ? albumId(aa, e.al) : "";
    const cover = coverOf(p, e);
    if (aid && cover && !albumCover.has(aid)) albumCover.set(aid, cover);
    const x = { path: p, e, aa, aid };
    byPath.set(p, x);
    tracks.push(x);
    if (aid) {
      if (!byAlbum.has(aid)) byAlbum.set(aid, []);
      byAlbum.get(aid).push(x);
    }
    for (const a of e.a || []) {
      const id = artistId(a);
      if (!artistNames.has(id)) artistNames.set(id, a);
      if (!byArtist.has(id)) byArtist.set(id, []);
      byArtist.get(id).push(x);
    }
  }
  for (const ts of byAlbum.values()) {
    ts.sort((a, b) => (a.e.d || 0) - (b.e.d || 0) || (a.e.n || 0) - (b.e.n || 0) || (a.path < b.path ? -1 : 1));
  }
  const artists = [...artistNames].map(([id, name]) => ({ id, name })).sort((a, b) => (fold(a.name) < fold(b.name) ? -1 : 1));
  const byPlaylist = new Map(), playlists = [];
  for (const path of Object.keys(idx.playlists).sort()) {
    const entry = idx.playlists[path];
    const id = playlistId(idx, path);
    const songs = playlistPaths(entry, byPath).filter(Boolean).map((p) => byPath.get(p));
    const summary = {
      id, name: stem(baseOf(path)), mine: true, fixed: entry.fixed,
      trackCount: songs.length, imageUrl: songs.length ? coverOf(songs[0].path, songs[0].e) : "",
      description: entry.fixed ? t("Can't safely edit this playlist") : "",
    };
    playlists.push(summary);
    byPlaylist.set(id, { path, summary, songs });
  }
  view = { byPath, byAlbum, byArtist, artists, tracks, albumCover, playlists, byPlaylist };
  return view;
}

function coverOf(path, e) {
  const folder = idx.covers[`dir:${dirOf(path)}`] || idx.covers[`dir:${albumDir(path)}`];
  if (folder?.url) return folder.url;
  return (e.pic && idx.covers[e.pic]?.url) || "";
}

function albumOf(x, v) {
  if (!x.aid) return undefined;
  const ts = v.byAlbum.get(x.aid) || [];
  const added = ts.reduce((m, y) => (y.e.at > m ? y.e.at : m), "");
  return {
    id: x.aid,
    name: x.e.al,
    imageUrl: v.albumCover.get(x.aid) || "",
    artists: x.aa ? [{ id: artistId(x.aa), name: x.aa }] : [],
    released: x.e.y ? String(x.e.y) : "",
    trackCount: ts.length,
    added,
  };
}

function trackOf(x, v) {
  const e = x.e;
  return {
    id: x.path,
    name: e.t || fromFilename(baseOf(x.path))[1],
    artists: (e.a || []).map((name) => ({ id: artistId(name), name })),
    album: albumOf(x, v) || { id: "", name: "", imageUrl: coverOf(x.path, e) },
    duration: e.ms || 0,
    added: e.at || "",
  };
}

function albumsOf(xs, v) {
  const seen = new Set(), out = [];
  for (const x of xs) {
    if (!x.aid || seen.has(x.aid)) continue;
    seen.add(x.aid);
    out.push(albumOf(x, v));
  }
  return out;
}

// ── Scanning ──

function needsScan() {
  if (scan && scan.ix === idx) return false;
  return !idx.scanned || Date.now() - idx.scanned > 60 * 60e3 || !startedThisRun;
}
let startedThisRun = false;

// `manual`: the user asked for it, so also retry files that were redirected
// (they may have changed the server since).
// A scan belongs to one index; when the settings change it stops by itself.
function startScan(c, manual = false) {
  if (scan && scan.ix === idx) return scan.promise;
  startedThisRun = true;
  const s = { ix: idx, listed: false, done: 0, total: 0, found: 0, manual, written: new Set(), lyricsWritten: new Set() };
  scan = s;
  s.promise = runScan(c, s)
    .then(() => {
      if (scan === s) lastScanError = lastScanCode = "";
    })
    .catch((e) => {
      if (e === stale) return;
      lastScanError = e.message || String(e);
      lastScanCode = e.code || "";
      console.warn(`scan failed: ${lastScanError}`);
    })
    .finally(() => {
      if (scan === s) scan = null;
    });
  return s.promise;
}

const stale = new Error("stale scan");
function alive(s) {
  if (scan !== s || idx !== s.ix) throw stale;
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const item = items[i++];
        await fn(item);
      }
    }),
  );
}

async function runScan(c, s) {
  const ix = s.ix;
  // 1. Walk the folders.
  const dirs = new Map(); // dir path → entries
  const failed = []; // folders that couldn't be listed: keep what was there
  const queue = ["/"];
  const root = await list(c, "/");
  dirs.set("/", root);
  queue.length = 0;
  for (const e of root) if (e.dir && !skipDirs.test(e.name)) queue.push(e.path);
  while (queue.length) {
    const batch = queue.splice(0, queue.length);
    await pool(batch, 4, async (d) => {
      alive(s);
      try {
        const items = await list(c, d);
        dirs.set(d, items);
        for (const e of items) if (e.dir && !skipDirs.test(e.name)) queue.push(e.path);
        s.found += items.filter((e) => !e.dir && audioTypes[extOf(e.name)]).length;
      } catch (e) {
        if (e.code === "setup") throw e;
        console.warn(`listing ${d}: ${e.message || e}`);
        failed.push(d);
      }
    });
  }

  // 2. Merge with what was known: unchanged files keep their tags.
  alive(s);
  const old = ix.files;
  const files = {};
  const todo = [], lists = [];
  const covers = {}; // dir → image entry
  for (const [d, items] of dirs) {
    const names = new Map(items.filter((e) => !e.dir).map((e) => [e.name.toLowerCase(), e.name]));
    for (const e of items) {
      if (e.dir) continue;
      const ext = extOf(e.name);
      if (coverExts.includes(ext) && coverNames.includes(stem(e.name).toLowerCase())) {
        const prev = covers[d];
        // Prefer "cover", then "folder", … in the order of coverNames.
        if (!prev || coverNames.indexOf(stem(e.name).toLowerCase()) < coverNames.indexOf(stem(prev.name).toLowerCase())) covers[d] = e;
      }
      if (e.name.startsWith("._")) continue;
      if (playlistTypes.includes(ext)) lists.push(e);
      if (!audioTypes[ext]) continue;
      const base = stem(e.name).toLowerCase();
      const was = old[e.path];
      // Keep the server's spelling on case-sensitive shares. A save may have
      // finished after this scan obtained its listing.
      const lrc = s.lyricsWritten.has(e.path) ? 1 : names.get(`${base}.lrc`) || 0;
      const tr = names.get(`${base}.trans.lrc`) || 0;
      if (was && was.s === e.size && was.m === e.modified && (!was.etag || was.etag === e.etag) && was.r !== 3 && !(s.manual && was.r === 2)) {
        files[e.path] = { ...was, l: lrc, tr };
      } else {
        const [artist, title] = fromFilename(e.name);
        files[e.path] = { s: e.size, m: e.modified, t: title, a: artist ? [artist] : [], al: "", aa: "", y: 0, d: 0, n: 0, ms: 0, l: lrc, tr, r: 0, pic: "", at: isoDate(e.modified) };
        todo.push(e.path);
      }
      files[e.path].etag = e.etag;
    }
  }
  for (const d of failed) {
    for (const p in old) if (p.startsWith(`${d}/`) && !files[p]) files[p] = old[p];
  }
  ix.files = files;
  view = null;
  s.listed = true;
  s.total = todo.length;
  await scanPlaylists(c, s, lists, failed);

  // 3. Folder covers.
  await pool(Object.entries(covers), 4, async ([d, img]) => {
    alive(s);
    const key = `dir:${d}`;
    const prev = ix.covers[key];
    if (prev && prev.m === img.modified && prev.url && host.files.url(prev.file)) return;
    try {
      const bytes = await readFile(c, img.path, 20 << 20);
      const file = `covers/${host.crypto.md5(key)}.${extOf(img.name) === "jpeg" ? "jpg" : extOf(img.name)}`;
      alive(s);
      ix.covers[key] = { m: img.modified, file, url: host.files.write(file, bytes) };
    } catch (e) {
      if (e === stale) throw e;
      if (!(e instanceof Redirected)) console.warn(`cover ${img.path}: ${e.message || e}`);
    }
  });
  for (const key of Object.keys(ix.covers)) {
    if (key.startsWith("dir:") && !covers[key.slice(4)] && !failed.some((d) => key.slice(4).startsWith(d))) {
      removeCover(ix, key);
    }
  }
  save(ix);

  // 4. Tags of new and changed files.
  let since = Date.now();
  await pool(todo, 4, async (path) => {
    alive(s);
    const e = files[path];
    try {
      const r = new Reader(c, path, e.s);
      const tags = await readTags(r, extOf(path));
      if (tags.title) e.t = tags.title;
      if (tags.artists?.length) e.a = tags.artists;
      e.al = tags.album || "";
      e.aa = tags.albumArtist || "";
      e.y = tags.year || 0;
      e.d = tags.disc || 0;
      e.n = tags.number || 0;
      e.ms = tags.duration || 0;
      e.r = 1;
      if (tags.picture && !ix.covers[`dir:${dirOf(path)}`] && !ix.covers[`dir:${albumDir(path)}`]) {
        e.pic = await embeddedCover(ix, path, e, tags.picture, r);
      }
    } catch (err) {
      if (err === stale) throw err;
      if (err instanceof Redirected) e.r = 2;
      else {
        e.r = 3;
        console.warn(`tags ${path}: ${err.message || err}`);
      }
      fromFolders(path, e);
      if (err.code === "setup") throw err;
    }
    s.done++;
    if (Date.now() - since > 15000) {
      since = Date.now();
      save(ix);
    }
  });

  // Embedded covers nobody uses any more.
  const used = new Set(Object.values(files).map((e) => e.pic).filter(Boolean));
  alive(s);
  for (const key of Object.keys(ix.covers)) if (key.startsWith("tag:") && !used.has(key)) removeCover(ix, key);
  ix.scanned = Date.now();
  save(ix);
  const refresh = ["library", "playlist"];
  if (s.manual && autoLyrics()) {
    recentLyrics.clear();
    refresh.push("lyrics");
  }
  host.cache.invalidate(refresh);
}

async function scanPlaylists(c, s, lists, failed) {
  const old = s.ix.playlists, next = {};
  for (const path in old) if (failed.some((d) => path.startsWith(`${d}/`))) next[path] = old[path];
  await pool(lists, 4, async ({ path, size, modified, etag }) => {
    alive(s);
    const prev = old[path];
    const same = etag ? etag === prev?.etag : modified && modified === prev?.m;
    if (same && size === prev.s && !prev.retry) {
      next[path] = prev;
      return;
    }
    try {
      if (size > playlistLimit) throw new Error("playlist too large");
      const r = await readDocument(c, path, playlistLimit);
      const { entry } = parsePlaylist(c, path, r.bytes);
      if (r.redirected) entry.fixed = true;
      next[path] = { ...entry, s: r.bytes.length, m: modified, etag: r.etag || etag };
    } catch (e) {
      if (e.code === "setup") throw e;
      if (prev) next[path] = { ...prev, retry: true };
      console.warn(`playlist ${path}: ${e.message || e}`);
    }
  });
  alive(s);
  // A create or edit may have completed after the directory listing.
  for (const path of s.written) next[path] = old[path];
  s.ix.playlists = next;
  view = null;
}

// No tags: "Artist/Album/01 Title.mp3" gives the album, and the artist when
// the file name doesn't have one.
function fromFolders(path, e) {
  const dir = albumDir(path);
  if (dir === "/") return;
  e.al = baseOf(dir);
  const up = dirOf(dir);
  if (!e.a.length && up !== "/") e.a = [baseOf(up)];
}

function removeCover(ix, key) {
  const c = ix.covers[key];
  if (c?.file) {
    try {
      host.files.remove(c.file);
    } catch {}
  }
  delete ix.covers[key];
}

// One cover per album (folder + album name), saved from the first song that has one.
// Songs of one album are read at the same time, so the others wait for it.
const coverJobs = new Map();

async function embeddedCover(ix, path, e, pic, r) {
  const key = `tag:${albumDir(path)}\u0001${fold(e.al || path)}`;
  if (ix.covers[key]?.url) return key;
  if (coverJobs.has(key) && (await coverJobs.get(key))) return key;
  const job = (async () => {
    let bytes = pic.bytes;
    if (!bytes) {
      if (pic.length <= 0 || pic.length > 16 << 20) return false;
      r.budget += pic.length;
      bytes = await r.read(pic.offset, pic.length);
    }
    if (!bytes || bytes.length < 16) return false;
    const ext = pic.mime === "image/png" ? "png" : pic.mime === "image/webp" ? "webp" : "jpg";
    const file = `covers/${host.crypto.md5(key)}.${ext}`;
    if (ix !== idx) return false;
    ix.covers[key] = { file, url: host.files.write(file, bytes) };
    return true;
  })().catch((err) => {
    console.warn(`cover in ${path}: ${err.message || err}`);
    return false;
  });
  coverJobs.set(key, job);
  try {
    return (await job) ? key : "";
  } finally {
    if (coverJobs.get(key) === job) coverJobs.delete(key);
  }
}

function isoDate(s) {
  const d = new Date(s);
  return isNaN(d) ? "" : d.toISOString();
}

// The index, starting a scan when it's due. The first time, wait a while for
// the folders to be listed so there's something to show.
async function ready() {
  const c = config();
  load(c);
  if (needsScan()) startScan(c);
  if (!idx.scanned && scan) {
    const until = Date.now() + 20000;
    while (scan && !scan.listed && Date.now() < until) await new Promise((r) => setTimeout(r, 200));
    if (!scan && lastScanError && !Object.keys(idx.files).length) throw Object.assign(new Error(lastScanError), { code: lastScanCode });
  }
  return build();
}

// ── Account ──

export async function account() {
  if (!String(host.setting("server") || "").trim()) return null;
  const c = config();
  await list(c, "/", 0);
  load(c);
  if (needsScan()) startScan(c);
  const host_ = new URL(c.base).host;
  return { id: `${c.user}@${c.base}`, name: c.user || host_ };
}

// Settings → Test Connection, with the values not saved yet. Lists the
// folder and counts what's in it, so a wrong folder is easy to spot.
//
// Testing the saved settings also starts a manual scan, retrying files that
// were redirected before (the user may have just changed OpenList's policy).
export async function testConnection({ settings = {} } = {}) {
  const c = config(settings);
  const items = await list(c, "/", 1);
  const dirs = items.filter((e) => e.dir && !skipDirs.test(e.name)).length;
  const songs = items.filter((e) => !e.dir && audioTypes[extOf(e.name)]).length;
  const lines = [fmt("Connected. This folder has {0} folders and {1} songs", dirs, songs)];
  let saved = null;
  try {
    saved = config();
  } catch {}
  if (saved && signature(saved) === signature(c) && saved.auth === c.auth) {
    load(saved);
    const redirected = Object.values(idx.files).filter((e) => e.r === 2).length;
    if (redirected) {
      lines.push(fmt("{0} songs are named after their files", redirected));
      lines.push(t("The server sends these files to another site, so their tags can't be read. In OpenList, set the storage's WebDAV policy to \"Native proxy\", then press Test Connection again."));
    }
    if (!(scan && scan.ix === idx)) {
      startScan(saved, true);
      lines.push(t("Scanning the library again in the background."));
    }
  }
  return { message: lines.join("\n") };
}


export function trackMenu() {
  return [{ id: "rescan", title: t("Rescan library") }];
}

export function menuAction({ id }) {
  if (id !== "rescan") return {};
  const c = config();
  load(c);
  if (scan?.ix === idx) return { toast: t("A scan is already in progress.") };
  startScan(c, true);
  return { toast: t("Scanning the library again in the background.") };
}

// ── Search and the library ──

const pageSize = 50;

export async function search({ query, kind = "tracks", offset = 0 }) {
  const v = await ready();
  const q = fold(query);
  if (!q) return {};
  const hit = (s) => fold(s).includes(q);
  const page = (all) => ({ items: all.slice(offset, offset + pageSize), more: offset + pageSize < all.length });
  if (kind === "tracks") {
    const all = v.tracks.filter((x) => hit(x.e.t) || (x.e.a || []).some(hit) || hit(x.e.al) || hit(baseOf(x.path)));
    const p = page(all);
    return { tracks: p.items.map((x) => trackOf(x, v)), more: p.more };
  }
  if (kind === "albums") {
    const p = page(albumsOf(v.tracks.filter((x) => x.aid && (hit(x.e.al) || hit(x.aa))), v));
    return { albums: p.items, more: p.more };
  }
  if (kind === "playlists") {
    const p = page(v.playlists.filter((x) => hit(x.name)));
    return { playlists: p.items, more: p.more };
  }
  if (kind === "artists") {
    const p = page(v.artists.filter((a) => hit(a.name)));
    return { artists: p.items, more: p.more };
  }
  return {};
}

const libraryPage = 500;

export async function library({ kind, offset = 0 }) {
  const v = await ready();
  const page = (all) => ({ items: all.slice(offset, offset + libraryPage), more: offset + libraryPage < all.length });
  if (kind === "tracks") {
    const p = page(v.tracks);
    return { tracks: p.items.map((x) => trackOf(x, v)), more: p.more };
  }
  if (kind === "albums") {
    const p = page(albumsOf(v.tracks, v));
    return { albums: p.items, more: p.more };
  }
  if (kind === "playlists") {
    const p = page(v.playlists);
    return { playlists: p.items, more: p.more };
  }
  if (kind === "artists") {
    const p = page(v.artists);
    return { artists: p.items, more: p.more };
  }
  return {};
}

export async function album({ id }) {
  const v = await ready();
  const ts = v.byAlbum.get(id);
  if (!ts) throw new Error(t("Album not found"));
  return { album: albumOf(ts[0], v), tracks: ts.map((x) => trackOf(x, v)) };
}

export async function artist({ id }) {
  const v = await ready();
  const ts = v.byArtist.get(id);
  if (!ts) throw new Error(t("Artist not found"));
  const name = v.artists.find((a) => a.id === id)?.name || "";
  const albums = albumsOf(ts, v).sort((a, b) => (b.released || "").localeCompare(a.released || ""));
  return { artist: { id, name, imageUrl: albums[0]?.imageUrl || "" }, tracks: ts.map((x) => trackOf(x, v)), albums, related: [] };
}

// ── Playlists ──

const playlistId = (ix, path) => `pl:${host.crypto.md5(`${ix.sig}\n${path}`)}`;
const writing = new Set();
// movePlaylistTrack receives positions, not track ids. A background rescan
// can change what they refer to while the original page is still open.
const displayedOrders = new Map();
const orderOf = (songs) => host.crypto.md5(JSON.stringify(songs.map((x) => x.path)));

export async function playlists() {
  return (await ready()).playlists;
}

export async function playlist({ id }) {
  const v = await ready();
  const item = v.byPlaylist.get(id);
  if (!item) throw new Error(t("Playlist not found"));
  displayedOrders.set(id, orderOf(item.songs));
  return { ...item.summary, tracks: item.songs.map((x) => trackOf(x, v)) };
}

function checkSource(c, ix) {
  const current = config();
  if (idx !== ix || signature(current) !== ix.sig || current.auth !== c.auth || current.playlistFolder !== c.playlistFolder) throw conflict();
}

async function writePlaylist(c, ix, path, { bytes, entry }, etag) {
  checkSource(c, ix);
  const version = await putPlaylist(c, path, bytes, etag);
  checkSource(c, ix);
  ix.playlists[path] = { ...entry, etag: version, s: bytes.length };
  if (scan?.ix === ix) scan.written.add(path);
  save(ix);
  host.cache.invalidate(["library", "playlist"]);
}

// The destination is relative to the library, not the server. Never create
// missing ancestors: on a NAS the first component can be a share name.
function playlistFolder(value) {
  const parts = value.replace(/^\/|\/$/g, "").split("/");
  if (parts.some((p) => !p || skipDirs.test(p) || /[\\:*?"<>|\x00-\x1f\x7f]|%2[ef]|%5c/i.test(p))) {
    throw new Error(t("Invalid playlist folder"));
  }
  return `/${parts.join("/")}`;
}

export async function createPlaylist({ name }) {
  name = name.trim();
  if (!name || name.startsWith(".") || /[\\/:*?"<>|\x00-\x1f\x7f]/.test(name)) throw new Error(t("Invalid playlist name"));
  const c = config(), ix = load(c);
  const folder = playlistFolder(c.playlistFolder);
  const path = `${folder}/${name}.m3u8`, id = playlistId(ix, path);
  if (writing.has(id) || ix.playlists[path]) throw new Error(t("Playlist already exists"));
  writing.add(id);
  try {
    const existing = (await list(c, dirOf(folder))).find((e) => e.path === folder);
    if (existing && !existing.dir) throw new Error(t("Invalid playlist folder"));
    checkSource(c, ix);
    const items = existing ? await list(c, folder) : await createFolder(c, folder);
    if (items.some((e) => e.path === path)) throw new Error(t("Playlist already exists"));
    const bytes = new TextEncoder().encode("#EXTM3U\n");
    const { entry } = parsePlaylist(c, path, bytes);
    await writePlaylist(c, ix, path, { bytes, entry }, null);
    return build().byPlaylist.get(id).summary;
  } finally {
    writing.delete(id);
  }
}

async function editPlaylist(id, change) {
  const c = config(), ix = load(c), v = build();
  const item = v.byPlaylist.get(id);
  if (!item) throw new Error(t("Playlist not found"));
  const { path, songs } = item, prev = ix.playlists[path];
  if (prev.fixed) throw new Error(t("Can't safely edit this playlist"));
  if (writing.has(id)) throw conflict();
  const stalePage = displayedOrders.has(id) && displayedOrders.get(id) !== orderOf(songs);
  if (!change.add && stalePage) throw conflict();
  writing.add(id);
  try {
    if (change.add && !change.add.every((p) => v.byPath.has(p))) throw conflict();
    if (change.remove) {
      const matches = songs.filter((x) => change.remove.includes(x.path));
      const unique = new Set(matches.map((x) => x.path));
      if (unique.size !== new Set(change.remove).size) throw conflict();
      if (matches.length > unique.size) {
        const ok = await host.ui.dialog({ title: fmt("Remove all {0} occurrences from this playlist?", matches.length), danger: true });
        if (!ok) throw new Error(t("Removal cancelled"));
      }
    }
    checkSource(c, ix);
    // On conflict or an uncertain write, the next scan must not reuse a file
    // just because its size and coarse modification time stayed the same.
    prev.retry = true;
    const r = await readDocument(c, path, playlistLimit);
    const doc = parsePlaylist(c, path, r.bytes);
    if (r.redirected || doc.entry.hash !== prev.hash || ix.playlists[path]?.hash !== prev.hash) throw conflict();
    if (strongTag(prev.etag) && r.etag && r.etag !== prev.etag) throw conflict();
    const newSongs = build().byPlaylist.get(id)?.songs;
    if (!newSongs || songs.length !== newSongs.length || songs.some((x, i) => x.path !== newSongs[i].path)) throw conflict();
    const updated = rewrite(c, path, doc, v.byPath, change);
    await writePlaylist(c, ix, path, updated, r.etag || prev.etag || "");
    if (displayedOrders.has(id) && !stalePage) displayedOrders.set(id, orderOf(build().byPlaylist.get(id).songs));
  } finally {
    writing.delete(id);
  }
}

export async function addToPlaylist({ id, trackIds }) {
  await editPlaylist(id, { add: trackIds });
}

export async function removeFromPlaylist({ id, trackIds }) {
  await editPlaylist(id, { remove: trackIds });
}

export async function movePlaylistTrack({ id, from, to }) {
  await editPlaylist(id, { from, to });
}

// ── Listening ──

export async function stream({ id }) {
  const c = config();
  const s = await locate(c, id);
  const ext = extOf(id);
  const e = load(c).files[id];
  return { ...s, type: audioTypes[ext] || ext, quality: "lossless", size: e?.s || 0 };
}

const timed = /\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/;

const autoLyrics = () => host.setting("autoLyrics") === "true";
const recentLyrics = new Map();

async function resolveLyrics(c, id, e, current) {
  const base = id.replace(/\.[^./]+$/, "");
  const text = async (name, ext) => {
    const path = typeof name === "string" ? id.slice(0, id.lastIndexOf("/") + 1) + name : base + ext;
    try {
      return decodeText(await readFile(c, path, 2 << 20));
    } catch (error) {
      if (current && ext === ".lrc" && !(error instanceof Redirected)) throw error;
      return "";
    }
  };
  if (!e || e.l) {
    const lrc = await text(e?.l, ".lrc");
    if (current ? usableLyrics(lrc) : lrc) {
      return { lyrics: { lrc, translation: e?.tr ? await text(e.tr, ".trans.lrc") : "" } };
    }
  }
  try {
    const tags = await readTags(new Reader(c, id, e?.s || 0), extOf(id), { lyrics: true });
    if (current ? usableLyrics(tags.lyrics) : timed.test(tags.lyrics)) return { lyrics: { lrc: tags.lyrics } };
  } catch (error) {
    if (current && !(error instanceof Redirected)) throw error;
  }
  if (!current) return { lyrics: {} };
  const lrc = await lookupLyrics({ title: e.t, artist: e.a.join(", "), album: e.al, ms: e.ms }, current);
  return lrc ? { lyrics: { lrc }, online: true } : { lyrics: {} };
}

function lyricRequest(id) {
  const c = config(), ix = load(c), e = ix.files[id];
  if (!autoLyrics() || !e || ![1, 2].includes(e.r)) return { result: resolveLyrics(c, id, e) };
  const current = () => {
    if (!autoLyrics() || idx !== ix) return false;
    const saved = config(), file = ix.files[id];
    return signature(saved) === ix.sig && saved.auth === c.auth && file &&
      file.s === e.s && file.m === e.m && file.etag === e.etag;
  };
  // A rescan replaces the entry object, so new requests never reuse results
  // from an earlier scan. A PUT already sent can still finish for this version.
  const cached = recentLyrics.get(e);
  if (cached && cached.until > Date.now() && cached.current()) return cached;
  const result = resolveLyrics(c, id, e, current);
  const job = { c, ix, e, current, result, until: Date.now() + 5 * 60e3 };
  recentLyrics.set(e, job);
  if (recentLyrics.size > 8) recentLyrics.delete(recentLyrics.keys().next().value);
  result.catch(() => { if (recentLyrics.get(e) === job) recentLyrics.delete(e); });
  return job;
}

export async function lyrics({ id }) {
  const { lyrics } = await lyricRequest(id).result;
  // The host persists every successful response, even {}. Reject only here
  // so prefetch and nowPlaying can still share a short-lived in-memory miss.
  if (autoLyrics() && !lyrics.lrc) throw new Error(t("No synchronized lyrics found"));
  return lyrics;
}

// lyrics() is also called for queue prefetches. Only this event authorizes a
// save, including when the host plays a track from its own lyrics cache.
export async function nowPlaying({ track }) {
  if (track?.source !== "yesplaymusic.webdav" || !autoLyrics()) return;
  const id = track.id;
  if (typeof id !== "string") return;
  const path = lyricPath(id).normalize().toLowerCase();
  if (!path || writing.has(path)) return;
  const entry = load(config()).files[id];
  if (!entry || entry.l || ![1, 2].includes(entry.r) || track.name !== entry.t ||
      (track.duration || 0) !== entry.ms || (track.album?.name || "") !== entry.al ||
      track.artists?.map((a) => a.name).join(", ") !== entry.a.join(", ")) return;
  writing.add(path);
  try {
    const { c, ix, e, current, result } = lyricRequest(id);
    const match = await result;
    if (!match.online || !current()) return;
    const writable = () => current() && ix.files[id] === e && !e.l;
    if (!await createLyrics(c, id, e, match.lyrics.lrc, writable) || !current()) return;
    ix.files[id].l ||= 1;
    recentLyrics.delete(ix.files[id]);
    if (scan?.ix === ix) scan.lyricsWritten.add(id);
    save(ix);
  } catch {
    // Optional save: never retry an uncertain PUT or interrupt playback.
  } finally {
    writing.delete(path);
  }
}


// For test/*.mjs only (the app calls just the ops above): the running scan.
export const _scanning = () => (scan ? scan.promise : null);
