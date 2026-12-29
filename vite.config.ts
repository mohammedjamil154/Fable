import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";

const api = (): Plugin => ({
  name: "fable-api",
  configureServer(server) {
    const env = loadEnv("development", process.cwd(), "");
    if (env.TMDB_API_KEY) process.env.TMDB_API_KEY = env.TMDB_API_KEY;
    if (env.FANART_API_KEY) process.env.FANART_API_KEY = env.FANART_API_KEY;
    server.middlewares.use("/api/tmdb", async (req, res) => {
      try {
        const params = new URL(req.url ?? "", "http://localhost").searchParams;
        const path = params.get("path") ?? "";
        params.delete("path");
        const { default: tmdbRequest } = await server.ssrLoadModule("/lib/tmdb.js");
        const result = await tmdbRequest(path, Object.fromEntries(params.entries()));
        res.statusCode = result.status;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        if (result.cache) res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
        res.end(JSON.stringify(result.body));
      } catch {
        res.statusCode = 502;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: "TMDB is unreachable" }));
      }
    });
    server.middlewares.use("/api/download", async (req, res) => {
      try {
        const params = new URL(req.url ?? "", "http://localhost").searchParams;
        const { resolveDownload } = await server.ssrLoadModule("/lib/download.js") as { resolveDownload: (site: string, p: Record<string, string>) => Promise<string | null> };
        const target = await resolveDownload(params.get("site") ?? "", {
          title: params.get("title") ?? "",
          year: params.get("year") ?? "",
          kind: params.get("kind") ?? "movie",
          tmdbId: params.get("tmdbId") ?? "",
        });
        if (!target) throw new Error("unknown site");
        res.statusCode = 302;
        res.setHeader("Location", target);
        res.setHeader("Cache-Control", "no-store");
        res.end();
      } catch {
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: "Unknown download site" }));
      }
    });
    server.middlewares.use("/api/watch", async (req, res) => {
      try {
        const params = new URL(req.url ?? "", "http://localhost").searchParams;
        const { resolveWatch } = await server.ssrLoadModule("/lib/watch.js") as { resolveWatch: (site: string, p: Record<string, string>) => Promise<string | null> };
        const target = await resolveWatch(params.get("site") ?? "", {
          kind: params.get("kind") ?? "movie",
          tmdbId: params.get("tmdbId") ?? "",
        });
        if (!target) throw new Error("unknown site");
        res.statusCode = 302;
        res.setHeader("Location", target);
        res.setHeader("Cache-Control", "no-store");
        res.end();
      } catch {
        res.statusCode = 400;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Unknown watch site");
      }
    });
  },
});

export default { plugins: [react(), api()] };
