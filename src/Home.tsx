import { t } from "./i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { img, useTmdb, type Kind, type Page, type Title } from "./tmdb";
import { keyOf, saveTitle, useData } from "./store";
import { runsFor } from "./Stats";
import { Moon } from "./Bits";
import { ActivityCards } from "./Activities";
const genres: [string, number][] = [["Action", 28], ["Comedy", 35], ["Historical", 36], ["Drama", 18], ["Sci-fi", 878], ["Fantasy", 14], ["Musical", 10402]];
const Shelf = ({ title, kind, path, params, all }: { title: string; kind: Kind; path: string; params?: Record<string, string>; all: string }) => {
  const { data, error } = useTmdb<Page>(path, params);
  const row = useRef<HTMLDivElement>(null);
  const move = (step: number) => row.current?.scrollBy({ left: step * row.current.clientWidth * 0.8 * (document.documentElement.dir === "rtl" ? -1 : 1), behavior: "smooth" });
  return (<section><div className="head"><h2>{title}</h2><span className="tools"><a className="muted" href={all}>{t("See all")}</a><button className="arrow" aria-label={t("Previous")} onClick={() => move(-1)}>‹</button><button className="arrow" aria-label={t("Next")} onClick={() => move(1)}>›</button></span></div>
    {error ? <p role="alert">{t(error)}</p> : !data ? <p role="status">{t("Loading…")}</p> :
      <div className="shelf" ref={row}>{data.results.slice(0, 20).map(titleItem => {
        const name = titleItem.title ?? titleItem.name ?? t("Untitled");
        const year = (titleItem.release_date ?? titleItem.first_air_date ?? "").slice(0, 4);
        return <a key={titleItem.id} className="card" href={`#title/${kind}/${titleItem.id}`}>
          <div className="art poster card-media">
            {titleItem.poster_path && <img src={img(titleItem.poster_path)} alt="" loading="lazy" />}
            {titleItem.vote_count > 0 && <span className="card-rating">★ {titleItem.vote_average.toFixed(1)}</span>}
          </div>
          <div className="card-info">
            <p dir="auto" className="card-title">{name}</p>
            <p className="card-meta muted">{year} <span aria-hidden="true">·</span> {t(kind === "movie" ? "Film" : "TV")}</p>
            <p dir="auto" className="muted clamp card-description">{titleItem.overview || t("No synopsis available.")}</p>
          </div>
        </a>;
      })}</div>}
  </section>);
};
const today = new Date().toISOString().slice(0, 10);
type Pick = { kind: Kind; title: Title };

function PickForTonight() {
  const movies = useTmdb<Page>("trending/movie/week");
  const shows = useTmdb<Page>("trending/tv/week");
  const data = useData();
  const candidates = useMemo(() => [
    ...(movies.data?.results ?? []).map(title => ({ kind: "movie" as const, title })),
    ...(shows.data?.results ?? []).map(title => ({ kind: "tv" as const, title })),
  ].filter(item => Boolean(item.title.poster_path)), [movies.data, shows.data]);
  const [pick, setPick] = useState<Pick | null>(null);

  useEffect(() => {
    if (!pick && candidates.length) setPick(candidates[Math.floor(Math.random() * candidates.length)]);
  }, [candidates, pick]);

  if (!pick) {
    const ready = (Boolean(movies.data) || Boolean(movies.error)) && (Boolean(shows.data) || Boolean(shows.error));
    const message = ready
      ? movies.error || shows.error || "No suggestions are available right now."
      : "Finding a film or series for you…";
    return <section className="art hero pick-hero"><div><h1>{t("Pick for tonight")}</h1><p role={ready ? "alert" : "status"}>{t(message)}</p></div></section>;
  }

  const title = pick.title;
  const name = title.title ?? title.name ?? t("Untitled");
  const savedKey = keyOf(pick.kind, title.id);
  const inWatchlist = Boolean(data.titles[savedKey]?.watchlist);
  const detailHref = `#title/${pick.kind}/${title.id}`;
  const facts = [t(pick.kind === "movie" ? "Movie" : "TV series"), (title.release_date ?? title.first_air_date ?? "").slice(0, 4), title.vote_count ? `★ ${title.vote_average.toFixed(1)}` : ""].filter(Boolean).join(" · ");
  const anotherPick = () => {
    const otherCandidates = candidates.filter(item => item.kind !== pick.kind || item.title.id !== title.id);
    const pool = otherCandidates.length ? otherCandidates : candidates;
    setPick(pool[Math.floor(Math.random() * pool.length)] ?? null);
  };
  const toggleWatchlist = () => saveTitle({ kind: pick.kind, tmdb_id: title.id, title: name, poster_path: title.poster_path }, { watchlist: !inWatchlist });

  return (<section className="art hero pick-hero">
    <div className="pick-layout">
      <a className="art poster pick-art" href={detailHref} aria-label={t("Open {name} details", { name })}>
        {title.poster_path && <img src={img(title.poster_path)} alt={`${name} poster`} />}
      </a>
      <div className="pick-copy">
        <p className="pick-kicker">{t("PICK FOR TONIGHT")}</p>
        <h1 dir="auto">{name}</h1>
        <p className="muted">{facts}</p>
        <p dir="auto" className="clamp">{title.overview || t("No synopsis available.")}</p>
      </div>
      <div className="row pick-actions">
        <a className="pill gold primary" href={detailHref}>{t("Details & where to watch")}</a>
        <button className={`pill${inWatchlist ? " saved" : ""}`} aria-pressed={inWatchlist} aria-label={t(inWatchlist ? "Remove {name} from your watchlist" : "Add {name} to your watchlist", { name })} onClick={toggleWatchlist}>
          {t(inWatchlist ? "In watchlist" : "Add to watchlist")}
        </button>
        <button className="link" onClick={anotherPick} disabled={candidates.length < 2}>{t("Pick another")}</button>
      </div>
    </div>
  </section>);
}

function Progress() {
  const d = useData();
  const rows = Object.values(d.titles);
  const watched = rows.filter(r => r.watched_at);
  const next = d.runs.map(r => ({ name: r.name, have: r.items.filter(i => d.titles[i.kind + ":" + i.tmdb_id]?.watched_at).length, goal: r.items.length })).filter(r => r.goal > r.have)
    .sort((a, b) => b.have / b.goal - a.have / a.goal)[0]
    ?? runsFor(watched).filter(([, have, goal]) => have < goal).map(([name, have, goal]) => ({ name, have, goal })).sort((a, b) => b.have / b.goal - a.have / a.goal)[0];
  if (!rows.length) return <p className="muted">{t("Mark your first watched film to start your progress.")} <a className="link" href="#library">{t("Browse the Library")}</a></p>;
  return (<>
    <p className="muted">{t("{watched} watched, {watchlist} in your watchlist.", { watched: watched.length, watchlist: rows.filter(r => r.watchlist).length })}</p>
    {next && <div className="runhead"><Moon value={next.have} max={next.goal} size={40} /><p className="muted">{t("{name}: {have} of {goal}", { ...next, name: t(next.name) })}</p></div>}
    <p className="muted"><a href="#profile">{t("Open your profile")}</a></p>
  </>);
}

export default function Home() {
  return (<>
    <div className="lead">
      <PickForTonight />
      <aside>
        <h2>{t("Your progress")}</h2>
        <Progress />
      </aside>
    </div>
    <div className="chips">{genres.map(([g, id]) => <a key={g} className="pill" href={`#library?genre=${id}`}>{t(g)}</a>)}</div>
    <Shelf title={t("Trending movies")} kind="movie" path="trending/movie/week" all="#library?kind=movie" />
    <Shelf title={t("Trending TV shows")} kind="tv" path="trending/tv/week" all="#library?kind=tv" />
    <section>
      <h2>{t("Activities")}</h2>
      <ActivityCards />
    </section>
    <Shelf title={t("Top rated movies")} kind="movie" path="discover/movie" params={{ sort_by: "vote_average.desc", "vote_count.gte": "2000" }} all="#library?kind=movie&sort=vote_average.desc" />
    <Shelf title={t("Top rated TV shows")} kind="tv" path="discover/tv" params={{ sort_by: "vote_average.desc", "vote_count.gte": "500" }} all="#library?kind=tv&sort=vote_average.desc" />
    <Shelf title={t("New movies")} kind="movie" path="discover/movie" params={{ sort_by: "primary_release_date.desc", "primary_release_date.lte": today, "vote_count.gte": "20" }} all="#library?kind=movie&sort=date" />
    <Shelf title={t("New TV shows")} kind="tv" path="discover/tv" params={{ sort_by: "first_air_date.desc", "first_air_date.lte": today, "vote_count.gte": "10" }} all="#library?kind=tv&sort=date" />
  </>);
}
