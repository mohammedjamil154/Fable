// Vercel serverless handler. The shared logic lives in lib/tmdb.js.
import tmdbRequest from "../lib/tmdb.js";

export default async function handler(req, res) {
  const params = new URL(req.url ?? "/", "http://localhost").searchParams;
  const path = params.get("path") ?? "";
  params.delete("path");
  const result = await tmdbRequest(path, Object.fromEntries(params.entries()));
  res.statusCode = result.status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (result.cache) res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.end(JSON.stringify(result.body));
}
