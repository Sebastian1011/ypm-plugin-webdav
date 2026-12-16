// A stand-in for the app's `host` object, so the plugin can run under Node
// for tests. Files go to a temporary data folder.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, mkdtempSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

export function makeHost(settings, dataDir = mkdtempSync(join(tmpdir(), "ypm-webdav-"))) {
  const files = join(dataDir, "files");
  const store = {};
  const file = (n) => {
    if (!n || n.includes("..") || n.startsWith("/") || n.includes(":")) throw new Error(`files: invalid name: ${n}`);
    return join(files, n);
  };
  globalThis.host = {
    platform: "darwin",
    dataDir,
    storage: { get: (k) => store[k] ?? null, set: (k, v) => (store[k] = v), remove: (k) => delete store[k] },
    setting: (k) => settings[k] ?? "",
    cache: { invalidate() {} },
    language: () => "en",
    t: (s) => s,
    crypto: { md5: (s) => createHash("md5").update(s).digest("hex") },
    files: {
      write(n, data) {
        const f = file(n);
        mkdirSync(dirname(f), { recursive: true });
        writeFileSync(f, typeof data === "string" ? data : Buffer.from(data));
        return pathToFileURL(f).href;
      },
      read: (n) => (existsSync(file(n)) ? new Uint8Array(readFileSync(file(n))) : null),
      readText: (n) => (existsSync(file(n)) ? readFileSync(file(n), "utf8") : null),
      url: (n) => (existsSync(file(n)) ? pathToFileURL(file(n)).href : null),
      remove: (n) => rmSync(file(n), { force: true }),
    },
  };
  return dataDir;
}
