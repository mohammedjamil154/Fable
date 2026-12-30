import { t } from "./i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { img, titleName, useTmdb, type Detail, type Kind, type Page, type Title } from "./tmdb";
import { keyOf, saveTitle, useData, type WatchProgress } from "./store";
import { runsFor } from "./Stats";
import { HeroArt, Icon, type IconName } from "./Art";
import { ActivityCards } from "./Activities";
import FanartImg from "./FanartImg";
import { useFanart } from "./fanart";
const genres: [string, number][] = [["Action", 28], ["Comedy", 35], ["Drama", 18], ["Sci-fi", 878], ["Thriller", 53], ["Historical", 36], ["Fantasy", 14], ["Musical", 10402]];
const Shelf = ({ title, kind, path, params, all }: { title: string; kind: Kind; path: string; params?: Record<string, string>; all: string }) => {
  const { data, error } = useTmdb<Page>(path, params);
  const row = useRef<HTMLDivElement>(null);
  const move = (step: number) => row.current?.scrollBy({ left: step * row.current.clientWidth * 0.8 * (document.documentElement.dir === "rtl" ? -1 : 1), behavior: "smooth" });
  return (<section><div className="head"><h2>{title}</h2><span className="tools"><a className="more" href={all}>{t("See all")}<Icon name="arrow" size={18} /></a><button className="arrow" aria-label={t("Previous")} onClick={() => move(-1)}>‹</button><button className="arrow" aria-label={t("Next")} onClick={() => move(1)}>›</button></span></div>
    {error ? <p role="alert">{t(error)}</p> : !data ? <p role="status">{t("Loading…")}</p> :
      <div className="shelf" ref={row}>{data.results.slice(0, 20).map(titleItem => {
        const name = titleName(titleItem) || t("Untitled");
        const year = (titleItem.release_date ?? titleItem.first_air_date ?? "").slice(0, 4);
        return <a key={titleItem.id} className="card home-card" href={`#title/${kind}/${titleItem.id}`} aria-label={name}>
          <div className="art poster card-media">
            <FanartImg kind={kind} id={titleItem.id} src={titleItem.poster_path ? img(titleItem.poster_path) : null} />{!titleItem.poster_path && <span className="card-name">{name}</span>}
            {titleItem.vote_count > 0 && <span className="card-rating home-card-rating" dir="ltr"><i aria-hidden="true">★</i> {titleItem.vote_average.toFixed(1)}</span>}
          </div>
          <span className="home-card-meta">
            <strong><bdi>{name}</bdi></strong>
            <small>{year ? `${year} · ` : ""}{t(kind === "movie" ? "Film" : "TV")}</small>
          </span>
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
  ].filter(item => Boolean(item.title.backdrop_path)), [movies.data, shows.data]);
  const [pick, setPick] = useState<Pick | null>(null);
  const fanart = useFanart(pick?.kind ?? "movie", pick?.title.id ?? 0);

  useEffect(() => {
    if (!pick && candidates.length) setPick(candidates[Math.floor(Math.random() * candidates.length)]);
  }, [candidates, pick]);

  if (!pick) {
    const ready = (Boolean(movies.data) || Boolean(movies.error)) && (Boolean(shows.data) || Boolean(shows.error));
    const message = ready
      ? movies.error || shows.error || "No suggestions are available right now."
      : "Finding a film or series for you…";
    return <section className="tonight tonight-loading" aria-busy={!ready}><p className="tonight-kicker"><Icon name="star" size={18} />{t("PICK FOR TONIGHT")}</p><p role={ready ? "alert" : "status"}>{t(message)}</p><span className="tonight-shimmer" aria-hidden="true" /></section>;
  }

  const title = pick.title;
  const name = titleName(title) || t("Untitled");
  const inWatchlist = Boolean(data.titles[keyOf(pick.kind, title.id)]?.watchlist);
  const year = (title.release_date ?? title.first_air_date ?? "").slice(0, 4);
  const heroArt = fanart?.backdrop ?? (title.backdrop_path ? img(title.backdrop_path, 780) : null);
  const anotherPick = () => {
    const otherCandidates = candidates.filter(item => item.kind !== pick.kind || item.title.id !== title.id);
    const pool = otherCandidates.length ? otherCandidates : candidates;
    setPick(pool[Math.floor(Math.random() * pool.length)] ?? null);
  };

  return (<section className="tonight">
    {heroArt && <img className="tonight-art" src={heroArt} alt="" />}
    <p className="tonight-kicker"><Icon name="star" size={18} />{t("PICK FOR TONIGHT")}</p>
    <h2 dir="auto">{name}</h2>
    <p className="tonight-facts">{title.vote_count > 0 && <span className="star">★ {title.vote_average.toFixed(1)}</span>}<span>{year}</span></p>
    <div className="tonight-actions">
      <a className="tonight-play" href={`#title/${pick.kind}/${title.id}`}><Icon name="play" size={20} />{t("Play Now")}</a>
      <button type="button" className="tonight-next" aria-label={t("Pick another")} title={t("Pick another")} onClick={anotherPick} disabled={candidates.length < 2}><Icon name="arrow" /></button>
    </div>
    <button type="button" className="tonight-save" aria-pressed={inWatchlist} aria-label={t(inWatchlist ? "Remove {name} from your watchlist" : "Add {name} to your watchlist", { name })} onClick={() => saveTitle({ kind: pick.kind, tmdb_id: title.id, title: name, poster_path: title.poster_path }, { watchlist: !inWatchlist })}><Icon name="bookmark" /></button>
  </section>);
}

function Hero() {
  const { showBannerArt } = useData();
  return (<section className="banner">
    {showBannerArt !== false && <HeroArt variant="home" />}
    <p className="eyebrow banner-eyebrow">{t("Explore")}</p>
    <h1>{t("Find Your Next Film.")}</h1>
    <p>{t("Dive into the world of cinema.")}</p>
  </section>);
}

function Unfinished({ id, done }: { id: string; done: number }) {
  const d = useData();
  const show = useTmdb<Detail>(`tv/${id}`).data;
  const fanart = useFanart("tv", Number(id));
  const total = show?.number_of_episodes ?? 0;
  if (!show || done >= total || d.titles[`tv:${id}`]?.watched_at) return null;
  const art = fanart?.poster ?? (show.backdrop_path ? img(show.backdrop_path) : show.poster_path ? img(show.poster_path) : null);
  const count = t("{count} of {total} episodes watched", { count: done, total });
  return (<a href={`#title/tv/${id}`}>
    <span className="continue-art">{art && <img src={art} alt="" loading="lazy" />}</span>
    <strong><bdi>{titleName(show)}</bdi></strong>
    <progress value={done} max={total} aria-label={count} />
    <small>{count}</small>
  </a>);
}

function PlaybackContinue({ progress }: { progress: WatchProgress }) {
  const { data } = useTmdb<Detail>(`${progress.kind}/${progress.tmdb_id}`);
  const name = data ? titleName(data) : progress.title || t("Untitled");
  const poster = progress.poster_path ? img(progress.poster_path) : data?.poster_path ? img(data.poster_path) : null;
  const percent = progress.kind === "movie" && data?.runtime && progress.position_seconds > 0
    ? Math.min(100, Math.max(1, Math.floor(progress.position_seconds / (data.runtime * 60) * 100)))
    : 0;
  const label = progress.kind === "tv"
    ? t("Season {season}, Episode {episode}", { season: progress.season ?? 1, episode: progress.episode ?? 1 })
    : percent > 0
      ? t("{percent}% watched", { percent })
      : progress.position_seconds > 0
        ? formatPlaybackTime(progress.position_seconds)
        : t("Started on {source}", { source: progress.source });
  return (<a className="continue-playback" href={`#watch/${progress.kind}/${progress.tmdb_id}`}>
    <span className="continue-art">{poster && <FanartImg kind={progress.kind} id={progress.tmdb_id} src={poster} className="continue-image" />}</span>
    <strong><bdi>{name}</bdi></strong>
    {percent > 0 && <progress value={percent} max={100} aria-label={t("{percent}% watched", { percent })} />}
    <small>{label}</small>
  </a>);
}

function formatPlaybackTime(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remainder = safe % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}` : `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function ContinueWatching() {
  // Specials (season 0) are not part of TMDB's episode total.
  const d = useData();
  const progress = Object.values(d.watchProgress ?? {})
    .filter(p => !p.completed_at && !(p.kind === "tv" && p.season && p.episode && (d.episodes[String(p.tmdb_id)] ?? []).includes(`${p.season}x${p.episode}`)))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 12);
  const trackedShows = new Set(progress.filter(p => p.kind === "tv").map(p => String(p.tmdb_id)));
  const shows = Object.entries(d.episodes).map(([id, keys]) => ({ id, done: keys.filter(k => !k.startsWith("0x")).length })).filter(s => s.done > 0 && !trackedShows.has(s.id));
  if (!progress.length && !shows.length) return null;
  return (<section className="continue">
    <h2 className="eyebrow">{t("Continue watching")}</h2>
    <div>{progress.map(p => <PlaybackContinue key={`${p.kind}:${p.tmdb_id}`} progress={p} />)}{shows.map(s => <Unfinished key={s.id} {...s} />)}</div>
  </section>);
}

function Progress() {
  const d = useData();
  const rows = Object.values(d.titles);
  const watched = rows.filter(r => r.watched_at);
  const year = new Date().getFullYear();
  const thisYear = watched.filter(r => r.kind === "movie" && new Date(r.watched_at!).getFullYear() === year).length;
  const percent = Math.min(100, Math.round(thisYear / d.profile.goal * 100));
  const challenges = runsFor(watched);
  const stats: [IconName, string, string | number, string][] = [
    ["clapper", "Watched", watched.length, "#profile/journey"],
    ["bookmark", "Watchlist", rows.filter(r => r.watchlist).length, "#profile/watchlist"],
    ["compass", "Journey", `${challenges.filter(([, have, goal]) => have >= goal).length}/${challenges.length}`, "#profile/stats"],
  ];
  return (<section>
    <div className="head"><h2 className="eyebrow">{t("Your progress")}</h2><a className="more" href="#profile/stats">{t("View details")}<Icon name="arrow" size={18} /></a></div>
    <div className="dash">
      <div className="ring" role="img" aria-label={t("{done} of {goal} films this year", { done: thisYear, goal: d.profile.goal })} style={{ background: `conic-gradient(var(--accent) ${percent}%, #ffffff1a 0)` }}><span>{percent}%</span></div>
      {stats.map(([icon, label, value, href]) => <a key={label} href={href}><Icon name={icon} size={22} /><b dir="ltr">{value}</b><span>{t(label)}</span></a>)}
    </div>
  </section>);
}

function Genre({ name, id }: { name: string; id: number }) {
  const art = useTmdb<Page>("discover/movie", { with_genres: String(id), sort_by: "popularity.desc" }).data?.results.find(r => r.backdrop_path)?.backdrop_path;
  return <a className="genre" href={`#library?genre=${id}`}>{art && <img src={img(art, 300)} alt="" loading="lazy" />}<span>{t(name)}</span></a>;
}

export default function Home() {
  return (<>
    <Hero />
    <PickForTonight />
    <ContinueWatching />
    <Progress />
    <section>
      <h2 className="eyebrow">{t("Browse by genre")}</h2>
      <div className="genres">{genres.map(([g, id]) => <Genre key={g} name={g} id={id} />)}</div>
    </section>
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
