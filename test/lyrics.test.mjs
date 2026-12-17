import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./webdav.mjs";
import { lyricPath } from "../dav.js";

const id = "/私人/01. Artist - 歌.名.flac", sidecar = "/私人/01. Artist - 歌.名.lrc";
const source = "yesplaymusic.webdav", audio = "original audio", lrc = "[00:01.20]同步歌词\n";
const hit = { artistName: "Artist", trackName: "歌.名", syncedLyrics: lrc, duration: 180 };
const external = (r) => new URL(r.url).origin === "https://lrclib.net";

async function setup(t, files = {}, options = {}) {
  const s = await fixture(t, { [id]: audio, ...files }, { defer: true });
  Object.assign(s.settings, { username: "test", password: "secret", autoLyrics: "true", ...options });
  await s.scan();
  const tracks = (await s.p.library({ kind: "tracks" })).tracks;
  s.play = (path = id) => s.p.nowPlaying({ track: { ...tracks.find((x) => x.id === path), source } });
  s.lookup = (path = id) => s.p.lyrics({ id: path });
  s.online = () => s.calls.filter(external);
  s.index = () => JSON.parse(host.files.readText("index.json")).files;
  s.intercept = (r) => external(r) && Response.json([hit]);
  t.after(() => {
    for (const r of s.writes()) {
      assert.equal(r.method, "PUT");
      assert.equal(r.redirect, "manual");
      assert.equal(r.headers.get("if-none-match"), "*");
      assert.equal(new URL(r.url).origin, "https://dav.test");
      assert.match(r.path, /\.lrc$/);
    }
  });
  return s;
}

// Minimal FLAC Vorbis comment block, enough for the real tag reader.
function embedded(text) {
  const comment = Buffer.from(`LYRICS=${text}`);
  return Buffer.concat([Buffer.from("fLaC"), Buffer.from([132, 0, 0, 12 + comment.length,
    0, 0, 0, 0, 1, 0, 0, 0, comment.length, 0, 0, 0]), comment]);
}

test("disabled by default; unrelated playback, scans and missing metadata stay offline", async (t) => {
  const s = await setup(t, { "/No artist.flac": audio }, { autoLyrics: "" });
  assert.deepEqual(await s.lookup(), {});
  await s.play();
  s.settings.autoLyrics = "true";
  for (const track of [null, { id, source: "local" }, { id, source, name: "wrong" }, { source, id: "/no.flac" }]) {
    await s.p.nowPlaying({ track });
  }
  await assert.rejects(s.lookup("/No artist.flac"), /No synchronized lyrics found/);
  await s.play("/No artist.flac");
  await s.scan();
  assert.ok(s.invalidations.flat().includes("lyrics"));
  assert.equal(s.online().length, 0);
  assert.equal(s.writes().length, 0);
});

test("a sidecar and translation win; unusable sidecar falls through to embedded lyrics", async (t) => {
  const tag = "[01:02]Embedded", translated = "[00:01.20]Translation";
  const s = await setup(t, { [id]: embedded(tag), [sidecar]: lrc, [sidecar.replace(".lrc", ".trans.lrc")]: translated });
  assert.deepEqual(await s.lookup(), { lrc, translation: translated });
  await s.play();
  s.set(sidecar, "[ar:Artist]\n[00:01]  ");
  await s.scan();
  assert.deepEqual(await s.lookup(), { lrc: tag });
  await s.play();
  assert.equal(s.online().length, 0);
  assert.equal(s.writes().length, 0);
});

test("prefetch is read-only; playback saves once beside the indexed song without leaking credentials", async (t) => {
  const s = await setup(t);
  assert.deepEqual(await s.lookup(), { lrc });
  assert.equal(s.writes().length, 0);
  await Promise.all([s.play(), s.play()]);
  assert.equal(s.online().length, 1);
  const [r] = s.online();
  assert.equal(r.method, "GET");
  assert.equal(r.redirect, "error");
  assert.equal(r.headers.has("authorization"), false);
  assert.equal(new URL(r.url).pathname, "/api/search");
  assert.deepEqual(Object.fromEntries(new URL(r.url).searchParams), { track_name: "歌.名", artist_name: "Artist" });
  assert.deepEqual(s.writes().map((r) => r.path), [sidecar]);
  assert.equal(s.files.get(id), audio);
  assert.equal(s.files.get(sidecar), lrc);
  assert.ok(s.index()[id].l);
  await s.scan();
  assert.equal((await s.lookup()).lrc, lrc);
  await s.play();
  assert.equal(s.online().length, 1);
  assert.equal(s.writes().length, 1);
});

test("playback first: lookup resolves without waiting for a slow PUT", async (t) => {
  const s = await setup(t);
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  s.intercept = (r) => {
    if (external(r)) return Response.json([hit]);
    if (r.method === "PUT") { started.resolve(); return gate.promise; }
  };
  const playing = s.play();
  await Promise.race([started.promise, playing.then(() => assert.fail("no PUT"))]);
  assert.deepEqual(await s.lookup(), { lrc });
  gate.resolve();
  await playing;
  assert.equal(s.online().length, 1);
  assert.equal(s.files.get(sidecar), lrc);
});

test("an invalid, uppercase or concurrently added sidecar is never replaced", async (t) => {
  for (const existing of [sidecar, sidecar.replace(".lrc", ".LRC")]) {
    const s = await setup(t, { [existing]: "untimed" });
    assert.deepEqual(await s.lookup(), { lrc });
    await s.play();
    assert.equal(s.writes().length, 0);
    assert.equal(s.files.get(existing), "untimed");
  }
  const s = await setup(t);
  await s.lookup();
  s.set(sidecar, "another client");
  await s.play();
  assert.equal(s.files.get(sidecar), "another client");
  assert.equal(s.writes().length, 0);
});

test("a second audio format sharing the stem prevents saving, not display", async (t) => {
  const other = id.replace(".flac", ".MP3");
  const s = await setup(t, { [other]: "different audio" });
  assert.deepEqual(await s.lookup(), { lrc });
  await s.play();
  assert.equal(s.writes().length, 0);
  assert.equal(s.files.get(id), audio);
  assert.equal(s.files.get(other), "different audio");
});

test("a race after PROPFIND fails the conditional PUT without overwriting or retrying", async (t) => {
  const s = await setup(t);
  await s.lookup();
  s.intercept = (r) => { if (r.method === "PUT") s.set(sidecar, "concurrent edit"); };
  await s.play();
  assert.equal(s.files.get(sidecar), "concurrent edit");
  assert.equal(s.files.get(id), audio);
  assert.equal(s.writes().length, 1);
  assert.ok(!s.index()[id].l);
});

test("permission failures, redirects, uncertain responses and timeouts never publish a save", async (t) => {
  const s = await setup(t);
  assert.deepEqual(await s.lookup(), { lrc });
  for (const status of [403, 307, 412, 500, 204, 0]) {
    const count = s.writes().length;
    s.intercept = (r) => {
      if (r.method !== "PUT") return;
      if (!status) throw new Error("timeout");
      return new Response(null, { status, headers: { location: "https://other.test/audio.flac" } });
    };
    await s.play();
    assert.equal(s.writes().length, count + 1);
    assert.equal(s.files.get(id), audio);
    assert.ok(!s.index()[id].l);
    assert.equal((await s.lookup()).lrc, lrc);
  }
});

test("before PUT, validate the source, opt-in, listing and audio version again", async (t) => {
  const s = await setup(t);
  await s.lookup();
  for (const change of [{ autoLyrics: "" }, { password: "new" }, { server: "https://other.test" }]) {
    const settings = { ...s.settings };
    s.intercept = (r) => { if (r.method === "PROPFIND") Object.assign(s.settings, change); };
    await s.play();
    Object.assign(s.settings, settings);
  }
  for (const status of [307, 503]) {
    s.intercept = (r) => r.method === "PROPFIND" && new Response(null, { status });
    await s.play();
    assert.equal(s.calls.at(-1).redirect, "manual");
  }
  s.intercept = null;
  s.set(id, "changed audio!"); // Same length and timestamp, different ETag.
  await s.play();
  s.files.delete(id);
  await s.play();
  assert.equal(s.writes().length, 0);
});

test("only a canonical audio path can produce a sibling .lrc", () => {
  assert.equal(lyricPath("/歌.名.FLAC"), "/歌.名.lrc");
  assert.equal(lyricPath(id), sidecar);
  for (const bad of ["../evil.flac", "/../evil.flac", "/a/./evil.mp3", "/a//evil.mp3", "/a\\b.mp3", "/x\n.mp3",
    "/a/%2e%2e/song.mp3", "/a%252fsong.flac", "/.mp3", "/a/..mp3", "/a/song", "/a/song.lrc", "/b.trans.flac", "/a.constructor"]) {
    assert.equal(lyricPath(bad), "", bad);
  }
});

test("different folders keep separate lyrics and original bytes", async (t) => {
  const other = id.replace("私人", "另一张");
  const s = await setup(t, { [other]: "second audio", [sidecar]: "[00:01]Other" });
  await s.play(other);
  assert.deepEqual(s.writes().map((x) => x.path), [sidecar.replace("私人", "另一张")]);
  assert.equal(s.files.get(sidecar), "[00:01]Other");
  assert.equal(s.files.get(id), audio);
  assert.equal(s.files.get(other), "second audio");
});

test("existing uppercase sidecar and translation are read with their actual spelling", async (t) => {
  const s = await setup(t, { [sidecar.replace("lrc", "LRC")]: lrc, [sidecar.replace("lrc", "Trans.LRC")]: "[00:01]Translation" });
  assert.deepEqual(await s.lookup(), { lrc, translation: "[00:01]Translation" });
  await s.play();
  assert.equal(s.online().length, 0);
  assert.equal(s.writes().length, 0);
});

test("an older directory listing cannot discard a successful creation", async (t) => {
  const s = await setup(t, { "/else/a.flac": "a" });
  await s.lookup();
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  s.intercept = (r) => {
    if (r.path === "/else" && r.method === "PROPFIND") { started.resolve(); return gate.promise; }
  };
  const scan = s.scan();
  await Promise.race([started.promise, scan.then(() => assert.fail("missing listing"))]);
  await s.play();
  assert.equal(s.files.get(sidecar), lrc);
  gate.resolve();
  await scan;
  assert.ok(s.index()[id].l);
  assert.equal((await s.lookup()).lrc, lrc);
  assert.equal(s.online().length, 1);
});

test("a rescan while the server processes PUT keeps the saved flag for the same audio", async (t) => {
  const s = await setup(t);
  await s.lookup();
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  s.intercept = (r) => { if (r.method === "PUT") { started.resolve(); return gate.promise; } };
  const play = s.play();
  await Promise.race([started.promise, play.then(() => assert.fail("no PUT"))]);
  await s.scan();
  gate.resolve();
  await play;
  assert.equal(s.files.get(sidecar), lrc);
  assert.ok(s.index()[id].l);
  assert.equal((await s.lookup()).lrc, lrc);
  assert.equal(s.online().length, 1);
});

test("a failing WebDAV read does not count as missing lyrics", async (t) => {
  const s = await setup(t);
  s.intercept = (r) => r.path === id && new Response(null, { status: 503 });
  await assert.rejects(s.lookup());
  await s.play();
  assert.equal(s.online().length, 0);
  assert.equal(s.writes().length, 0);
});

test("an off-site audio redirect stays private; stale permission cancels a delayed save", async (t) => {
  const s = await setup(t);
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  s.intercept = (r) => {
    if (r.path === id) return Response.redirect("https://cdn.test/private?secret=foo");
    if (external(r)) { started.resolve(); return gate.promise; }
  };
  const play = s.play();
  await Promise.race([started.promise, play.then(() => assert.fail("missing lookup"))]);
  s.settings.autoLyrics = "";
  gate.resolve(Response.json([hit]));
  await play;
  assert.equal(s.writes().length, 0);
  assert.ok(s.calls.every((r) => !r.url.includes("cdn.test") && !r.url.includes("secret")));
});

test("a miss never resolves as cacheable data; concurrent callers share it until five minutes expire", async (t) => {
  const s = await setup(t);
  const clock = Date.now();
  const now = t.mock.method(Date, "now", () => clock);
  s.intercept = (r) => external(r) && Response.json([]);
  await Promise.all([assert.rejects(s.lookup(), /No synchronized lyrics found/),
    assert.rejects(s.lookup(), /No synchronized lyrics found/), s.play()]);
  assert.equal(s.online().length, 1);
  assert.equal(s.writes().length, 0);
  s.intercept = (r) => external(r) && Response.json([hit]);
  now.mock.mockImplementation(() => clock + 299999);
  await assert.rejects(s.lookup(), /No synchronized lyrics found/);
  assert.equal(s.online().length, 1);
  now.mock.mockImplementation(() => clock + 300000);
  const retry = s.lookup();
  now.mock.restore();
  assert.deepEqual(await retry, { lrc });
  assert.equal(s.online().length, 2);
  assert.equal(s.writes().length, 0);
});

test("a manual rescan bypasses a recent miss and invalidates old host lyrics", async (t) => {
  const s = await setup(t);
  s.intercept = (r) => external(r) && new Response(null, { status: 404 });
  await assert.rejects(s.lookup(), /No synchronized lyrics found/);
  s.intercept = (r) => external(r) && Response.json([hit]);
  s.invalidations.length = 0;
  await s.scan();
  assert.ok(s.invalidations.flat().includes("lyrics"));
  assert.deepEqual(await s.lookup(), { lrc });
  assert.equal(s.online().length, 2);
});

test("a failed network request is evicted instead of sharing a five-minute miss", async (t) => {
  const s = await setup(t);
  s.intercept = (r) => { if (external(r)) throw new Error("offline"); };
  await assert.rejects(s.lookup(), /offline/);
  s.intercept = (r) => external(r) && Response.json([hit]);
  assert.deepEqual(await s.lookup(), { lrc });
  assert.equal(s.online().length, 2);
});

test("service misses, ambiguous versions, empty cues and oversized responses stay unsaved", async (t) => {
  const s = await setup(t);
  for (const body of [null, [hit, hit], [{ ...hit, instrumental: true }], [{ ...hit, trackName: "歌.名 (Live)" }],
    [{ ...hit, syncedLyrics: "[00:10]   " }], [{ ...hit, syncedLyrics: null }], [{ ...hit, syncedLyrics: lrc + "a".repeat(2 << 20) }]]) {
    await s.scan();
    s.intercept = (r) => external(r) && (body ? Response.json(body) : new Response(null, { status: 404 }));
    await assert.rejects(s.lookup(), /No synchronized lyrics found/);
    await s.play();
    assert.equal(s.writes().length, 0);
  }
  assert.equal(s.online().length, 7);
});

test("duration uses seconds and mismatched recordings never get saved", async (t) => {
  const flac = Buffer.alloc(26);
  flac.write("fLaC");
  flac[4] = 128;
  flac[7] = 18;
  flac.writeUInt16BE(1000 << 4, 19);
  flac.writeUInt32BE(180000, 22);
  const original = Buffer.from(flac);
  const s = await setup(t, { [id]: flac });
  for (const duration of [183, 182]) {
    await s.scan();
    const start = s.online().length;
    s.intercept = (r) => external(r) && Response.json(new URL(r.url).pathname === "/api/search" ? [{ ...hit, duration }] : { ...hit, duration });
    if (duration === 183) await assert.rejects(s.lookup(), /No synchronized lyrics found/);
    else assert.deepEqual(await s.lookup(), { lrc });
    assert.equal(s.online().length - start, duration === 183 ? 2 : 1);
    const url = new URL(s.online()[start].url);
    assert.equal(url.pathname, "/api/get");
    assert.equal(url.searchParams.get("duration"), "180");
    await s.play();
    assert.equal(s.writes().length, duration === 183 ? 0 : 1);
  }
  assert.deepEqual(s.files.get(id), original);
});

const bilingual = { title: "晚风 Night-Breeze", artist: "远山", album: "林间[www.example.org]", ms: 258707 };
const studio = { trackName: "晚风", artistName: "远山乐队", albumName: "林间", duration: 258.7067, syncedLyrics: lrc };

async function mockSearch(t, candidates, first = null) {
  const { lookupLyrics } = await import(`../lrclib.js?case=${encodeURIComponent(t.name)}`);
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(new URL(url));
    if (requests.length === 1) return first || new Response(null, { status: 404 });
    return Response.json(candidates);
  });
  return { requests, run: (song = bilingual, current = () => true) => lookupLyrics(song, current) };
}

test("a title search recovers a bilingual title and band suffix without selecting a live recording", async (t) => {
  const { run, requests } = await mockSearch(t, [
    { ...studio, albumName: "演唱会现场", duration: 259, syncedLyrics: "[00:01]live" },
    { ...studio, artistName: "另一支乐队" }, studio, { ...studio, albumName: "其他专辑", duration: 254 },
  ]);
  assert.equal(await run(), lrc);
  assert.deepEqual(requests.map((x) => x.pathname), ["/api/get", "/api/search"]);
  assert.equal(requests[0].searchParams.get("album_name"), "林间");
  assert.deepEqual(Object.fromEntries(requests[1].searchParams), { track_name: "晚风" });
});

test("a band suffix alone can differ when the full bilingual title matches", async (t) => {
  const { run } = await mockSearch(t, [{ ...studio, trackName: bilingual.title }]);
  assert.equal(await run(), lrc);
});

test("a fallback rejects a tie even on the same album", async (t) => {
  const { run } = await mockSearch(t, [studio, { ...studio, duration: 259.1 }]);
  assert.equal(await run(), "");
});

test("the fallback prefers the exact album over a compilation", async (t) => {
  const full = { ...studio, artistName: bilingual.artist, trackName: bilingual.title };
  const { run } = await mockSearch(t, [{ ...full, albumName: "精选", syncedLyrics: "[00:01]other" }, full]);
  assert.equal(await run(), lrc);
});

for (const [name, song, candidate] of [
  ["other artist", bilingual, { ...studio, artistName: "另一个人" }],
  ["wrong album", bilingual, { ...studio, albumName: "林间现场" }],
  ["no album to corroborate", { ...bilingual, album: "" }, studio],
  ["live suffix", { ...bilingual, title: "晚风 Live" }, studio],
  ["remix suffix", { ...bilingual, title: "晚风 (Remix)" }, studio],
  ["wrong duration", bilingual, { ...studio, duration: 261 }],
  ["not synchronized", bilingual, { ...studio, syncedLyrics: null }],
]) {
  test(`title-only search never accepts ${name}`, async (t) => {
    const { run, requests } = await mockSearch(t, [candidate]);
    assert.equal(await run(song), "");
    assert.equal(requests.length, 2);
  });
}

test("a service failure is not a miss and cannot trigger a second request", async (t) => {
  const { run, requests } = await mockSearch(t, [studio], new Response(null, { status: 503 }));
  await assert.rejects(run(), /503/);
  assert.equal(requests.length, 1);
});

test("turning lookup off after the first request cancels the broader search", async (t) => {
  const { run, requests } = await mockSearch(t, [studio]);
  await assert.rejects(run(bilingual, () => requests.length === 0), /deferred/);
  assert.equal(requests.length, 1);
});

test("lookup timeout cancels the fetch and releases its timer", async (t) => {
  const { lookupLyrics } = await import("../lrclib.js?timeout");
  const timers = new Map();
  t.mock.method(globalThis, "setTimeout", (fn, ms) => { timers.set(ms, fn); return ms; });
  t.mock.method(globalThis, "clearTimeout", (key) => timers.delete(key));
  t.mock.method(globalThis, "fetch", (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("aborted")));
  }));
  const job = lookupLyrics({ title: "Song", artist: "Artist" }, () => true);
  await Promise.resolve();
  timers.get(5000)();
  await assert.rejects(job, /aborted/);
  assert.equal(timers.size, 0);
});

test("queued lookups respect Retry-After and never cache an outage as a miss", async (t) => {
  const s = await setup(t, { "/Artist - Second.flac": "another" });
  s.intercept = (r) => external(r) && new Response(null, { status: 429, headers: { "Retry-After": "60" } });
  const results = await Promise.allSettled([s.lookup(), s.lookup("/Artist - Second.flac")]);
  assert.deepEqual(results.map((r) => r.status), ["rejected", "rejected"]);
  await assert.rejects(s.lookup());
  assert.equal(s.online().length, 1);
  assert.equal(s.writes().length, 0);
});
