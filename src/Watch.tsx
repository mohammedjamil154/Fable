import { t } from "./i18n";
import { useEffect, useState } from "react";
import { img, type Kind } from "./tmdb";
import { getLanguage, markEpisodes, useData } from "./store";
type Provider = { provider_id: number; provider_name: string; logo_path?: string };
export interface Providers { results: Record<string, { link: string } & Partial<Record<"free" | "ads" | "flatrate" | "rent" | "buy", Provider[]>>> }
const groups = [["free", "Free"], ["ads", "Free with ads"], ["flatrate", "Subscription"], ["rent", "Rent"], ["buy", "Buy"]] as const;
const slugify = (value: string) => {
  const latin = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const asciiSlug = latin.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return encodeURIComponent(asciiSlug || value.trim().toLowerCase().replace(/\s+/g, "-"));
};
const additionalTitleSites = (title: string, tmdbId: number, kind: Kind) => {
  const slug = slugify(title);
  const reelix = kind === "movie"
    ? `https://reelix.ac/watch/movie/${tmdbId}`
    : `https://reelix.ac/watch/tv/${tmdbId}?season=1&episode=1`;
  return [
    ["Dulo", `https://dulo.foo/title/${kind}/${tmdbId}/`],
    ["Reelix", reelix],
    ["Cuebox", `https://cuebox.tv/#/title/${kind === "movie" ? "m" : "s"}${tmdbId}`],
    ["7Movies", `https://7movies.mn/${kind}/${tmdbId}`],
    ["Catflix", `https://catflix.mov/media/tmdb-${kind}-${tmdbId}-${slug}`],
  ] as const;
};

// Legal free services that carry plenty of films and shows. Each opens a search for this title.
const freeServices = (title: string) => {
  const q = encodeURIComponent(title);
  return [
    ["tubi", "Tubi", `https://tubitv.com/search/${q}`],
    ["youtube", "YouTube", `https://www.youtube.com/results?search_query=${q}+full+movie`],
    ["archive", "Internet Archive", `https://archive.org/search?query=${q}&and%5B%5D=mediatype%3A%22movies%22`],
  ] as const;
};

export function Watch({ data, title, kind, tmdbId }: { data?: Providers; title: string; kind: Kind; tmdbId: number }) {
  const all = data?.results ?? {};
  const [region, setRegion] = useState(new Intl.Locale(navigator.language).region ?? "US");
  const here = all[region];
  const names = new Intl.DisplayNames([getLanguage()], { type: "region" });
  return (<section><h2>{t("Where to watch")}</h2>
    <div className="svc"><b>{t("Fable streaming sites")}</b>
      <div className="row">{additionalTitleSites(title, tmdbId, kind).map(([name, href]) => <a key={name} className="pill" href={href} target="_blank" rel="noopener noreferrer" aria-label={t("Open {service} for {title} in a new tab", { service: name, title })}>{name}</a>)}</div>
      <p className="muted">{t("Direct links; each site's catalogue and availability may vary.")}</p></div>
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
