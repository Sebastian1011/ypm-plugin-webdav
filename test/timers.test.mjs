import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./webdav.mjs";
import { config, list, locate, ranged } from "../dav.js";

// YesPlayMusic implements AbortSignal.timeout using a timer that lives until
// it fires. Simulate all requests finishing inside one timeout window.
function hostTimers(t) {
  const pending = new Map();
  let id = 0;
  t.mock.method(globalThis, "setTimeout", (fn, ms) => {
    if (pending.size >= 1000) throw new Error("too many timers");
    pending.set(++id, { fn, ms });
    return id;
  });
  t.mock.method(globalThis, "clearTimeout", (n) => pending.delete(n));
  t.mock.method(AbortSignal, "timeout", (ms) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });
  return pending;
}

test("a scan exceeding the host timer quota still reads every track", async (t) => {
  const tracks = Object.fromEntries(Array.from({ length: 3099 }, (_, i) => [`/${i}.flac`, "audio"]));
  const s = await fixture(t, tracks, { defer: true });
  const pending = hostTimers(t);
  t.mock.method(console, "warn", () => {});
  await s.scan();
  const entries = Object.values(JSON.parse(host.files.readText("index.json")).files);
  assert.equal(entries.filter((x) => x.r === 1).length, 3099);
  assert.equal(pending.size, 0);
});

test("listing, playback probes and ranged reads release timers on errors", async (t) => {
  const s = await fixture(t, {}, { defer: true });
  const c = config({ ...s.settings, username: "test" });
  const pending = hostTimers(t);
  s.intercept = () => { throw new Error("offline"); };
  await assert.rejects(list(c, "/"), /offline/);
  await assert.rejects(locate(c, "/a.flac"), /offline/);
  await assert.rejects(ranged(c, "/a.flac", [0, 1]), /offline/);
  assert.equal(pending.size, 0);
});

test("timeouts still abort stalled requests at their original deadlines", async (t) => {
  const s = await fixture(t, {}, { defer: true });
  const c = config({ ...s.settings, username: "test" });
  const pending = hostTimers(t);
  t.mock.method(globalThis, "fetch", (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("aborted")));
  }));
  for (const [start, ms] of [[() => list(c, "/"), 45000], [() => locate(c, "/a.flac"), 20000]]) {
    const result = start();
    const [timer] = pending.values();
    assert.equal(timer.ms, ms);
    timer.fn();
    await assert.rejects(result, /aborted/);
    assert.equal(pending.size, 0);
  }
});
