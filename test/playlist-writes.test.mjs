import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./webdav.mjs";

const a = "/a.flac", b = "/b.flac", c = "/曲 & 3.flac", tracks = { [a]: "a", [b]: "b", [c]: "c" };
const mix = "/mix.m3u";

test("create a playlist once and add its first track separately", async (t) => {
  const { p, ids, files, writes } = await fixture(t, tracks);
  for (const name of ["../a", "..", "a/b", "a\\b", "\n", ""]) await assert.rejects(p.createPlaylist({ name }));
  assert.equal(writes().length, 0);
  const item = await p.createPlaylist({ name: "心 情" });
  assert.equal(item.trackCount, 0);
  assert.deepEqual(writes().map((r) => r.method), ["MKCOL", "PUT"]);
  assert.equal(writes()[1].headers.get("if-none-match"), "*");
  await p.addToPlaylist({ id: item.id, trackIds: [c] });
  assert.match(files.get("/Playlists/心 情.m3u8"), /\.\.\/曲 & 3\.flac/);
  assert.deepEqual(await ids(item.id), [c]);
  await assert.rejects(p.createPlaylist({ name: "心 情" }));
  await assert.rejects(p.addToPlaylist({ id: item.id, trackIds: ["/not-in-library.flac"] }));
  await assert.rejects(p.addToPlaylist({ id: a, trackIds: [b] }));
  assert.equal(writes().length, 3);
});

const m3u = "\uFEFF#EXTM3U\r\n#keep\r\n#EXTINF:9,Artist A\r\na.flac\r\nmissing.flac\r\nb.flac\r\n";
for (const [ext, content] of Object.entries({
  m3u, m3u8: m3u,
  pls: "[playlist]\n;keep\nFile1=a.flac\nTitle1=Artist A\nLength1=9\nFile2=missing.flac\nFile3=b.flac\nNumberOfEntries=3\nVersion=2\n",
  xspf: '<playlist xmlns="http://xspf.org/ns/0/"><title>keep</title><trackList><track><location>a.flac</location><title>Artist A</title></track><track><location>missing.flac</location></track><track><location>b.flac</location></track></trackList></playlist>',
})) {
  test(`${ext}: edits preserve source metadata and unmatched entries`, async (t) => {
    const path = `/mix.${ext}`;
    const { p, ids, files, tags, writes, scan } = await fixture(t, { ...tracks, [path]: content });
    const [{ id, fixed }] = await p.playlists();
    assert.ok(!fixed);
    const original = tags.get(path);
    assert.deepEqual(await ids(id), [a, b]);
    await p.movePlaylistTrack({ id, from: 0, to: 1 });
    assert.deepEqual(await ids(id), [b, a]);
    assert.equal(writes()[0].headers.get("if-match"), original);
    await p.addToPlaylist({ id, trackIds: [c] });
    await p.removeFromPlaylist({ id, trackIds: [b] });
    assert.equal(writes().length, 3);
    const out = files.get(path);
    for (const part of ["keep", "missing.flac", "Artist A"]) assert.ok(out.includes(part), out);
    if (ext === "pls") assert.match(out, /NumberOfEntries=3/);
    if (ext.startsWith("m3u")) {
      assert.ok(out.startsWith("\uFEFF#EXTM3U\r\n#keep\r\n"));
      assert.ok(out.includes("#EXTINF:9,Artist A\r\na.flac\r\n"));
    }
    await scan();
    assert.deepEqual(await ids(id), [a, c]);
    assert.ok(writes().every((r) => r.path === path && r.method === "PUT" && r.redirect === "manual"));
  });
}

test("positions from an open detail must not reorder a changed playlist after a rescan", async (t) => {
  const s = await fixture(t, { ...tracks, [mix]: `${a}\n${b}` });
  const [{ id }] = await s.p.playlists();
  assert.deepEqual(await s.ids(id), [a, b]);
  s.set(mix, `${c}\n${a}\n${b}`);
  await s.scan();
  await assert.rejects(s.p.movePlaylistTrack({ id, from: 0, to: 1 }));
  assert.equal(s.writes().length, 0);
  assert.deepEqual(await s.ids(id), [c, a, b]);
  await s.p.movePlaylistTrack({ id, from: 0, to: 1 });
  assert.deepEqual(await s.ids(id), [a, c, b]);
});

test("no validator: an observed conflict forces rereading even with the same size and timestamp", async (t) => {
  const s = await fixture(t, tracks, { defer: true });
  s.set(mix, a, "");
  await s.scan();
  const [{ id }] = await s.p.playlists();
  s.set(mix, b, "");
  await assert.rejects(s.p.addToPlaylist({ id, trackIds: [c] }));
  await s.scan();
  assert.deepEqual(await s.ids(id), [b]);
});

test("removal keeps surrounding comments and following entries in place", async (t) => {
  const s = await fixture(t, { ...tracks, [mix]: "#head\na.flac\n#next\nb.flac" });
  const [{ id }] = await s.p.playlists();
  await s.p.removeFromPlaylist({ id, trackIds: [a] });
  assert.equal(s.files.get(mix), "#head\n#next\nb.flac");
});

test("XSPF inserts encoded locations into a prefixed, self-closing track list", async (t) => {
  const path = "/sets/empty.xspf";
  const s = await fixture(t, { ...tracks, [path]: '<x:playlist xmlns:x="http://xspf.org/ns/0/"><x:trackList /></x:playlist>' });
  const [{ id }] = await s.p.playlists();
  await s.p.addToPlaylist({ id, trackIds: [c] });
  assert.deepEqual(await s.ids(id), [c]);
  assert.ok(s.files.get(path).includes("<x:location>../%E6%9B%B2%20%26%203.flac</x:location>"));
});

test("unsafe structures cannot be rewritten", async (t) => {
  const s = await fixture(t, { ...tracks, [mix]: "#EXTM3U\na.flac\n#EXTINF:0,dangling",
    "/unsupported.pls": "[playlist]\nFile1=a.flac\nFile1=b.flac",
    "/custom.xspf": '<playlist xmlns:vlc="http://www.videolan.org/vlc/playlist/ns/0/"><trackList><track><location>a.flac</location></track></trackList><extension application="vlc"><vlc:item tid="0"/></extension></playlist>',
    "/mixed.xspf": '<playlist xmlns="http://xspf.org/ns/0/"><trackList><track><location>a.flac</location></track></trackList></playlist>junk',
    "/live.m3u8": "#EXTM3U\n#EXT-X-VERSION:3\na.flac" });
  const items = await s.p.playlists();
  assert.deepEqual(await s.ids(items.find((x) => x.name === "custom").id), [a]);
  for (const item of items) {
    assert.ok(item.fixed, item.name);
    await assert.rejects(s.p.addToPlaylist({ id: item.id, trackIds: [b] }));
  }
  assert.equal(s.writes().length, 0);
});

test("only remove all occurrences on explicit confirmation", async (t) => {
  const { p, ids, writes } = await fixture(t, { ...tracks, [mix]: "a.flac\nb.flac\na.flac" });
  const [{ id }] = await p.playlists();
  await assert.rejects(p.removeFromPlaylist({ id, trackIds: [a] }));
  assert.equal(writes().length, 0);
  assert.deepEqual(await ids(id), [a, b, a]);
  host.ui.dialog = async (opts) => { assert.match(JSON.stringify(opts), /2/); return true; };
  await p.removeFromPlaylist({ id, trackIds: [a] });
  assert.deepEqual(await ids(id), [b]);
});

for (const tag of ['"strong"', 'W/"weak"', ""]) {
  test(`reread and compare before PUT: ${tag || "no validator"}`, async (t) => {
    const s = await fixture(t, tracks, { defer: true });
    s.set(mix, "a.flac", tag);
    await s.scan();
    const [{ id }] = await s.p.playlists();
    s.set(mix, "b.flac", tag);
    await assert.rejects(s.p.addToPlaylist({ id, trackIds: [c] }));
    assert.equal(s.writes().length, 0);
    s.set(mix, "a.flac", tag);
    await s.p.addToPlaylist({ id, trackIds: [b] });
    assert.equal(s.writes()[0].headers.get("if-match"), tag === '"strong"' ? tag : null);
  });
}

test("failed requests and write redirects never replace the index or retry", async (t) => {
  const s = await fixture(t, { ...tracks, [mix]: "a.flac" });
  const [{ id }] = await s.p.playlists();
  for (const status of [412, 403, 307, 500]) {
    s.intercept = (r) => r.method === "PUT" && new Response(null, { status, headers: { location: "https://other.test/" } });
    await assert.rejects(s.p.addToPlaylist({ id, trackIds: [b] }));
    assert.deepEqual(await s.ids(id), [a]);
  }
  assert.equal(s.writes().length, 4);
  assert.equal(s.files.get(mix), "a.flac");
});

test("overlapping writes are rejected; a change of source aborts the pending edit", async (t) => {
  const s = await fixture(t, { ...tracks, [mix]: "a.flac" });
  const [{ id }] = await s.p.playlists();
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  s.intercept = async (r) => { if (r.method === "GET") { started.resolve(); await gate.promise; } };
  const first = s.p.addToPlaylist({ id, trackIds: [b] });
  await started.promise;
  await assert.rejects(s.p.addToPlaylist({ id, trackIds: [c] }));
  s.settings.server = "https://other.test/music";
  gate.resolve();
  await assert.rejects(first);
  assert.equal(s.writes().length, 0);
});
