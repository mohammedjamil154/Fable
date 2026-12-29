import { t } from "./i18n";
import { getLanguage, useData } from "./store";
import { useEffect, useRef, useState } from "react";
import { useTmdb, type Kind, type Page } from "./tmdb";
import Grid from "./Grid";
import { HeroArt, Icon } from "./Art";

// One page of 20 results. Library stacks these, so "Load more" keeps everything already loaded on screen.
function Results({ kind, path, params, n, last, more }: { kind: Kind; path: string; params: Record<string, string>; n: number; last: boolean; more: () => void }) {
  const { data, error } = useTmdb<Page>(path, { ...params, page: String(n) });
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!next.current || !("IntersectionObserver" in window)) return;
    const seen = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { seen.disconnect(); more(); } }, { rootMargin: "400px" });
    seen.observe(next.current);
    return () => seen.disconnect();
  }, [data, last]);
  if (error) return <p role="alert">{t(error)}</p>;
  if (!data) return <div className="lib-grid skeleton-grid" role="status" aria-label={t("Loading…")}>{Array.from({ length: 10 }).map((_, i) => <span key={i} className="skeleton-card" />)}</div>;
  if (!data.results.length) return n === 1 ? <p>{t("Nothing matched. Try a different search or filter.")}</p> : null;
  const left = Math.min(data.total_pages, 500) - n; // TMDB serves at most 500 pages (10,000 titles) per search
  return (<>
    <Grid kind={kind} titles={data.results} />
    {last && <div className="row">
      {left > 0 ? <button ref={next} className="pill gold" onClick={more}>{t("Load more")}</button> : <p className="muted">{t("That’s everything TMDB lists for this search. Narrow it with a genre, year or country to see other titles.")}</p>}
      {data.total_results > 0 && <p className="muted">{t("{count} titles found", { count: data.total_results.toLocaleString() })}</p>}
    </div>}
  </>);
}

export default function Library() {
  const { showBannerArt } = useData();
  // Links such as #library?genre=28 or #library?person=525&who=Christopher%20Nolan&role=with_crew pre-set the filters.
  const [init] = useState(() => new URLSearchParams(location.hash.split("?")[1] ?? ""));
  const [kind, setKind] = useState<Kind>(init.get("kind") === "tv" && !init.get("who") ? "tv" : "movie");
  const [query, setQuery] = useState(init.get("q") ?? "");
  const [genre, setGenre] = useState(init.get("genre") ?? "");
  const [year, setYear] = useState("");
  const [sort, setSort] = useState(["popularity.desc", "date", "vote_average.desc"].includes(init.get("sort") ?? "") ? init.get("sort")! : "popularity.desc");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(!!(init.get("genre") || init.get("who")));
  const [country, setCountry] = useState("");
  const [language, setLanguage] = useState("");
  const [name, setName] = useState(init.get("who") ?? "");
  const [role, setRole] = useState(init.get("role") === "with_crew" ? "with_crew" : "with_cast");
  const [who, setWho] = useState(init.get("who") ?? "");
  const [pid, setPid] = useState(init.get("person") ?? "");
  const search = useTmdb<{ results: { id: number; name: string }[] }>(who && !pid ? "search/person" : null, { query: who });
  const found = search.data?.results[0];
  const person = pid ? { id: Number(pid), name: who } : found;
  const date = kind === "movie" ? "primary_release_date" : "first_air_date";
  const genres = useTmdb<{ genres: { id: number; name: string }[] }>(`genre/${kind}/list`);
  const params: Record<string, string> = {};
  if (query) params.query = query;
  else {
    params.sort_by = sort === "date" ? `${date}.desc` : sort;
    if (sort === "date") params[`${date}.lte`] = new Date().toISOString().slice(0, 10);
    if (sort === "vote_average.desc") params["vote_count.gte"] = "200";
    if (genre) params.with_genres = genre;
    if (country) params.with_origin_country = country;
    if (language) params.with_original_language = language;
    if (kind === "movie" && who && person) params[role] = String(person.id);
    if (year) params[kind === "movie" ? "primary_release_year" : "first_air_date_year"] = year;
  }
  const change = (fn: (v: string) => void) => (e: { target: { value: string } }) => { fn(e.target.value); setPage(1); };

  return (<>
    <section className="banner banner-library">
      {showBannerArt !== false && <HeroArt variant="library" />}
      <h1>{t("Library")}</h1>
      <p>{t("Explore thousands of films and shows.")}</p>
    </section>
    <div className="segment">{(["movie", "tv"] as Kind[]).map(k =>
      <button key={k} type="button" aria-pressed={k === kind} onClick={() => { setKind(k); setGenre(""); setPage(1); }}><Icon name={k === "movie" ? "reel" : "tv"} />{t(k === "movie" ? "Movies" : "TV Shows")}</button>)}
    </div>
    <div className="lib-tools">
      <form className="lib-search" role="search" onSubmit={e => { e.preventDefault(); setQuery(String(new FormData(e.currentTarget).get("q")).trim()); setPage(1); }}>
        <Icon name="search" size={22} />
        <input name="q" type="search" enterKeyHint="search" placeholder={t("Search in library…")} aria-label={t("Search by title")} defaultValue={query} autoFocus={init.get("focus") === "1"} onChange={e => { if (!e.target.value) { setQuery(""); setPage(1); } }} />
      </form>
      <button type="button" className="lib-filter" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="sliders" size={22} />{t("Filters")}</button>
    </div>
    <div className="lib-panel" hidden={!open}>
    <div className="filters">
      <select aria-label={t("Genre")} value={genre} disabled={!!query} onChange={change(setGenre)}><option value="">{t("All genres")}</option>{genres.data?.genres.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
      <input aria-label={t("Release year")} placeholder={t("Year")} inputMode="numeric" maxLength={4} value={year} disabled={!!query} onChange={change(setYear)} />
      <select aria-label={t("Sort by")} value={sort} disabled={!!query} onChange={change(setSort)}><option value="popularity.desc">{t("Most popular")}</option><option value="date">{t("Newest")}</option><option value="vote_average.desc">{t("Highest rated")}</option></select>
    </div>
    <div className="filters">
      <select aria-label={t("Country")} value={country} disabled={!!query} onChange={change(setCountry)}><option value="">{t("Any country")}</option>{["US", "GB", "FR", "IT", "DE", "ES", "JP", "KR", "IN"].map(c => <option key={c} value={c}>{new Intl.DisplayNames([getLanguage()], { type: "region" }).of(c)}</option>)}</select>
      <select aria-label={t("Language")} value={language} disabled={!!query} onChange={change(setLanguage)}><option value="">{t("Any language")}</option>{["en", "fr", "it", "de", "es", "ja", "ko", "hi"].map(c => <option key={c} value={c}>{new Intl.DisplayNames([getLanguage()], { type: "language" }).of(c)}</option>)}</select>
    </div>
    {kind === "movie" && <form className="filters" onSubmit={e => { e.preventDefault(); setWho(name.trim()); setPid(""); setPage(1); }}>
      <select aria-label={t("Person’s role")} value={role} onChange={change(setRole)}><option value="with_cast">{t("Actor")}</option><option value="with_crew">{t("Director or crew")}</option></select>
      <input aria-label={t("Person’s name")} placeholder={t("Person’s name")} value={name} onChange={e => { setName(e.target.value); if (!e.target.value) { setWho(""); setPid(""); } }} />
      <button className="pill">{t("Filter")}</button>{who && person && <p>{t("Showing titles with {name}", { name: person.name })}</p>}
    </form>}
    </div>
    {kind === "movie" && !query && who && !person ? <p role="status">{t(search.error ?? (search.data ? "No one found by that name." : "Loading…"))}</p> :
    Array.from({ length: page }, (_, i) => <Results key={i} kind={kind} path={`${query ? "search" : "discover"}/${kind}`} params={params} n={i + 1} last={i + 1 === page} more={() => setPage(page + 1)} />)}
  </>);
}
