import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./webdav.mjs";

const a = "/专辑/A & B.flac", b = "/B.flac";
test("native listings and exact references, never fetch a playlist location", async (t) => {
  const { p, ids, calls, writes } = await fixture(t, {
    [a]: "audio", [b]: "audio",
    "/Lists/One.M3U8": ["\uFEFF#EXTM3U", "#EXTINF:1,Title", "..\\专辑\\A & B.flac", b,
      "https://dav.test/music/%E4%B8%93%E8%BE%91/A%20%26%20B.flac?token=private", "file:///B.flac",
      "https://other.test/music/B.flac", "https://dav.test/music2/B.flac", "../../B.flac", "D:\\Music\\B.flac",
      "/volume1/music/B.flac", "//other.test/B.flac", "file://other.test/B.flac", "missing.flac"].join("\r\n"),
    "/One.m3u": "", "/Radio.m3u8": "#EXTM3U\n#EXT-X-TARGETDURATION:5\nB.flac",
    "/Two.pls": `[playlist]\nFile10=${b}\nFile2=${a}\nNumberOfEntries=2\nVersion=2`,
    "/Three.xspf": `<x:playlist xmlns:x="http://xspf.org/ns/0/"><x:trackList><x:track><x:location>missing</x:location><x:location>专辑/A%20&amp;%20B.flac</x:location><x:location>B.flac</x:location></x:track></x:trackList></x:playlist>`,
  });
  const all = await p.playlists();
  assert.deepEqual((await p.library({ kind: "playlists" })).playlists, all);
  assert.deepEqual((await p.search({ query: "oNE", kind: "playlists" })).playlists, all.filter((x) => x.name === "One"));
  assert.equal(new Set(all.filter((x) => x.name === "One").map((x) => x.id)).size, 2);
  assert.ok(all.every((x) => x.mine && !x.tracks));
  assert.deepEqual(await ids(all.find((x) => x.trackCount === 4).id), [a, b, a, b]);
  assert.deepEqual(await ids(all.find((x) => x.name === "Two").id), [a, b]);
  assert.deepEqual(await ids(all.find((x) => x.name === "Three").id), [a]);
  assert.ok(!all.some((x) => x.name === "Radio" && x.trackCount));
  assert.equal((await p.library({ kind: "tracks" })).tracks.length, 2);
  assert.ok(!host.files.readText("index.json").includes("private"));
  assert.ok(calls.every((c) => c.url.startsWith("https://dav.test/music/")));
  assert.equal(calls.filter((c) => c.method === "GET").length, 7);
  assert.equal(writes().length, 0);
});

test("GBK playlists are playable but not silently transcoded", async (t) => {
  const { p, ids, writes } = await fixture(t, { "/中.flac": "audio", "/set.m3u": Buffer.from([0xd6, 0xd0, ...Buffer.from(".flac")]) });
  const [item] = await p.playlists();
  assert.ok(item.fixed);
  assert.deepEqual(await ids(item.id), ["/中.flac"]);
  await assert.rejects(p.addToPlaylist({ id: item.id, trackIds: ["/中.flac"] }));
  assert.equal(writes().length, 0);
});

test("library and search paginate summaries with stable ids", async (t) => {
  const { p } = await fixture(t, Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`/mix${i}.m3u`, ""])));
  const all = await p.playlists();
  assert.equal(all.length, 501);
  assert.deepEqual(await p.library({ kind: "playlists", offset: 500 }), { playlists: all.slice(500), more: false });
  assert.deepEqual(await p.search({ query: "mix", kind: "playlists", offset: 50 }), { playlists: all.slice(50, 100), more: true });
});
