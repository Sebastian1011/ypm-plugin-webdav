import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./webdav.mjs";

const song = "/music/歌.flac";

test("a writable share can be selected without changing the library root", async (t) => {
  const s = await fixture(t, { [song]: "audio", "/old.m3u": song });
  s.settings.playlistFolder = "/music/我的 歌单/";
  await s.scan();
  assert.equal(s.writes().length, 0);
  const item = await s.p.createPlaylist({ name: "mix" });
  await s.p.addToPlaylist({ id: item.id, trackIds: [song] });
  const path = "/music/我的 歌单/mix.m3u8";
  assert.deepEqual(s.writes().map((r) => r.path), ["/music/我的 歌单", path, path]);
  assert.equal(s.writes()[0].url, `${s.settings.server}/music/${encodeURIComponent("我的 歌单")}/`);
  assert.equal(s.files.get(path), "#EXTM3U\n../歌.flac\n");
  await s.scan();
  assert.deepEqual(await s.ids(item.id), [song]);
  assert.equal((await s.p.playlists()).length, 2);
});

test("a relative path to an existing folder needs no MKCOL", async (t) => {
  const s = await fixture(t, { [song]: "audio" });
  s.settings.playlistFolder = "music";
  await s.p.createPlaylist({ name: "mix" });
  assert.deepEqual(s.writes().map((r) => r.path), ["/music/mix.m3u8"]);
});

test("invalid destinations and missing parents never cause a fallback write", async (t) => {
  const s = await fixture(t, { [song]: "audio" });
  for (const path of ["../music", "/music/../other", "https://other.test/music", "//other.test/music", "a\\b", "/music/%2e%2e", "/.hidden", "/missing/Playlists"]) {
    s.settings.playlistFolder = path;
    await assert.rejects(s.p.createPlaylist({ name: "mix" }), path);
  }
  assert.equal(s.writes().length, 0);
  assert.equal((await s.p.library({ kind: "tracks" })).tracks.length, 1);
});

test("a settings change during preflight cancels creation", async (t) => {
  const s = await fixture(t, { [song]: "audio" });
  s.intercept = () => { s.settings.playlistFolder = "/music"; };
  await assert.rejects(s.p.createPlaylist({ name: "mix" }));
  assert.equal(s.writes().length, 0);
});

test("MKCOL 405: verify a concurrently created folder before conditional PUT", async (t) => {
  const s = await fixture(t, {});
  s.intercept = ({ method }) => { if (method === "MKCOL") s.set("/Playlists", null); };
  await s.p.createPlaylist({ name: "mix" });
  assert.deepEqual(s.calls.slice(-3).map((r) => [r.method, r.path]), [
    ["MKCOL", "/Playlists"], ["PROPFIND", "/Playlists"], ["PUT", "/Playlists/mix.m3u8"],
  ]);
  assert.equal(s.writes()[1].headers.get("if-none-match"), "*");
});

test("MKCOL 405: never write to an absent folder, a file or an existing playlist", async (t) => {
  const s = await fixture(t, {});
  for (const kind of ["missing", "file", "duplicate"]) {
    s.files.delete("/Playlists");
    s.intercept = ({ method }) => {
      if (method !== "MKCOL") return;
      if (kind === "file") s.set("/Playlists", "not a collection");
      if (kind === "duplicate") s.set("/Playlists/mix.m3u8", "keep");
      return new Response(null, { status: 405 });
    };
    await assert.rejects(s.p.createPlaylist({ name: "mix" }), kind === "duplicate" ? /already exists/ : /405/);
    assert.equal(s.calls.at(-1).method, "PROPFIND");
  }
  assert.equal(s.files.get("/Playlists/mix.m3u8"), "keep");
  assert.ok(s.writes().every((r) => r.method === "MKCOL"));
});
