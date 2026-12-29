// Resolves a title on watch sites that cannot be addressed by a simple
// TMDB-id URL, so tapping a watch site in Fable lands on the title's own
// watch page instead of a detail card or search page.
//
// Cuebox (cuebox.tv) is a hash-router SPA whose watch links look like
// #/watch/movie/{slug} where {slug} is an opaque engine slug (e.g.
// dune-RoNePHJ4plW), not the TMDB id. Its catalog API exposes the slug:
//   GET /api/catalog/title/{movie|tv}/{tmdbId}
//   -> { item: { slug, watchHref: "/watch/movie/dune-RoNePHJ4plW", ... } }
// So we fetch that, then redirect to https://cuebox.tv{watchHref} with the
// hash prefix the SPA router expects. Fallback: the plain m{id}/s{id} slug
// form (works for titles in Cuebox's bundled catalog).

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

async function fetchJson(url, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", Accept: "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveCueboxWatch({ kind, tmdbId }) {
  const type = kind === "tv" ? "tv" : "movie";
  if (tmdbId) {
    const data = await fetchJson(`https://cuebox.tv/api/catalog/title/${type}/${tmdbId}`);
    const watchHref = data?.item?.watchHref;
    if (typeof watchHref === "string" && watchHref.startsWith("/watch/")) {
      return `https://cuebox.tv/#${watchHref}`;
    }
    const slug = data?.item?.slug;
    if (typeof slug === "string" && slug) {
      return type === "tv"
        ? `https://cuebox.tv/#/watch/tv/${slug}?season=1&episode=1`
        : `https://cuebox.tv/#/watch/movie/${slug}`;
    }
  }
  if (!tmdbId) return "https://cuebox.tv/";
  return `https://cuebox.tv/#/watch/${type === "tv" ? "s" : "m"}${tmdbId}`;
}

export async function resolveWatch(site, params) {
  const { kind = "movie", tmdbId = "" } = params ?? {};
  try {
    switch (site) {
      case "cuebox": return await resolveCueboxWatch({ kind, tmdbId });
      default: return null;
    }
  } catch {
    return null;
  }
}
