// In-memory WebDAV server. No real network requests or credentials.
import { rmSync } from "node:fs";
import { makeHost } from "./host.mjs";

let instance = 0;
export async function fixture(t, entries, options = {}) {
  const settings = { server: "https://dav.test/music" };
  const dir = makeHost(settings);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const calls = [], invalidations = [];
  host.cache = { invalidate: (paths) => invalidations.push(paths) };
  host.ui = { dialog: async () => false };
  const files = new Map([["/", null]]), tags = new Map();
  let seq = 0;
  function set(path, data, tag = `"${++seq}"`) {
    const parent = path.slice(0, path.lastIndexOf("/")) || "/";
    if (!files.has(parent)) set(parent, null);
    files.set(path, data);
    tags.set(path, tag);
  }
  for (const [p, data] of Object.entries(entries)) set(p, data);
  const server = { settings, calls, invalidations, files, set, tags, writes: () => calls.filter((c) => !["GET", "PROPFIND"].includes(c.method)) };
  t.mock.method(globalThis, "fetch", async (url, { method = "GET", headers, body, redirect }) => {
    const path = decodeURIComponent(new URL(url).pathname.slice(6)).replace(/\/$/, "") || "/";
    const call = { method, path, headers: new Headers(headers), url, redirect };
    calls.push(call);
    const override = await server.intercept?.(call);
    if (override) return override;
    const status = (status) => new Response(null, { status });
    const tag = tags.get(path);
    if (method === "MKCOL") {
      if (files.has(path)) return status(405);
      set(path, null);
      return status(201);
    }
    if (method === "PUT") {
      if (call.headers.get("if-none-match") === "*" && files.has(path)) return status(412);
      if (call.headers.has("if-match") && call.headers.get("if-match") !== tag) return status(412);
      set(path, typeof body === "string" ? body : new TextDecoder("utf-8", { ignoreBOM: true }).decode(body), tag === "" ? "" : undefined);
      return new Response(null, { status: 201, headers: { ETag: tags.get(path) } });
    }
    if (!files.has(path)) return status(404);
    if (method === "GET") return new Response(files.get(path), { headers: tag ? { ETag: tag } : {} });
    if (method !== "PROPFIND") return status(405);
    let xml = '<d:multistatus xmlns:d="DAV:">';
    for (const [p, data] of files) {
      if (p !== path && (headers.Depth === "0" || (p.slice(0, p.lastIndexOf("/")) || "/") !== path)) continue;
      const href = p.split("/").map(encodeURIComponent).join("/");
      xml += `<d:response><d:href>/music${href}</d:href><d:propstat><d:prop>
        <d:resourcetype>${data === null ? "<d:collection/>" : ""}</d:resourcetype>
        <d:getcontentlength>${data == null ? 0 : Buffer.byteLength(data)}</d:getcontentlength>
        <d:getlastmodified>Wed, 02 Sep 2026 12:00:00 GMT</d:getlastmodified>
        <d:getetag>${tags.get(p) || ""}</d:getetag></d:prop></d:propstat></d:response>`;
    }
    return new Response(xml + "</d:multistatus>", { status: 207 });
  });
  const p = await import(`../index.js?fixture=${++instance}`);
  server.p = p;
  server.scan = async () => { await p.testConnection({ settings }); await p._scanning(); };
  server.ids = async (id) => (await p.playlist({ id })).tracks.map((x) => x.id);
  if (!options.defer) {
    await p.account();
    await p._scanning();
  }
  return server;
}
