// Vercel serverless handler: resolves a title on a download site to that
// title's own page and redirects the browser straight to it.
// The shared logic lives in lib/download.js.
import { resolveDownload } from "../lib/download.js";

export default async function handler(req, res) {
  const params = new URL(req.url ?? "/", "http://localhost").searchParams;
  const site = params.get("site") ?? "";
  const target = await resolveDownload(site, {
    title: params.get("title") ?? "",
    year: params.get("year") ?? "",
    kind: params.get("kind") ?? "movie",
    tmdbId: params.get("tmdbId") ?? "",
  });
  if (!target) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Unknown download site");
    return;
  }
  res.statusCode = 302;
  res.setHeader("Location", target);
  res.setHeader("Cache-Control", "no-store");
  res.end();
}
