import { useEffect, useMemo, useRef, useState } from "react";
import { t as translate } from "./i18n";
import { useData, type Saved } from "./store";
import { img, tmdb } from "./tmdb";
import { fetchFanart } from "./fanart";

/*
 * The Archive — wooden DVD shelf, v6 design (user-supplied reference).
 *
 * The shelf layout, spine dimensions, textures and selected-case tilt are
 * reproduced from the reference design. The data is FABLE's real user
 * collection: every title the user has watched, rated, favourited, put on
 * the watchlist or added to a run (collection) becomes a case on the shelf.
 * When a case is selected it pulls out, tilts, and shows the real TMDB
 * poster inside the frame, with an info card below the shelf.
 *
 * Filters: All Films · Favorites · Watched · Collections (titles that
 * belong to at least one run/collection). Shelves are filled in order and
 * a new shelf starts only when the row is full; at least three shelves
 * are always shown, and the page scrolls vertically to reach them all.
 *
 * Spine theme + logo (added without redesigning the spine): each spine's
 * colour is sampled from its own poster (dominant muted colour, ink picked
 * for contrast), and the official title logo is fetched from TMDB
 * (/images, English first). The logo replaces the text title along the
 * spine and is recoloured into the spine's own ink (slightly softened) so
 * it blends with the printed spine artwork. The spine textures,
 * typography and layout stay exactly as in the reference.
 */

// Spine lettering from the reference design: [ink colour, font family, font size, weight].
// The ink is only a fallback — the real ink is derived from the poster theme.
const STYLES: [string, string, number, number, number][] = [
  ["#e3dccf", "Bebas Neue", 29, 400, 42],
  ["#f1ded0", "Oswald", 20, 300, 42],
  ["#d5def5", "Oswald", 20, 300, 42],
  ["#f7d29c", "Oswald", 20, 300, 42],
  ["#e0607e", "Oswald", 20, 300, 42],
  ["#1b1613", "Oswald", 20, 300, 42],
  ["#d9352f", "Bebas Neue", 29, 400, 42],
  ["#2b1216", "Oswald", 20, 300, 42],
  ["#f0ece4", "Oswald", 20, 300, 42],
  ["#e2a52e", "Bebas Neue", 29, 400, 42],
];

const stripArticle = (t: string) => t.replace(/^(the|a|an)\s+/i, "");

type Filter = "all" | "favourites" | "watched" | "collections";

interface SpineTheme { bg: string; ink: string }

// Sample the dominant muted colour of a poster and pick a readable ink.
// Runs in the browser on the already-loaded TMDB poster image (CORS-enabled).
function themeFromImage(im: HTMLImageElement, fallbackInk: string): SpineTheme {
  const fallback: SpineTheme = { bg: "", ink: fallbackInk };
  try {
    if (!im.naturalWidth) return fallback;
    const c = document.createElement("canvas");
    c.width = 23; c.height = 35;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return fallback;
    ctx.drawImage(im, 0, 0, 23, 35);
    const px = ctx.getImageData(0, 0, 23, 35).data;
    const buckets = new Map<string, [number, number, number, number]>();
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2], a = px[i + 3];
      if (a < 200) continue;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx < 28 || mx - mn < 14) continue; // skip near-black / grey
      const k = `${r >> 5},${g >> 5},${b >> 5}`;
      const cur = buckets.get(k) ?? [0, 0, 0, 0];
      cur[0] += r; cur[1] += g; cur[2] += b; cur[3]++;
      buckets.set(k, cur);
    }
    let best: [number, number, number, number] | undefined;
    buckets.forEach(v => { if (!best || v[3] > best[3]) best = v; });
    if (!best) return fallback;
    const mix = (v: number) => Math.round(v * 0.62 + 16 * 0.38);
    const R = mix(best[0] / best[3]), G = mix(best[1] / best[3]), B = mix(best[2] / best[3]);
    const lum = 0.299 * R + 0.587 * G + 0.114 * B;
    const hex = (n: number) => n.toString(16).padStart(2, "0");
    return { bg: `#${hex(R)}${hex(G)}${hex(B)}`, ink: lum > 150 ? "#1b1613" : "#f3ead9" };
  } catch { return fallback; }
}

interface LogoImage { file_path: string; iso_639_1?: string | null; vote_average?: number }

// Official title logo from TMDB: prefer English, then any language.
async function fetchLogo(item: Saved): Promise<string | null> {
  try {
    const path = item.kind === "tv" ? `tv/${item.tmdb_id}/images` : `movie/${item.tmdb_id}/images`;
    const res = await tmdb<{ logos?: LogoImage[] }>(path, { include_image_language: "en,null" });
    const logos = (res.logos ?? []).filter(l => l.file_path);
    if (!logos.length) return null;
    const en = logos.filter(l => l.iso_639_1 === "en").sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0))[0];
    const pick = en ?? [...logos].sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0))[0];
    return pick ? `https://image.tmdb.org/t/p/w185${pick.file_path}` : null;
  } catch { return null; }
}

// TMDB title logos are usually PNG, but some are SVG. SVG logos cannot be
// read into a canvas (they taint/fail), so those keep their original art
// and are softened with CSS filters instead (see archive.css).
const isSvgUrl = (u: string) => /\.svg($|\?)/i.test(u);

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
}

// Recolour the official logo into the spine's ink so it sits naturally on
// the spine: the logo's own colours are replaced by the ink, keeping only
// a hint of its internal shading, and the art is rendered at a slightly
// reduced resolution/opacity so it blends into the spine texture.
function recolorLogo(src: string, ink: string): Promise<string | null> {
  return new Promise(resolve => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => {
      try {
        const maxW = 260;
        const scale = Math.min(1, maxW / (im.naturalWidth || maxW));
        const w = Math.max(1, Math.round(im.naturalWidth * scale));
        const h = Math.max(1, Math.round(im.naturalHeight * scale));
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(im, 0, 0, w, h);
        let imgData = ctx.getImageData(0, 0, w, h);
        // Trim transparent padding so the artwork itself fills the spine.
        const src = imgData.data;
        let minX = w, minY = h, maxX = -1, maxY = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (src[(y * w + x) * 4 + 3] > 12) {
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
        if (maxX >= 0 && (maxX - minX + 1 < w || maxY - minY + 1 < h)) {
          const tw = maxX - minX + 1, th = maxY - minY + 1;
          const tc = document.createElement("canvas");
          tc.width = tw; tc.height = th;
          const tctx = tc.getContext("2d");
          if (tctx) { tctx.putImageData(imgData, -minX, -minY); imgData = tctx.getImageData(0, 0, tw, th); }
        }
        const px = imgData.data;
        const [ir, ig, ib] = hexRgb(ink);
        for (let i = 0; i < px.length; i += 4) {
          const a = px[i + 3];
          if (!a) continue;
          const lum = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
          const f = 0.78 + 0.22 * lum;
          px[i] = Math.min(255, ir * f);
          px[i + 1] = Math.min(255, ig * f);
          px[i + 2] = Math.min(255, ib * f);
          px[i + 3] = Math.round(a * 0.9);
        }
        const out = document.createElement("canvas");
        out.width = imgData.width; out.height = imgData.height;
        const octx = out.getContext("2d");
        if (!octx) return resolve(null);
        octx.putImageData(imgData, 0, 0);
        resolve(out.toDataURL("image/png"));
      } catch { resolve(null); }
    };
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

interface Case {
  item: Saved;
  key: string;
  ink: string;
  ff: string;
  f: number;
  fw: number;
  w: number;
  tex: number;
  meta: string;
  themeBg: string;
  logo: string | null;
  posterUrl: string | null;
}

const metaLine = (item: Saved): string => {
  const parts: string[] = [];
  if (item.rating) parts.push(`★ ${item.rating} / 10`);
  if (item.meta?.year) parts.push(item.meta.year);
  if (item.meta?.runtime) parts.push(translate("{count} min", { count: item.meta.runtime }));
  return parts.join("  |  ");
};

export default function Archive() {
  const d = useData();
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [themes, setThemes] = useState<Record<string, SpineTheme>>({});
  const [logos, setLogos] = useState<Record<string, string | null>>({});
  const [tmdbPosters, setTmdbPosters] = useState<Record<string, string | null>>({});
  const [fanartPosters, setFanartPosters] = useState<Record<string, string>>({});
  const [fanartLogos, setFanartLogos] = useState<Record<string, string | null>>({});
  const [logoArt, setLogoArt] = useState<Record<string, string>>({});
  const posterLookupDone = useRef<Set<string>>(new Set());
  const fanartLookupDone = useRef<Set<string>>(new Set());
  const themeDone = useRef<Set<string>>(new Set());
  const logoArtDone = useRef<Set<string>>(new Set());
  const ar = d.language === "ar";

  const allCases = useMemo<Case[]>(() => {
    const runPins = d.runs.flatMap(run => run.items);
    const inRuns = new Set(runPins.map(pin => `${pin.kind}:${pin.tmdb_id}`));
    const rows = new Map<string, Saved>();
    // Keep complete saved records, including titles in a Run with no tracking
    // status, then add Run-only pins that have never been saved to titles.
    for (const item of Object.values(d.titles)) {
      const key = `${item.kind}:${item.tmdb_id}`;
      if (item.watched_at || item.rating || item.favourite || item.watchlist || inRuns.has(key)) rows.set(key, item);
    }
    for (const pin of runPins) {
      const key = `${pin.kind}:${pin.tmdb_id}`;
      if (!rows.has(key)) rows.set(key, { ...pin, watchlist: false, favourite: false, watched_at: null, rating: null });
    }
    return [...rows.values()]
      .sort((a, b) => (b.watched_at ?? "").localeCompare(a.watched_at ?? "") || a.title.localeCompare(b.title))
      .map((r, idx) => {
      const [ink, ff, f, fw, w] = STYLES[idx % STYLES.length];
      const k = `${r.kind}:${r.tmdb_id}`;
      const th = themes[k];
      return {
        item: r,
        key: k,
        ink: th?.ink ?? ink, ff, f, fw, w,
        tex: idx % 10,
        meta: metaLine(r),
        themeBg: th?.bg ?? "",
        // The user's explicit choice wins; otherwise show TMDB immediately,
        // using Fanart only when TMDB has no poster for this title.
        posterUrl: r.artPoster ?? (r.poster_path ? img(r.poster_path, 342) : tmdbPosters[k] ? img(tmdbPosters[k]!, 342) : fanartPosters[k] ?? null),
        logo: logoArt[k] ?? fanartLogos[k] ?? (logos[k] && isSvgUrl(logos[k]!) ? logos[k] : null),
      };
    });
  }, [d.titles, d.runs, themes, logos, logoArt, tmdbPosters, fanartPosters, fanartLogos]);

  // Older collection pins may not contain a poster_path. Resolve those by
  // their existing TMDB id without modifying or rewriting saved user data.
  useEffect(() => {
    let live = true;
    const items = allCases.filter(c => !c.item.poster_path && !c.item.artPoster && !posterLookupDone.current.has(c.key));
    items.forEach(c => posterLookupDone.current.add(c.key));
    Promise.all(items.map(async c => {
      try {
        const detail = await tmdb<{ poster_path?: string | null }>(`${c.item.kind}/${c.item.tmdb_id}`);
        return [c.key, detail.poster_path ?? null] as const;
      } catch { return [c.key, null] as const; }
    })).then(results => {
      if (live && results.length) setTmdbPosters(prev => ({ ...prev, ...Object.fromEntries(results) }));
    });
    return () => { live = false; };
  }, [allCases]);

  // Poster themes: sample TMDB artwork for saved titles and legacy Run pins.
  useEffect(() => {
    const items = allCases.filter(c => (c.item.poster_path || tmdbPosters[c.key]) && !themeDone.current.has(c.key));
    items.forEach(c => themeDone.current.add(c.key));
    let live = true;
    Promise.all(items.map(c => new Promise<SpineTheme | null>(resolve => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => resolve(themeFromImage(im, "#e3dccf"));
      im.onerror = () => resolve(null);
      im.src = img(c.item.poster_path ?? tmdbPosters[c.key]!, 92);
    }))).then(results => {
      if (!live) return;
      const next: Record<string, SpineTheme> = {};
      items.forEach((c, i) => { const t = results[i]; if (t?.bg) next[c.key] = t; });
      if (Object.keys(next).length) setThemes(prev => ({ ...prev, ...next }));
    });
    return () => { live = false; };
  }, [allCases, tmdbPosters]);

  // Official title logos from TMDB (small, under the spine title).
  useEffect(() => {
    const items = allCases;
    let live = true;
    (async () => {
      const fresh = items.filter(c => !(c.key in logos));
      const results = await Promise.all(fresh.map(async c => [c.key, await fetchLogo(c.item)] as const));
      const next: Record<string, string | null> = {};
      results.forEach(([k, v]) => { next[k] = v; });
      if (live && Object.keys(next).length) setLogos(prev => ({ ...prev, ...next }));
    })();
    return () => { live = false; };
    // logos intentionally excluded: only fetch for newly seen titles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allCases]);

  // Fetch Fanart only after a legacy pin's TMDB lookup confirms it has no
  // poster, so external artwork cannot delay or replace the TMDB default.
  useEffect(() => {
    let live = true;
    const items = allCases.filter(c => !c.item.poster_path && !c.item.artPoster && Object.prototype.hasOwnProperty.call(tmdbPosters, c.key) && !tmdbPosters[c.key] && !fanartLookupDone.current.has(c.key));
    items.forEach(c => fanartLookupDone.current.add(c.key));
    Promise.all(items.map(c => fetchFanart(c.item.kind, c.item.tmdb_id).then(a => [c.key, a] as const)))
      .then(results => {
      if (!live) return;
      const posters: Record<string, string> = {};
      const fanLogos: Record<string, string | null> = {};
      results.forEach(([k, a]) => {
        if (a?.poster) posters[k] = a.poster;
        fanLogos[k] = a?.logo ?? null;
      });
      if (Object.keys(posters).length) setFanartPosters(prev => ({ ...prev, ...posters }));
      if (Object.keys(fanLogos).length) setFanartLogos(prev => ({ ...prev, ...fanLogos }));
    });
    return () => { live = false; };
  }, [allCases, tmdbPosters]);

  // Recolour each fetched logo into its spine's ink (once theme is known),
  // so the logo blends with the spine artwork instead of showing its own
  // original colours. Falls back to the text title if recolouring fails.
  useEffect(() => {
    let live = true;
    (async () => {
      const jobs = allCases
        .map(c => ({ c, raw: logos[c.key] }))
        .filter((j): j is { c: Case; raw: string } => !!j.raw && !isSvgUrl(j.raw))
        .filter(j => {
          const stamp = `${j.c.key}|${j.c.ink}`;
          if (logoArtDone.current.has(stamp)) return false;
          logoArtDone.current.add(stamp);
          return true;
        });
      const results = await Promise.all(jobs.map(async j => [j.c.key, await recolorLogo(j.raw, j.c.ink)] as const));
      const next: Record<string, string> = {};
      results.forEach(([k, art]) => { if (art) next[k] = art; });
      if (live && Object.keys(next).length) setLogoArt(prev => ({ ...prev, ...next }));
    })();
    return () => { live = false; };
  }, [allCases, logos]);

  const visible = useMemo<Case[]>(() => {
    const inRuns = new Set(d.runs.flatMap(r => r.items.map(p => `${p.kind}:${p.tmdb_id}`)));
    switch (filter) {
      case "favourites": return allCases.filter(c => c.item.favourite);
      case "watched": return allCases.filter(c => c.item.watched_at);
      case "collections": return allCases.filter(c => inRuns.has(c.key));
      default: return allCases;
    }
  }, [allCases, filter, d.runs]);

  // Selected case: explicit selection if still visible, else the first
  // visible case with a poster (so the tilted frame shows real artwork).
  const selected: Case | undefined =
    visible.find(c => c.key === sel) ?? visible.find(c => c.item.poster_path) ?? visible[0];

  // Pack cases into shelf rows exactly like the reference: a new shelf
  // starts only when the current row cannot fit the next spine.
  // Spine width is uniform (42u in archive.css) with a tight 2u gap, so a
  // full shelf (17 spines) packs densely edge-to-edge and its last spine
  // sits flush against the right wooden frame — like a real shelf, with no
  // visible gaps. Partial shelves keep the same tight left packing.
  const shelves = useMemo<Case[][]>(() => {
    const out: Case[][] = [];
    let row: Case[] = [];
    let used = 0;
    for (const c of visible) {
      if (row.length && used + 42 + 2 > 760) { out.push(row); row = []; used = 0; }
      row.push(c);
      used += 42 + 2;
    }
    if (row.length) out.push(row);
    while (out.length < 3) out.push([]);
    return out;
  }, [visible]);

  const filters: { id: Filter; label: string; glyph: string }[] = [
    { id: "all", label: translate("All Films"), glyph: "▦" },
    { id: "favourites", label: translate("Favorites"), glyph: "☆" },
    { id: "watched", label: translate("Watched"), glyph: "✓" },
    { id: "collections", label: translate("Collections"), glyph: "▤" },
  ];

  // First tap selects (pulls the case out); a second tap on the already
  // selected poster opens its details page. Tapping another spine switches.
  const selectCase = (c: Case) => {
    if (selected?.key === c.key) {
      location.hash = `#title/${c.item.kind}/${c.item.tmdb_id}`;
      return;
    }
    setSel(c.key);
  };

  return (
    <section className="archive-page">
      <header className="arch6-head">
        <h1>{!ar && <small>THE</small>}{translate("ARCHIVE")}</h1>
        <div className="arch6-count"><b>{allCases.length}</b><span>{translate("Films")}</span></div>
      </header>

      <nav className="arch6-chips" aria-label={translate("Archive")}>
        {filters.map(f => (
          <button key={f.id} type="button" className={filter === f.id ? "on" : ""} aria-pressed={filter === f.id}
            onClick={() => { setFilter(f.id); setSel(null); }}>
            {f.glyph} {f.label}
          </button>
        ))}
      </nav>

      {!allCases.length ? (
        <>
          {shelves.map((row, i) => (
            <section className="arch6-shelf" key={i} dir="ltr">
              <div className="arch6-frame" />
              <div className="arch6-row" />
            </section>
          ))}
          <p className="archive-empty-note">{translate("Your shelf is empty for now. Titles you watch, rate or save will take their place here — and when tracking sites connect, everything they know will be kept on this shelf too.")}</p>
          <p className="archive-empty-note"><a className="pill gold" href="#library">{translate("Browse the Library")}</a></p>
        </>
      ) : !visible.length ? (
        <p className="archive-empty-note">{translate("Nothing here yet.")}</p>
      ) : (
        <div dir="ltr">
          {shelves.map((row, si) => (
            <section className={"arch6-shelf" + (row.length >= 17 ? " full" : "")} key={si}>
              <div className="arch6-frame" />
              <div className="arch6-row">
                {row.map(c => {
                  const on = selected?.key === c.key;
                  return (
                    <button key={c.key} type="button" className={"arch6-disc" + (on ? " on" : "")}
                      style={{
                        "--tex": `url(/archive-v6/disc-${c.tex}.jpg)`,
                        "--i": c.ink,
                        "--ff": `'${c.ff}'`,
                        "--f": c.f,
                        "--fw": c.fw,
                        "--w": c.w,
                        ...(c.themeBg ? { "--c": c.themeBg } : {}),
                      } as React.CSSProperties}
                      aria-label={c.item.title} aria-pressed={on}
                      onClick={() => selectCase(c)}>
                      {(c.posterUrl ?? (c.item.poster_path ? img(c.item.poster_path, 342) : null)) && <img className="poster" src={c.posterUrl ?? img(c.item.poster_path!, 342)} alt="" loading="lazy" />}
                      {/* Official title logo replaces the text title when available,
                          laid along the spine length (rotated 90°). */}
                      {c.logo && !on
                        ? <img className="logo" src={c.logo} alt={c.item.title} loading="lazy" />
                        : <span className="t">{stripArticle(c.item.title).toUpperCase()}</span>}
                      <span className="m" />
                    </button>
                  );
                })}
              </div>
              {selected && row.includes(selected) && (
                <div className="arch6-card">
                  {(() => {
                    const thumb = selected.posterUrl ?? (selected.item.poster_path ? img(selected.item.poster_path, 185) : null);
                    return thumb ? <img className="arch6-card-thumb" src={thumb} alt="" loading="lazy" /> : null;
                  })()}
                  <span className="arch6-card-text">
                    <b dir="auto">{selected.item.title}</b>
                    <small>{selected.meta}</small>
                  </span>
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {d.runs.length > 0 && (
        <div className="arch-collections">
          <div className="arch-collections-head">
            <h2>{translate("COLLECTIONS")}</h2>
            <a href="#profile/runs">{translate("View all")} →</a>
          </div>
          <div className="arch-collections-row">
            {d.runs.map(run => {
              const first = run.items.find(i => i.poster_path) ?? run.items[0];
              const cover = run.cover || first?.poster_path;
              return (
                <button key={run.id} type="button" className="arch-collection-card"
                  onClick={() => { location.hash = "#profile/runs"; }} aria-label={run.name}>
                  <span className="arch-collection-thumb">
                    {cover && <img src={cover.startsWith("http") ? cover : img(cover, 185)} alt="" loading="lazy" />}
                  </span>
                  <span className="arch-collection-text"><b dir="auto">{run.name}</b><small>{translate("{count} films", { count: run.items.length })}</small></span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
