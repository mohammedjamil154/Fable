import fanartRequest, { EMPTY_FANART } from "./fanart.js";

const allowed = /^(discover|search)\/(movie|tv)$|^search\/person$|^genre\/(movie|tv)\/list$|^trending\/(movie|tv)\/week$|^(movie|tv)\/\d+$|^(movie|tv)\/\d+\/images$|^tv\/\d+\/season\/\d+$|^person\/\d+\/movie_credits$/;
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

const pending = new Map();

async function fetchTmdb(path, params) {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return { status: 500, body: { error: "TMDB_API_KEY is not set" } };
  const query = new URLSearchParams({ ...params, include_adult: "false", api_key: apiKey });
  const cacheKey = `${path}?${query.toString().replace(`&api_key=${apiKey}`, "")}`;
  const saved = cache.get(cacheKey);
  if (saved && saved.expires > Date.now()) return { status: 200, cache: true, body: saved.body };
  if (saved) cache.delete(cacheKey);

  // Coalesce concurrent cold misses for the same query into one upstream call.
  if (pending.has(cacheKey)) return pending.get(cacheKey);
  const work = (async () => {
    try {
      const response = await fetch(`https://api.themoviedb.org/3/${path}?${query}`);
      const body = await response.json();
      if (response.ok) cache.set(cacheKey, { expires: Date.now() + CACHE_TTL, body });
      return { status: response.status, cache: response.ok, body };
    } catch {
      return { status: 502, body: { error: "TMDB is unreachable" } };
    } finally {
      pending.delete(cacheKey);
    }
  })();
  pending.set(cacheKey, work);
  return work;
}

// Server-side combined detail: TMDB metadata + Fanart artwork in ONE round
// trip. For TV, the TMDB external_ids lookup (TheTVDB id Fanart is keyed by)
// runs in parallel with the Fanart request itself — previously the client
// chained TMDB -> Fanart -> image download sequentially per card.
async function detailWithArt(kind, id, params) {
  const detailP = fetchTmdb(`${kind}/${id}`, params);
  const extP = kind === "tv"
    ? fetchTmdb(`tv/${id}`, { append_to_response: "external_ids" }).catch(() => null)
    : Promise.resolve(null);

  const fanartP = (async () => {
    if (kind === "movie") {
      const r = await fanartRequest("movie", String(id)).catch(() => null);
      return r && r.status === 200 ? r.body : EMPTY_FANART;
    }
    const ext = await extP;
    const tvdbId = ext?.body?.external_ids?.tvdb_id;
    if (!tvdbId) return EMPTY_FANART;
    const r = await fanartRequest("tv", String(tvdbId)).catch(() => null);
    return r && r.status === 200 ? r.body : EMPTY_FANART;
  })();

  const [detail, fanart] = await Promise.all([detailP, fanartP]);
  if (detail.status !== 200) return detail;
  return { status: 200, cache: detail.cache, body: { ...detail.body, fanart } };
}

export default async function tmdbRequest(path, params = {}) {
  if (typeof path !== "string" || !allowed.test(path)) {
    return { status: 400, body: { error: "Bad path" } };
  }
  const m = path.match(/^(movie|tv)\/(\d+)$/);
  if (m && params.with_art === "1") {
    const clean = { ...params };
    delete clean.with_art;
    return detailWithArt(m[1], m[2], clean);
  }
  return fetchTmdb(path, params);
}
