import { t } from "./i18n";
import { useEffect, useState } from "react";
import { img, type Kind } from "./tmdb";
import { getLanguage, markEpisodes, useData } from "./store";
import { Icon } from "./Art";
type Provider = { provider_id: number; provider_name: string; logo_path?: string };
export interface Providers { results: Record<string, { link: string } & Partial<Record<"free" | "ads" | "flatrate" | "rent" | "buy", Provider[]>>> }
const groups = [["free", "Free"], ["ads", "Free with ads"], ["flatrate", "Subscription"], ["rent", "Rent"], ["buy", "Buy"]] as const;
const slugify = (value: string) => {
  const latin = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const asciiSlug = latin.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return encodeURIComponent(asciiSlug || value.trim().toLowerCase().replace(/\s+/g, "-"));
};
// The ten quick-link sites. Each entry carries its watch URL and its
// download-page URL for this title (same page on sites whose player offers
// the download, a dedicated download/search page where one exists).
const additionalTitleSites = (title: string, tmdbId: number, kind: Kind) => {
  const slug = slugify(title);
  const reelix = kind === "movie"
    ? `https://reelix.ac/watch/movie/${tmdbId}`
    : `https://reelix.ac/watch/tv/${tmdbId}?season=1&episode=1`;
  // Every link below goes straight to the title's watch page on that site
  // (not its detail card). Cuebox needs a server resolver because its watch
  // URLs use an opaque slug, so it goes through /api/watch. Vivarium sits
  // behind a bot wall and exposes no stable id-based watch URL, so it keeps
  // its search link as the fallback.
  const dulo = kind === "movie"
    ? `https://dulo.foo/watch/movie/${tmdbId}`
    : `https://dulo.foo/watch/tv/${tmdbId}?s=1&e=1`;
  const cuebox = `/api/watch?site=cuebox&kind=${kind}&tmdbId=${tmdbId}`;
  const sevenMovies = `https://7movies.mn/${kind}/${tmdbId}/watch`;
  const shuttle = kind === "movie"
    ? `https://shuttletv.pk/watch/${tmdbId}`
    : `https://shuttletv.pk/watch/${tmdbId}?s=1&e=1`;
  const arrow = kind === "movie"
    ? `https://arrowtv.net/watch/movie/${tmdbId}`
    : `https://arrowtv.net/watch/tv/${tmdbId}?season=1&episode=1`;
  const cinelite = kind === "movie"
    ? `https://cinelite.st/watch/movie/${tmdbId}`
    : `https://cinelite.st/watch/tv/${tmdbId}?season=1&episode=1`;
  const meow = kind === "movie"
    ? `https://meowtv.ru/play/movie/${tmdbId}`
    : `https://meowtv.ru/play/tv/${tmdbId}/1/1`;
  return [
    ["Dulo", "dulo.foo", dulo, dulo],
    ["Reelix", "reelix.ac", reelix, reelix],
    ["Cuebox", "cuebox.tv", cuebox, cuebox],
    ["7Movies", "7movies.mn", sevenMovies, sevenMovies],
    ["Catflix", "catflix.mov", `https://catflix.mov/media/tmdb-${kind}-${tmdbId}-${slug}`, `https://catflix.mov/media/tmdb-${kind}-${tmdbId}-${slug}`],
    ["ShuttleTV", "shuttletv.pk", shuttle, shuttle],
    ["Vivarium", "vivarium.st", `https://vivarium.st/search?q=${encodeURIComponent(title)}`, `https://vivarium.st/search?q=${encodeURIComponent(title)}`],
    ["ArrowTV", "arrowtv.net", arrow, arrow],
    ["Cinelite", "cinelite.st", cinelite, cinelite],
    ["MeowTV", "meowtv.ru", meow, meow],
  ] as const;
};

// Download sites (separate from the watch ten): five direct links. Each
// Download sites (separate from the watch ten): five sites, in the order
// Download sites (separate from the watch ten): eight sites, in the order
// TopCinema (the Arabic site, first) → MKVBase → ShareBB → SSRMovies →
// 1Waves → 4KHDHub → XDMovies → CineTaro. Each Download button goes through
// /api/download, which resolves
// this exact title on the site and redirects straight to the title's own
// page (its download page) instead of a search-results page. MKVBase sits
// behind Cloudflare, so its resolver falls back to its search URL — its
// results are direct file-download links.
const downloadTitleSites = (title: string, tmdbId: number, kind: Kind, year: string) => {
  const resolver = (site: string) =>
    `/api/download?site=${site}&title=${encodeURIComponent(title)}&year=${encodeURIComponent(year)}&kind=${kind}&tmdbId=${tmdbId}`;
  return [
    ["TopCinema", "topcineema.guru", resolver("topcinema"), true],
    ["MKVBase", "mkvbase.site", resolver("mkvbase"), false],
    ["ShareBB", "sharebb.me", resolver("sharebb"), false],
    ["SSRMovies", "site9.ssrmovies.page", resolver("ssrmovies"), false],
    ["1Waves", "1waves.gd", resolver("1waves"), false],
    ["4KHDHub", "4khdhub.lol", resolver("4khdhub"), false],
    ["XDMovies", "huh.xdmovies.wtf", resolver("xdmovies"), false],
    ["CineTaro", "cinetaro.mov", resolver("cinetaro"), false],
  ] as const;
};

export function ProviderDownload({ kind, title, year, tmdbId }: { kind: Kind; title: string; year: string; tmdbId: number }) {
  const [open, setOpen] = useState(false);
  const folder = kind === "movie" && year ? `${title} (${year})` : title;
  const directory = kind === "movie" ? "movies" : "tvs";
  const eleven477Href = `https://a.111477.xyz/${directory}/${encodeURIComponent(folder)}/`;

  if (kind === "tv") {
    return <div className="provider-download-cta"><a className="provider-download-icon" href={eleven477Href} target="_blank" rel="noopener noreferrer" title={t("Download")} aria-label={t("Download")}><Icon name="download" size={19} /></a></div>;
  }

  const oneWavesHref = `https://1waves.gd/movies/${tmdbId}-${slugify(title)}?download=true&id=${tmdbId}&type=movie`;
  return <div className="provider-download-cta">
    <button type="button" className="provider-download-icon" aria-haspopup="true" aria-expanded={open} aria-controls={`download-options-${tmdbId}`} title={t("Download")} aria-label={t("Download")} onClick={() => setOpen(value => !value)}>
      <Icon name="download" size={19} />
    </button>
    {open && <div className="provider-download-popover" id={`download-options-${tmdbId}`}>
      <a className="provider-quality-option" href={eleven477Href} target="_blank" rel="noopener noreferrer" aria-label={t("Download {title} from {service}", { title, service: "111477" })}>
        <span className="provider-quality-copy"><strong>111477 · {t("No ads")}</strong><small>a.111477.xyz</small></span><Icon name="download" size={16} />
      </a>
      <a className="provider-quality-option" href={oneWavesHref} target="_blank" rel="noopener noreferrer" aria-label={t("Download {title} from {service}", { title, service: "1Waves" })}>
        <span className="provider-quality-copy"><strong>1Waves · {t("Contains ads")}</strong><small>1waves.gd</small></span><Icon name="download" size={16} />
      </a>
    </div>}
  </div>;
}

// Legal free services that carry plenty of films and shows. Each opens a search for this title.
const freeServices = (title: string) => {
  const q = encodeURIComponent(title);
  return [
    ["tubi", "Tubi", `https://tubitv.com/search/${q}`],
    ["youtube", "YouTube", `https://www.youtube.com/results?search_query=${q}+full+movie`],
    ["archive", "Internet Archive", `https://archive.org/search?query=${q}&and%5B%5D=mediatype%3A%22movies%22`],
  ] as const;
};

export function Watch({ data, title, kind, tmdbId, year = "" }: { data?: Providers; title: string; kind: Kind; tmdbId: number; year?: string }) {
  const all = data?.results ?? {};
  const [region, setRegion] = useState(new Intl.Locale(navigator.language).region ?? "US");
  const [open, setOpen] = useState(false);
  const here = all[region];
  const names = new Intl.DisplayNames([getLanguage()], { type: "region" });
  const sites = additionalTitleSites(title, tmdbId, kind);
  const downloadSites = downloadTitleSites(title, tmdbId, kind, year);
  return (<section className="watch-section"><button type="button" className="watch-toggle" aria-expanded={open} aria-controls="watch-panel" onClick={() => setOpen(!open)}><span className="watch-toggle-copy"><strong>{t("Where to watch")}</strong><small>{t("Watch & download sites")}</small></span><span className={"watch-chevron" + (open ? " open" : "")} aria-hidden="true">▾</span></button>
    <div id="watch-panel" className="watch-panel" hidden={!open}>
    <div className="svc watch-sites"><div className="watch-sites-heading"><span className="watch-mode-tag download"><Icon name="play" size={14} />{t("Watch")}</span><b>{t("Fable streaming sites")}</b><span className="muted">{t("Ten quick links")}</span></div>
      <div className="watch-site-grid">{sites.map(([name, domain, href], index) => <a key={name} className="watch-site-card" href={href} target="_blank" rel="noopener noreferrer" aria-label={t("Open {service} for {title} in a new tab", { service: name, title })}><span className="watch-site-number">{index + 1}</span><span className="watch-site-copy"><strong>{name}</strong><small>{domain}</small></span><span className="watch-site-open">{t("Open")}</span></a>)}</div>
      <p className="muted">{t("Direct links; each site's catalogue and availability may vary.")}</p></div>
    <div className="svc watch-sites download-sites"><div className="watch-sites-heading"><span className="watch-mode-tag download"><Icon name="download" size={14} />{t("Download")}</span><b>{t("Download sites")}</b><span className="muted">{t("Eight direct download sites — tap Download to open this title")}</span></div>
      <div className="watch-site-grid">{downloadSites.map(([name, domain, href, arabic], index) => <a key={name} className="watch-site-card download-card" href={href} target="_blank" rel="noopener noreferrer" aria-label={t("Download {title} from {service}", { title, service: name })}><span className="watch-site-number download-number">{index + 1}</span><span className="watch-site-copy"><strong>{name}{arabic ? <> <span className="download-arabic-tag" title={t("Arabic site")}>{t("Arabic")}</span></> : null}</strong><small>{domain}</small></span><span className="watch-site-open download-open"><Icon name="download" size={14} />{t("Download")}</span></a>)}</div>
      <p className="muted">{t("Tap Download and it opens this title on the site — most of these sites also let you download from their watch pages.")}</p></div>
    <select aria-label={t("Country")} value={region} onChange={e => setRegion(e.target.value)}>
      {[...new Set([region, ...Object.keys(all)])].map(r => <option key={r} value={r}>{names.of(r)}</option>)}
    </select>
    {!here ? <p>{t("No viewing options are listed for this country.")}</p> : <>
      {groups.map(([k, label]) => here[k] && <div key={k} className="svc"><b>{t(label)}</b>
        <div className="row">{here[k]!.map(p => <a key={p.provider_id} className="plogo" href={here.link} target="_blank" rel="noreferrer" title={p.provider_name}>
          {p.logo_path ? <img src={img(p.logo_path, 92)} alt={p.provider_name} /> : <span>{p.provider_name}</span>}</a>)}</div></div>)}
      <p className="muted">{t("Availability data from JustWatch. Tap a logo to see the viewing links.")}</p></>}
    <div className="svc"><b>{t("Free and legal")}</b>
      <div className="row">{freeServices(title).map(([id, name, href]) => <a key={id} className={"brand " + id} href={href} target="_blank" rel="noreferrer" aria-label={t("Search {service} for {title}", { service: name, title })}>{name}</a>)}</div>
      <p className="muted">{t("Free services with their own libraries. Not every title is available on them.")}</p></div>
    </div>
  </section>);
}

interface Episode {
  id: number;
  season: number;
  number: number | null;
  name: string;
  airdate: string;
  image?: { medium?: string; original?: string } | null;
  summary?: string | null;
}
const summaryText = (summary?: string | null) => summary?.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();

export function Episodes({ imdb, tmdbId }: { imdb: string; tmdbId: number }) {
  const seen = new Set(useData().episodes[tmdbId] ?? []);
  const [list, setList] = useState<Episode[] | null>();
  const [season, setSeason] = useState(1);
  useEffect(() => {
    fetch(`https://api.tvmaze.com/lookup/shows?imdb=${imdb}`).then(r => r.ok ? r.json() : Promise.reject())
      .then(s => fetch(`https://api.tvmaze.com/shows/${s.id}/episodes`)).then(r => r.ok ? r.json() : Promise.reject())
      .then(setList, () => setList(null));
  }, [imdb]);
  if (list === null) return <p>{t("Episode list unavailable.")}</p>;
  if (!list) return <p role="status">{t("Loading episodes…")}</p>;

  const here = list.filter(e => e.season === season);
  const numbered = here.filter(e => e.number !== null);
  const key = (e: Episode) => `${season}x${e.number}`;
  const count = numbered.filter(e => seen.has(key(e))).length;
  return (<section className="episodes-section">
    <div className="episodes-heading">
      <div>
        <p className="section-kicker">{t("Continue watching")}</p>
        <h2>{t("Episodes")}</h2>
      </div>
      <select aria-label={t("Season")} value={season} onChange={e => setSeason(Number(e.target.value))}>
        {[...new Set(list.map(e => e.season))].map(n => <option key={n} value={n}>{t("Season {season}", { season: n })}</option>)}
      </select>
    </div>
    {numbered.length > 0 && <div className="episode-progress">
      <div className="episode-progress-copy">
        <strong>{t("{count} of {total} episodes watched", { count, total: numbered.length })}</strong>
        <span className="muted">{Math.round((count / numbered.length) * 100)}%</span>
      </div>
      <progress value={count} max={numbered.length} aria-label={t("{count} of {total} episodes watched", { count, total: numbered.length })} />
      <button className="pill" onClick={() => markEpisodes(tmdbId, numbered.map(key), count < numbered.length)}>{t(count < numbered.length ? "Mark season as watched" : "Clear season")}</button>
    </div>}
    {numbered.length > 0 ? <div className="episode-rail" aria-label={t("Episodes")}>
      {numbered.map(e => {
        const watched = seen.has(key(e));
        const episodeNumber = e.number as number;
        const image = e.image?.original ?? e.image?.medium;
        const cleanSummary = summaryText(e.summary);
        return <article key={e.id} className={`episode-card${watched ? " is-seen" : ""}`}>
          <div className="episode-media">
            {image ? <img src={image} alt="" loading="lazy" /> : <div className="episode-media-fallback"><span>{String(episodeNumber).padStart(2, "0")}</span></div>}
            <span className="episode-number">{t("Episode {number}", { number: episodeNumber })}</span>
            <button type="button" className="episode-check" aria-pressed={watched} aria-label={t(watched ? "Mark {name} as unwatched" : "Mark {name} as watched", { name: e.name })} onClick={() => markEpisodes(tmdbId, [key(e)], !watched)}>
              <span aria-hidden="true">{watched ? "✓" : ""}</span>
            </button>
          </div>
          <div className="episode-copy">
            <div className="episode-meta"><span>{t("Episode {number}", { number: episodeNumber })}</span><span>{e.airdate}</span></div>
            <h3 dir="auto">{e.name}</h3>
            {cleanSummary && <p className="muted clamp">{cleanSummary}</p>}
          </div>
        </article>;
      })}
    </div> : <p className="muted">{t("No numbered episodes in this season.")}</p>}
    <p className="muted episode-source">{t("Episode data from")} <a href="https://www.tvmaze.com">TVmaze</a> (CC BY-SA).</p>
  </section>);
}
