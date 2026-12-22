const allowed = /^(discover|search)\/(movie|tv)$|^search\/person$|^genre\/(movie|tv)\/list$|^trending\/(movie|tv)\/week$|^(movie|tv)\/\d+$|^person\/\d+\/movie_credits$/;
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

export default async function tmdbRequest(path, params = {}) {
  if (typeof path !== "string" || !allowed.test(path)) {
    return { status: 400, body: { error: "Bad path" } };
  }
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    return { status: 500, body: { error: "TMDB_API_KEY is not set" } };
  }
  const query = new URLSearchParams({ ...params, include_adult: "false", api_key: apiKey });
  const cacheKey = `${path}?${query.toString().replace(`&api_key=${apiKey}`, "")}`;
  const saved = cache.get(cacheKey);
  if (saved && saved.expires > Date.now()) return { status: 200, cache: true, body: saved.body };
  if (saved) cache.delete(cacheKey);
  try {
    const response = await fetch(`https://api.themoviedb.org/3/${path}?${query}`);
    const body = await response.json();
    if (response.ok) cache.set(cacheKey, { expires: Date.now() + CACHE_TTL, body });
    return { status: response.status, cache: response.ok, body };
  } catch {
    return { status: 502, body: { error: "TMDB is unreachable" } };
  }
}
