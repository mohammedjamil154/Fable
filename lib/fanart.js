// Fanart.tv artwork proxy (server-only — the API key never reaches the client).
// TMDB stays the source for metadata; Fanart provides the artwork:
// posters, backgrounds, logos, clearart, banners and disc art, with TMDB
// imagery used by the client as fallback when Fanart has nothing.
//
// Durable caching lives at the CDN edge (Cache-Control s-maxage +
// stale-while-revalidate, set by the handlers). The in-memory Map below is
// only a warm-instance shortcut, so a cold function no longer waits on
// Fanart for every title once the CDN has cached the response.

const cache = new Map();
const CACHE_TTL = 6 * 60 * 60 * 1000; // artwork changes rarely

export const EMPTY_FANART = { poster: null, posters: [], backdrop: null, backdrops: [], logo: null, clearart: null, banner: null, disc: null, thumb: null };

const likes = a => parseInt(a?.likes ?? "0", 10) || 0;

// All poster variants (best first) so the Archive can offer poster
// switching. English first, then most-liked; capped to keep payloads small.
// The same ranking serves the details-page backdrop picker.
function artList(list, cap = 8) {
  if (!Array.isArray(list)) return [];
  const score = a => likes(a) * 10 + (a.lang === "en" ? 100 : a.lang === "00" ? 40 : 0);
  return list.filter(a => a && a.url).sort((a, b) => score(b) - score(a)).slice(0, cap).map(a => a.url);
}

// Pick the best artwork: English first, then most-liked; for discs prefer
// Blu-ray disc 1.
function pick(list, { disc = false } = {}) {
  if (!Array.isArray(list)) return null;
  const arr = list.filter(a => a && a.url);
  if (!arr.length) return null;
  const score = a =>
    likes(a) * 10 +
    (a.lang === "en" ? 100 : a.lang === "00" ? 40 : 0) +
    (disc && a.disc_type === "bluray" ? 50 : 0) +
    (disc && String(a.disc) === "1" ? 20 : 0);
  arr.sort((a, b) => score(b) - score(a));
  return arr[0].url;
}

// Shape a raw Fanart.tv payload into FABLE's FanartArt body.
export function shapeFanart(kind, j) {
  const posters = kind === "movie" ? artList(j.movieposter) : artList(j.tvposter);
  const backdrops = kind === "movie" ? artList(j.moviebackground) : artList(j.showbackground);
  return kind === "movie"
    ? {
        poster: posters[0] ?? null,
        posters,
        backdrop: backdrops[0] ?? null,
        backdrops,
        logo: pick(j.hdmovielogo) ?? pick(j.movielogo),
        clearart: pick(j.hdmovieclearart),
        banner: pick(j.moviebanner),
        disc: pick(j.moviedisc, { disc: true }),
        thumb: pick(j.moviethumb) ?? pick(j.moviesquare),
      }
    : {
        poster: posters[0] ?? null,
        posters,
        backdrop: backdrops[0] ?? null,
        backdrops,
        logo: pick(j.hdtvlogo) ?? pick(j.clearlogo),
        clearart: pick(j.hdclearart) ?? pick(j.clearart),
        banner: pick(j.tvbanner),
        disc: null,
        thumb: pick(j.tvthumb) ?? pick(j.tvsquare),
      };
}

const pending = new Map();

export default async function fanartRequest(kind, id) {
  if ((kind !== "movie" && kind !== "tv") || !/^\d+$/.test(String(id ?? ""))) {
    return { status: 400, body: { error: "Bad request" } };
  }
  const apiKey = process.env.FANART_API_KEY;
  if (!apiKey) {
    return { status: 500, body: { error: "FANART_API_KEY is not set" } };
  }
  const cacheKey = `${kind}/${id}`;
  const saved = cache.get(cacheKey);
  if (saved && saved.expires > Date.now()) return { status: 200, cache: true, body: saved.body };
  if (saved) cache.delete(cacheKey);

  // Coalesce concurrent cold misses for the same title into one upstream call.
  if (pending.has(cacheKey)) return pending.get(cacheKey);
  const work = (async () => {
    const segment = kind === "movie" ? "movies" : "tv";
    try {
      const response = await fetch(`https://webservice.fanart.tv/v3/${segment}/${id}?api_key=${apiKey}`);
      if (!response.ok) {
        // No Fanart artwork for this title (404) — cache the empty result so
        // we don't hammer Fanart; the client falls back to TMDB imagery.
        cache.set(cacheKey, { expires: Date.now() + CACHE_TTL, body: EMPTY_FANART });
        return { status: 200, cache: true, body: EMPTY_FANART };
      }
      const j = await response.json();
      // Fanart movie ids are TMDB ids, but not always: guard against a
      // mismatch (e.g. neighbouring ids) by checking the returned tmdb_id.
      // TV artwork is keyed by TheTVDB id instead, so it is validated on
      // the client against the TMDB id via the external-id mapping below.
      if (kind === "movie" && String(j.tmdb_id ?? "") !== String(id)) {
        cache.set(cacheKey, { expires: Date.now() + CACHE_TTL, body: EMPTY_FANART });
        return { status: 200, cache: true, body: EMPTY_FANART };
      }
      const body = shapeFanart(kind, j);
      cache.set(cacheKey, { expires: Date.now() + CACHE_TTL, body });
      return { status: 200, cache: true, body };
    } catch {
      return { status: 502, body: { error: "Fanart is unreachable" } };
    } finally {
      pending.delete(cacheKey);
    }
  })();
  pending.set(cacheKey, work);
  return work;
}
