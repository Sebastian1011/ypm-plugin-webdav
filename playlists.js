// Parse references without opening them. Only the normalized paths go into the
// index; the original document is fetched again for an edit.
import { decodePath, unescapeXml } from "./dav.js";
import { decodeText } from "./tags.js";
import { dirOf, extOf } from "./util.js";

export const playlistTypes = ["m3u", "m3u8", "pls", "xspf"];
export const playlistLimit = 2 << 20;
const encoder = new TextEncoder();
const invalid = () => new Error(host.t("Can't safely edit this playlist"));

function resolve(c, path, value, uri) {
  let p = value.trim().replace(/\\/g, "/");
  if (!p || p.startsWith("//")) return "";
  if (/^[a-z][\w+.-]*:/i.test(p)) {
    let u;
    try { u = new URL(p); } catch { return ""; }
    p = decodePath(u.pathname);
    if (u.protocol === "file:") {
      if (u.host || !p.startsWith("/")) return "";
    } else {
      if (u.origin !== c.origin || !/^https?:$/i.test(u.protocol) || !p.startsWith(c.basePath + "/")) return "";
      p = p.slice(c.basePath.length);
    }
  } else if (uri) {
    p = decodePath(p.split(/[?#]/)[0]);
  }
  const parts = p.startsWith("/") ? [] : dirOf(path).split("/").filter(Boolean);
  for (const part of p.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!parts.pop()) return "";
    } else parts.push(part);
  }
  return "/" + parts.join("/");
}

function relative(path, track, uri) {
  const dir = dirOf(path).split("/").filter(Boolean), dest = track.slice(1).split("/");
  let i = 0;
  while (i < dir.length && dir[i] === dest[i]) i++;
  const name = dest.slice(i).map((s) => uri ? encodeURIComponent(s) : s).join("/");
  if (/[\r\n]/.test(name)) throw invalid();
  const result = "../".repeat(dir.length - i) + name;
  return /^(?:#|\s|[a-z][\w+.-]*:)/i.test(result) ? `./${result}` : result;
}

// A slot includes any metadata belonging to a track. Keep the text between
// slots (comments, headers and extensions) in place, even for hidden tracks.
function slots(text, rows, end, make) {
  return (order) => {
    let out = "", pos = 0, i = 0;
    const kept = order.length < rows.length ? new Set(order) : null;
    for (const row of rows) {
      out += text.slice(pos, row.start);
      if (!kept || kept.has(row)) {
        const item = order[i++];
        out += text.slice(item.start, item.end);
      }
      pos = row.end;
    }
    out += text.slice(pos, end);
    for (let i = rows.length; i < order.length; i++) out += make(order[i].location);
    return out + text.slice(end);
  };
}

function m3u(text, nl) {
  const rows = [];
  if (/^\s*#EXT-X-/im.test(text)) return { rows }; // HLS is not a song list.
  let info = null, fixed = false;
  const body = !text || text.endsWith(nl) ? text : text + nl;
  let start = 0;
  for (const line of body.split(nl)) {
    const s = line.trim(), end = start + line.length + nl.length;
    if (info !== null && (!s || s.startsWith("#"))) fixed = true;
    if (/^#EXTINF:/i.test(s)) info = start;
    else if (/^#(?:EXT(?!M3U\b)|KODIPROP|VLCOPT)/i.test(s)) fixed = true;
    else if (s && !s.startsWith("#")) {
      rows.push({ start: info ?? start, end, location: s });
      info = null;
    }
    start = end;
  }
  const render = slots(body, rows, body.length, (s) => s + nl);
  return { rows, render: fixed ? null : (order) => {
    const result = render(order);
    return text && !text.endsWith(nl) ? result.slice(0, -nl.length) : result;
  } };
}

function pls(text, nl) {
  const lines = text.split(nl), entries = new Map(), fields = new Map();
  let fixed = false, header = false, count = -1, insert = lines.length;
  for (const [i, line] of lines.entries()) {
    const s = line.trim();
    if (!s || /^[;#]/.test(s)) continue;
    if (/^\[playlist\]$/i.test(s)) {
      if (header) fixed = true;
      header = true;
      continue;
    }
    if (!header) fixed = true;
    const m = /^(\s*(File|Title|Length))(\d+)(\s*=\s*)(.*)$/i.exec(line);
    if (m) {
      const n = Number(m[3]), key = m[2].toLowerCase();
      if (!entries.has(n)) entries.set(n, { n });
      const entry = entries.get(n);
      if (!Number.isSafeInteger(n) || !n || key in entry) fixed = true;
      entry[key] = m[5];
      fields.set(i, entry);
    } else if (/^NumberOfEntries\s*=\s*\d+$/i.test(s)) {
      if (count !== -1) fixed = true;
      count = i;
      insert = Math.min(insert, i);
    } else if (/^Version\s*=/i.test(s)) insert = Math.min(insert, i);
    else fixed = true;
  }
  const rows = [...entries.values()].filter((e) => e.file).sort((a, b) => a.n - b.n);
  for (const row of rows) row.location = row.file;
  if (!header || rows.length !== entries.size) fixed = true;
  if (insert === lines.length && !lines.at(-1)) insert--;
  // FileN determines order in PLS; renumber its TitleN and LengthN in place.
  return { rows, render: fixed ? null : (order) => {
    const numbers = new Map(order.map((r, i) => [r, i + 1]));
    const out = [];
    for (let i = 0; i <= lines.length; i++) {
      if (i === insert) {
        for (const row of order) if (!row.n) out.push(`File${numbers.get(row)}=${row.location}`);
        if (count === -1) out.push(`NumberOfEntries=${order.length}`);
      }
      if (i === lines.length) break;
      const row = fields.get(i);
      if (row && !numbers.has(row)) continue;
      if (row) out.push(lines[i].replace(/\d+/, String(numbers.get(row))));
      else if (i === count) out.push(lines[i].replace(/\d+/, String(order.length)));
      else out.push(lines[i]);
    }
    return out.join(nl);
  } };
}

// QuickJS has no DOM. Only direct XSPF children count; never interpret tags in
// comments, CDATA or extension payloads. Keep complete track nodes for edits.
function xspf(text, nl) {
  const rows = [], stack = [];
  let prefix, row, listEnd, emptyEnd, fixed = false;
  if (/<!DOCTYPE|\bxml:base\s*=/i.test(text)) throw invalid();
  const token = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(\/?)([\w.:-]+)(?:[^<>"']|"[^"]*"|'[^']*')*>/g;
  let pos = 0;
  for (const match of text.matchAll(token)) {
    const [tag, close, name] = match, start = match.index, end = start + tag.length;
    if (text.slice(pos, start).includes("<")) throw invalid();
    pos = end;
    if (!name) continue;
    if (!stack.length) {
      if (prefix !== undefined || !/^(?:[\w.-]+:)?playlist$/.test(name)) throw invalid();
      prefix = name.slice(0, -8);
    }
    const empty = tag.endsWith("/>");
    if (!close) {
      stack.push({ name, end });
      // Playlist-level extensions (e.g. VLC) can store a second ordering by
      // track id. Moving the track nodes alone would invalidate that ordering.
      if (stack.length === 2 && name === prefix + "extension") fixed = true;
      if (stack.length === 2 && name === prefix + "trackList") {
        if (listEnd !== undefined) throw invalid();
        if (empty) emptyEnd = end;
      }
      if (stack.length === 3 && stack[1].name === prefix + "trackList" && name === prefix + "track") {
        row = { start, locations: [] };
      }
      if (!empty) continue;
    }
    const open = stack.pop();
    if (!open || open.name !== name) throw invalid();
    if (row && stack.length === 3 && name === prefix + "location" && !empty) {
      const value = text.slice(open.end, start).trim();
      if (value.startsWith("<![CDATA[") && value.endsWith("]]>")) row.locations.push(value.slice(9, -3));
      else if (value.includes("<")) fixed = true;
      else row.locations.push(unescapeXml(value));
    }
    if (row && stack.length === 2) {
      rows.push({ ...row, end });
      row = null;
    }
    if (stack.length === 1 && name === prefix + "trackList") listEnd = start;
  }
  if (stack.length || listEnd === undefined || text.slice(pos).trim()) throw invalid();
  const make = (s) => `<${prefix}track><${prefix}location>${s}</${prefix}location></${prefix}track>${nl}`;
  if (emptyEnd) {
    text = text.slice(0, emptyEnd - 2) + `></${prefix}trackList>` + text.slice(emptyEnd);
    listEnd = emptyEnd - 1;
  }
  return { rows, render: fixed ? null : slots(text, rows, listEnd, make) };
}

export function parsePlaylist(c, path, bytes) {
  if (bytes.length > playlistLimit) throw invalid();
  const ext = extOf(path), text = decodeText(bytes);
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? "\uFEFF" : "";
  const utf8 = encoder.encode(bom + text);
  const nl = text.match(/\r\n|\r|\n/)?.[0] || "\n";
  const doc = ext === "xspf" ? xspf(text, nl) : ext === "pls" ? pls(text, nl) : m3u(text, nl);
  const fixed = !doc.render || text.includes("\0") || /[\r\n]/.test(text.split(nl).join("")) ||
    utf8.length !== bytes.length || !utf8.every((x, i) => bytes[i] === x) ||
    (ext === "xspf" && /^<\?xml\b[^>]*encoding\s*=\s*["'](?!utf-?8["'])/i.test(text));
  const refs = doc.rows.map((r) => (r.locations || [r.location]).map((s) => resolve(c, path, s, ext === "xspf")).filter(Boolean));
  return { ...doc, bom, entry: { refs, fixed, hash: host.crypto.md5(bom + text) } };
}

export function playlistPaths(entry, byPath) {
  return entry.refs.map((choices) => choices.find((p) => byPath.has(p)));
}

export function rewrite(c, path, doc, byPath, { add, remove, from, to }) {
  if (doc.entry.fixed) throw invalid();
  const paths = playlistPaths(doc.entry, byPath);
  let order = doc.rows.slice();
  if (add) {
    for (const p of add) order.push({ location: relative(path, p, extOf(path) === "xspf") });
  } else if (remove) {
    order = order.filter((_, i) => !remove.includes(paths[i]));
  } else {
    const visible = order.filter((_, i) => paths[i]);
    if (!Number.isInteger(from) || !Number.isInteger(to) || !visible[from] || !visible[to]) throw invalid();
    visible.splice(to, 0, visible.splice(from, 1)[0]);
    let j = 0;
    order = order.map((r, i) => paths[i] ? visible[j++] : r);
  }
  const text = doc.bom + doc.render(order);
  const bytes = encoder.encode(text), { entry } = parsePlaylist(c, path, bytes);
  const old = new Map(doc.rows.map((r, i) => [r, doc.entry.refs[i]]));
  const expected = order.map((r, i) => old.get(r) || [add[i - doc.rows.length]]);
  if (entry.fixed || JSON.stringify(entry.refs) !== JSON.stringify(expected)) throw invalid();
  return { bytes, entry };
}
