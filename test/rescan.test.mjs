import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./webdav.mjs";

const a = "/a.flac", b = "/b.flac", mix = "/sets/mix.m3u8";

test("menu is offline, saved settings rescan, concurrent scans coalesce", async (t) => {
  const s = await fixture(t, { [a]: "a", [mix]: a });
  s.calls.length = s.invalidations.length = 0;
  const [action] = await s.p.trackMenu({ track: { id: a } });
  assert.equal(s.calls.length, 0);
  await s.p.testConnection({ settings: { ...s.settings, password: "not saved" } });
  assert.equal(s.p._scanning(), null);
  s.calls.length = 0;
  const first = await s.p.menuAction(action);
  const second = await s.p.menuAction(action);
  assert.notEqual(first.toast, second.toast);
  await s.p._scanning();
  assert.deepEqual(s.calls.map((x) => x.method), ["PROPFIND", "PROPFIND"]);
  assert.deepEqual(s.invalidations.flat().sort(), ["library", "playlist"]);
  await s.scan();
  assert.equal(s.invalidations.length, 2);
  assert.equal(s.writes().length, 0);
});

test("old indexes, changed audio and changed playlists share a single scan", async (t) => {
  const s = await fixture(t, { [a]: "a", [mix]: a + "\n" + b }, { defer: true });
  host.files.write("index.json", JSON.stringify({ sig: "1|https://dav.test/music|", scanned: 1, files: { [a]: { s: 1, m: "Wed, 02 Sep 2026 12:00:00 GMT", t: "Cached", r: 1 } }, covers: {} }));
  await s.scan();
  assert.equal((await s.p.library({ kind: "tracks" })).tracks[0].name, "Cached");
  const [{ id }] = await s.p.playlists();
  assert.deepEqual(await s.ids(id), [a]);
  s.set(b, "b");
  s.files.delete(a);
  await s.scan();
  assert.deepEqual(await s.ids(id), [b]);
  assert.equal(s.calls.filter((r) => r.method === "GET" && r.path === mix).length, 1);
  s.set(mix, b + "\n" + b);
  await s.scan();
  assert.deepEqual(await s.ids(id), [b, b]);
  s.files.delete(mix);
  await s.scan();
  assert.deepEqual(await s.p.playlists(), []);
  await assert.rejects(s.p.playlist({ id }));
});

test("temporary folder and file failures retain old data and retry", async (t) => {
  const s = await fixture(t, { [a]: "a", [mix]: a });
  const [{ id }] = await s.p.playlists();
  s.set(mix, "");
  for (const path of ["/sets", mix]) {
    s.intercept = (r) => r.path === path && new Response(null, { status: 503 });
    await s.scan();
    assert.deepEqual(await s.ids(id), [a]);
  }
  s.intercept = null;
  await s.scan();
  assert.deepEqual(await s.ids(id), []);
});

test("oversized and off-site documents do not block other playlists or cause new requests", async (t) => {
  const s = await fixture(t, { [a]: "a", [mix]: a, "/large.m3u8": "a".repeat(2 ** 21 + 1), "/cdn.m3u": a }, { defer: true });
  s.intercept = (r) => r.path === "/cdn.m3u" && Response.redirect("https://cdn.test/list");
  await s.scan();
  assert.deepEqual((await s.p.playlists()).map((x) => x.name), ["mix"]);
  assert.ok(s.calls.every((r) => r.path !== "/large.m3u8" && r.url.startsWith(s.settings.server)));
});

test("an older in-flight scan does not discard a newly created playlist", async (t) => {
  const s = await fixture(t, { [a]: "a", [mix]: a });
  s.set(mix, "");
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  s.intercept = async (r) => { if (r.path === mix) { started.resolve(); await gate.promise; } };
  const running = s.scan();
  await Promise.race([started.promise, running.then(() => assert.fail("scan never requested playlist"))]);
  const { id } = await s.p.createPlaylist({ name: "other" });
  await s.p.addToPlaylist({ id, trackIds: [a] });
  gate.resolve();
  await running;
  assert.deepEqual(await s.ids(id), [a]);
});
