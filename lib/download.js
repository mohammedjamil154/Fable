// Resolves a title on each download site to that title's own page (the
// movie/download page), so tapping "Download" in Fable lands straight on
// the title instead of a site search-results page. Where a site cannot be
// resolved server-side (MKVBase sits behind Cloudflare), it falls back to
// the site's own search URL for the title — its results are direct file
// links, so the user still reaches a download in one more tap.

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const norm = (s) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

const slugify = (value) => {
  const latin = (value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const ascii = latin.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return ascii || (value ?? "").trim().toLowerCase().replace(/\s+/g, "-");
};

const decodeEntities = (s) =>
  (s ?? "")
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, " ");

async function fetchText(url, headers = {}, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", ...headers },
    });
    const text = res.ok ? await res.text() : "";
    return { ok: res.ok, status: res.status, text };
  } catch {
    return { ok: false, status: 0, text: "" };
  } finally {
    clearTimeout(timer);
  }
}

const yearOf = (s) => (String(s ?? "").match(/\b(?:19|20)\d{2}\b/) ?? [""])[0];

// --- TopCinema (topcineema.guru): Arabic site, server-rendered search. ---
// Movie pages look like /فيلم-dune-part-two-2024-مترجم-اون-لاين/ and series
// episodes like /مسلسل-harry-potter-الموسم-الاول-الحلقة-1-مترجمة/. Each page
// has a dedicated download sub-page at {page}/download/ (the watch page is
// {page}/watch/); the Download button goes straight to /download/.
async function resolveTopCinema({ title, year, kind }) {
  const fallback = `https://topcineema.guru/search/?query=${encodeURIComponent(title)}`;
  const { ok, text } = await fetchText(`https://topcineema.guru/search/?query=${encodeURIComponent(title)}`);
  if (!ok || !text) return fallback;
  const slug = slugify(title);
  // Sites drop punctuation differently (e.g. "Dune: Part Two" is filed as
  // "dune-part-two"), so also try matching on the title's significant words.
  const words = slug.split("-").filter((w) => w.length > 1 && !/^\d+$/.test(w));
  const core = words.length >= 2 ? words.slice(0, 2).join("-") : slug;
  const matchWord = words[0] ?? slug;
  const hrefs = [...text.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1]);
  const candidates = [];
  for (const raw of hrefs) {
    let href = raw;
    try { href = decodeURIComponent(raw); } catch { /* keep raw */ }
    if (!href.includes(matchWord)) continue;
    let score = 0;
    if (kind === "tv") {
      // Episode 1 of season 1 is filed both as ...-الحلقة-1-مترجمة/ and
      // ...-الحلقة-1-مترجمة-1/ (a duplicate-upload suffix).
      if (href.includes(`مسلسل-${core}`) && (href.includes("-الموسم-الاول-الحلقة-1-مترجمة-1") || href.includes("-الموسم-الاول-الحلقة-1-مترجمة/"))) score = 100;
      else if (href.includes(`مسلسل-${core}`) && href.includes("-الموسم-الاول-الحلقة-2")) score = 70;
      else if (href.includes(`مسلسل-${core}`)) score = 40;
      else if (href.includes(`مسلسل-${slug}`)) score = 40;
      else continue;
    } else {
      if (year && href.includes(`-${core}-${year}-`)) score = 100;
      else if (year && href.includes(`-${slug}-${year}-`)) score = 90;
      else if (href.includes(`-${core}-`) && href.includes("مترجم-اون-لاين")) score = 70;
      else if (href.includes(`-${slug}-`)) score = 60;
      else continue;
    }
    candidates.push({ score, href: raw.startsWith("http") ? raw : `https://topcineema.guru${raw.startsWith("/") ? "" : "/"}${raw}` });
  }
  candidates.sort((a, b) => b.score - a.score);
  if (!candidates[0] || candidates[0].score < 60) {
    // Series fallback: search results are newest-first, so season 1 episode 1
    // may not appear on the first page even when the series is filed there.
    // If any episode of this series was found, its slug prefix is known, so
    // build the S1E1 download URL directly (both the plain and -1 forms 200).
    if (kind === "tv") {
      // Candidate hrefs keep their percent-encoded form, so decode before
      // looking for the Arabic series marker; re-encode the built URL for
      // the redirect Location header.
      const series = candidates.find((c) => {
        try { return decodeURIComponent(c.href).includes("مسلسل-"); } catch { return c.href.includes("مسلسل-"); }
      });
      let decoded = "";
      try { decoded = series ? decodeURIComponent(series.href) : ""; } catch { decoded = series?.href ?? ""; }
      const prefix = decoded.match(/^(.*?)-الموسم-/i)?.[1];
      if (prefix) return encodeURI(`${prefix}-الموسم-الاول-الحلقة-1-مترجمة/download/`);
    }
    return fallback;
  }
  const page = candidates[0].href;
  return page.endsWith("/") ? `${page}download/` : `${page}/download/`;
}

// --- 4KHDHub (4khdhub.lol): server-rendered search with movie cards. ---
// Cards: <a href="/dune-movie-195/" class="movie-card" aria-label="Dune details">
// followed by an <h3> title and a year in the meta paragraph.
async function resolve4KHDHub({ title, year, kind }) {
  const fallback = `https://4khdhub.lol/?s=${encodeURIComponent(title)}`;
  const { ok, text } = await fetchText(`https://4khdhub.lol/?s=${encodeURIComponent(title)}`);
  if (!ok || !text) return fallback;
  const want = norm(title);
  const wantKind = kind === "tv" ? "-series-" : "-movie-";
  let best = null;
  for (const m of text.matchAll(/<a\s+href="(\/[^"]+)"[^>]*aria-label="([^"]+?) details"/gi)) {
    const href = m[1];
    const label = decodeEntities(m[2]);
    const after = text.slice(m.index, m.index + 1200);
    const cardYear = yearOf(after.match(/movie-card-meta">\s*(\d{4})/)?.[1] ?? "");
    let score = 0;
    if (norm(label) === want) score += 60;
    else if (norm(label).includes(want) || want.includes(norm(label))) score += 25;
    if (year && cardYear === String(year)) score += 30;
    if (href.includes(wantKind)) score += 10;
    if (!best || score > best.score) best = { score, href };
  }
  return best && best.score >= 60 ? `https://4khdhub.lol${best.href}` : fallback;
}

// --- XDMovies (huh.xdmovies.wtf): token + JSON search API, matches TMDB id. ---
async function resolveXDMovies({ title, year, kind, tmdbId }) {
  const fallback = `https://huh.xdmovies.wtf/search.html?q=${encodeURIComponent(title)}`;
  const tokenRes = await fetchText("https://huh.xdmovies.wtf/php/get_token.php");
  if (!tokenRes.ok) return fallback;
  let token = "";
  try { token = JSON.parse(tokenRes.text).token ?? ""; } catch { token = tokenRes.text.match(/"token"\s*:\s*"([^"]+)"/)?.[1] ?? ""; }
  if (!token) return fallback;
  const searchRes = await fetchText(
    `https://huh.xdmovies.wtf/php/search_api.php?query=${encodeURIComponent(title)}&fuzzy=true`,
    { "X-Auth-Token": token, "X-Requested-With": "XMLHttpRequest" },
  );
  if (!searchRes.ok) return fallback;
  let items = [];
  try { items = JSON.parse(searchRes.text); } catch { return fallback; }
  if (!Array.isArray(items) || !items.length) return fallback;
  const want = norm(title);
  const wantType = kind === "tv" ? "tv" : "movie";
  let best = null;
  for (const item of items) {
    if (!item?.path) continue;
    let score = 0;
    if (tmdbId && String(item.tmdb_id ?? "") === String(tmdbId)) score += 100;
    if (norm(item.title) === want) score += 50;
    if (year && String(item.release_year ?? "") === String(year)) score += 20;
    if (item.type === wantType) score += 10;
    if (!best || score > best.score) best = { score, path: item.path };
  }
  if (best && best.score >= 50) {
    const path = best.path.startsWith("/") ? best.path : `/${best.path}`;
    return `https://huh.xdmovies.wtf${path}`;
  }
  return fallback;
}

// --- MKVBase (mkvbase.site): Cloudflare blocks server fetches, so this
// normally falls back to its search URL (?q=), whose results are direct
// file-download links. If a fetch ever succeeds, jump to the first result
// whose text matches this title (and year when known). ---
async function resolveMKVBase({ title, year }) {
  const fallback = `https://mkvbase.site/?q=${encodeURIComponent(title)}`;
  const { ok, text } = await fetchText(`https://mkvbase.site/?q=${encodeURIComponent(title)}`, {}, 7000);
  if (!ok || !text) return fallback;
  const want = norm(title);
  for (const m of text.matchAll(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi)) {
    const href = m[1];
    if (href.includes("mkvbase.site") || href.includes("cloudflare")) continue;
    const label = norm(decodeEntities(m[2].replace(/<[^>]+>/g, " ")));
    if (!label.includes(want)) continue;
    if (year && !label.includes(String(year))) continue;
    return href;
  }
  return fallback;
}

// CineTaro addresses titles directly by TMDB id: /details/{id}?m or ?tv.
function resolveCineTaro({ kind, tmdbId }) {
  if (!tmdbId) return "https://cinetaro.mov/home";
  return `https://cinetaro.mov/details/${tmdbId}${kind === "tv" ? "?tv" : "?m"}`;
}

// --- ShareBB (sharebb.me): DLE-style catalogue. Search is ?s={title} and
// --- ShareBB (sharebb.me): DLE-style catalogue. Its search form posts to
// /index.php?do=search&subaction=search&story={title}; each result links
// to a release page like
// /movies/1080p-bluray-x264/3942-dune-part-two-2024-1080p-bluray-x264-roen.html
// (with a #downloads anchor). Pick the release whose slug carries this
// title + year, preferring one that also has a #downloads link. ---
async function resolveShareBB({ title, year, kind }) {
  const searchUrl = `https://sharebb.me/index.php?do=search&subaction=search&story=${encodeURIComponent(title)}`;
  const fallback = searchUrl;
  const { ok, text } = await fetchText(searchUrl);
  if (!ok || !text) return fallback;
  const slug = slugify(title);
  const words = slug.split("-").filter((w) => w.length > 1 && !/^\d+$/.test(w));
  const core = words.length >= 2 ? words.slice(0, 2).join("-") : slug;
  const wantKind = kind === "tv" ? "/series/" : "/movies/";
  const hrefs = [...text.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1]);
  const seen = new Map();
  for (const raw of hrefs) {
    const href = raw.split("#")[0];
    if (!href.includes("sharebb.me") || !href.endsWith(".html")) continue;
    const isDownloads = raw.includes("#downloads");
    const prev = seen.get(href);
    if (!prev || (isDownloads && !prev.isDownloads)) seen.set(href, { isDownloads });
  }
  let best = null;
  for (const [href, meta] of seen) {
    if (!href.includes(wantKind)) continue;
    let score = 0;
    if (year && href.includes(`-${slug}-${year}-`)) score += 100;
    else if (year && href.includes(`-${core}-${year}-`)) score += 80;
    else if (href.includes(`-${slug}-`)) score += 50;
    else if (href.includes(`-${core}-`)) score += 30;
    else continue;
    if (meta.isDownloads) score += 10;
    if (!best || score > best.score) best = { score, href };
  }
  return best && best.score >= 50 ? `${best.href}#downloads` : fallback;
}

// --- SSRMovies (site9.ssrmovies.page): WordPress catalogue. Search is
// ?s={title}; posts look like /dune-2021-dual-audio-hindi-org-...-bluray-x264-esubs/
// i.e. {slug}-{year}-... Pick the post matching title + year. ---
async function resolveSSRMovies({ title, year, kind }) {
  const fallback = `https://site9.ssrmovies.page/?s=${encodeURIComponent(title)}`;
  const { ok, text } = await fetchText(`https://site9.ssrmovies.page/?s=${encodeURIComponent(title)}`);
  if (!ok || !text) return fallback;
  const slug = slugify(title);
  const words = slug.split("-").filter((w) => w.length > 1 && !/^\d+$/.test(w));
  const core = words.length >= 2 ? words.slice(0, 2).join("-") : slug;
  const hrefs = [...text.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1]);
  const unique = [...new Set(hrefs.filter((h) => h.includes("site9.ssrmovies.page/") && h.split("ssrmovies.page/")[1]))];
  let best = null;
  for (const href of unique) {
    const path = href.split("ssrmovies.page/")[1];
    if (path.includes("/") === false) continue;
    if (path.startsWith("wp-") || path.startsWith("page/")) continue;
    let score = 0;
    if (year && path.startsWith(`${slug}-${year}-`)) score += 100;
    else if (year && path.startsWith(`${core}-${year}-`)) score += 80;
    else if (path.startsWith(`${slug}-`)) score += 50;
    else if (path.startsWith(`${core}-`)) score += 30;
    else continue;
    if (kind === "tv" && /(?:s01|season|web-series)/i.test(path)) score += 10;
    if (!best || score > best.score) best = { score, href };
  }
  return best && best.score >= 50 ? best.href : fallback;
}

// 1Waves addresses titles directly by TMDB id: /movies/{id}-{slug} or
// /tv/{id}-{slug}; the bare /movies/{id} form also resolves.
function resolve1Waves({ title, kind, tmdbId }) {
  if (!tmdbId) return `https://1waves.gd/search?q=${encodeURIComponent(title)}`;
  const section = kind === "tv" ? "tv" : "movies";
  const slug = slugify(title);
  return `https://1waves.gd/${section}/${tmdbId}${slug ? `-${slug}` : ""}`;
}

export async function resolveDownload(site, params) {
  const { title = "", year = "", kind = "movie", tmdbId = "" } = params ?? {};
  try {
    switch (site) {
      case "topcinema": return await resolveTopCinema({ title, year, kind });
      case "mkvbase": return await resolveMKVBase({ title, year });
      case "sharebb": return await resolveShareBB({ title, year, kind });
      case "ssrmovies": return await resolveSSRMovies({ title, year, kind });
      case "4khdhub": return await resolve4KHDHub({ title, year, kind });
      case "xdmovies": return await resolveXDMovies({ title, year, kind, tmdbId });
      case "cinetaro": return resolveCineTaro({ kind, tmdbId });
      case "1waves": return resolve1Waves({ title, kind, tmdbId });
      default: return null;
    }
  } catch {
    return null;
  }
}
