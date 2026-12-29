// Vercel serverless handler: resolves a title on a watch site to that
// title's own watch page and redirects the browser straight to it.
// The shared logic lives in lib/watch.js.
import { resolveWatch } from "../lib/watch.js";

export default async function handler(req, res) {
  const params = new URL(req.url ?? "/", "http://localhost").searchParams;
  const site = params.get("site") ?? "";
  const target = await resolveWatch(site, {
    kind: params.get("kind") ?? "movie",
    tmdbId: params.get("tmdbId") ?? "",
  });
  if (!target) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Unknown watch site");
    return;
  }
  res.statusCode = 302;
  res.setHeader("Location", target);
  res.setHeader("Cache-Control", "no-store");
  res.end();
}
