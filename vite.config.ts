import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";

const api = (): Plugin => ({
  name: "fable-api",
  configureServer(server) {
    const env = loadEnv("development", process.cwd(), "");
    if (env.TMDB_API_KEY) process.env.TMDB_API_KEY = env.TMDB_API_KEY;
    server.middlewares.use("/api/tmdb", async (req, res) => {
      try {
        const params = new URL(req.url ?? "", "http://localhost").searchParams;
        const path = params.get("path") ?? "";
        params.delete("path");
        const { default: tmdbRequest } = await server.ssrLoadModule("/lib/tmdb.js");
        const result = await tmdbRequest(path, Object.fromEntries(params.entries()));
        res.statusCode = result.status;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        if (result.cache) res.setHeader("Cache-Control", "public, s-maxage=600");
        res.end(JSON.stringify(result.body));
      } catch {
        res.statusCode = 502;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: "TMDB is unreachable" }));
      }
    });
  },
});

export default { plugins: [react(), api()] };
