import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import tmdbRequest from "./lib/tmdb.js";

const root = resolve("dist");
const healthPath = "/_fable/health";
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

async function handle(req, res) {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (url.pathname === healthPath) {
    res.writeHead(204);
    res.end();
    return;
  }

  if (url.pathname === "/api/tmdb") {
    const path = url.searchParams.get("path") ?? "";
    url.searchParams.delete("path");
    const result = await tmdbRequest(path, Object.fromEntries(url.searchParams.entries()));
    const headers = { "Content-Type": "application/json; charset=utf-8" };
    if (result.cache) headers["Cache-Control"] = "public, s-maxage=600";
    res.writeHead(result.status, headers);
    res.end(JSON.stringify(result.body));
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400);
    res.end("Bad path");
    return;
  }

  let file = pathname === "/" ? resolve(root, "index.html") : resolve(root, `.${pathname}`);
  if (file !== resolve(root, "index.html") && !file.startsWith(`${root}${sep}`)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const info = await stat(file);
    if (info.isDirectory()) file = resolve(file, "index.html");
  } catch {
    file = resolve(root, "index.html");
  }

  try {
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": mimeTypes[extname(file)] ?? "application/octet-stream", "Cache-Control": pathname.startsWith("/assets/") && extname(file) !== ".html" ? "public, max-age=31536000, immutable" : "no-cache" });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = createServer((req, res) => {
  handle(req, res).catch(() => {
    if (!res.headersSent) res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad request");
  });
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, "0.0.0.0");
