// Vercel serverless entry for /api/auth/*.
//
// A single function is essential: every separate api/auth/*.js file becomes
// its own serverless function with its own memory, so an account created by
// /register would be invisible to /login and /me. vercel.json rewrites every
// /api/auth/* sub-path to this one function so the in-memory database and
// sessions stay shared across register/login/me/data/logout.
import { handleAuth } from "../lib/auth.js";

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  const url = new URL(req.url ?? "/", "http://localhost");
  // Rewrites preserve the original path in the query (see vercel.json);
  // fall back to the URL pathname (the local Node server uses that too).
  const qPath = url.searchParams.get("path");
  const pathname = qPath && qPath.startsWith("/api/auth") ? qPath : url.pathname;
  const handled = await handleAuth(req, res, pathname);
  if (!handled && !res.writableEnded) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "not_found" }));
  }
}
