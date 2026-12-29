import { t as translate } from "./i18n";
import { img, titleName, useTmdb, type Detail, type Kind } from "./tmdb";
import Actions from "./Actions";
import { Watch, Episodes, type Providers } from "./Watch";
import Grid from "./Grid";
import { Icon } from "./Art";
import { RunPicker } from "./Runs";

// Opens the Library filtered to one person's films.
const who = (p: { id?: number; name: string }, role: "with_cast" | "with_crew") => `#library?person=${p.id}&who=${encodeURIComponent(p.name)}&role=${role}`;

export default function TitlePage({ kind, id }: { kind: Kind; id: string }) {
  const { data: t, error } = useTmdb<Detail & { "watch/providers"?: Providers; external_ids?: { imdb_id?: string }; production_countries?: { name: string }[] }>(`${kind}/${id}`, { append_to_response: "credits,videos,similar,watch/providers,external_ids" });
  if (error) return <p role="alert">{translate(error)}</p>;
  if (!t) return <p role="status">{translate("Loading…")}</p>;
  const makers = kind === "movie" ? t.credits.crew.filter(c => c.job === "Director") : t.created_by ?? [];
  const studioRows = kind === "movie" ? (t.production_companies ?? []) : (t.networks ?? t.production_companies ?? []);
  const leadStudio = studioRows.find(c => c.logo_path) ?? studioRows[0];
  const name = titleName(t);
  const trailer = t.videos.results.find(v => v.site === "YouTube" && v.type === "Trailer");
  const facts = [(t.release_date ?? t.first_air_date)?.slice(0, 4), t.runtime ? translate("{count} min", { count: t.runtime }) : "",
    t.number_of_seasons ? translate("{seasons} seasons, {episodes} episodes", { seasons: t.number_of_seasons, episodes: t.number_of_episodes ?? 0 }) : "",
    t.vote_count ? translate("☆ {rating} on TMDB", { rating: t.vote_average.toFixed(1) }) : ""].filter(Boolean);
  return (<>
    <div className="title-top">
      {t.backdrop_path && <img src={img(t.backdrop_path, 1280)} alt="" />}
      <button type="button" className="title-back" aria-label={translate("Back")} onClick={() => history.length > 1 ? history.back() : (location.hash = "#home")}><Icon name="back" /></button>
    </div>
    <div className="detail detail-clean">
      <div className="detail-poster-clean">{t.poster_path ? <img src={img(t.poster_path, 500)} alt={name} /> : <span className="muted">{translate("No poster available.")}</span>}</div>
      <div className="detail-copy">
        <h1 dir="auto">{name}</h1>
        <p className="title-facts">{facts.map(f => <span key={String(f)}>{f}</span>)}</p>
        <p className="muted detail-genres">{t.genres.map(g => g.name).join(", ")}</p>
        {trailer && <a className="pill gold detail-trailer" href={`https://www.youtube.com/watch?v=${trailer.key}`} target="_blank" rel="noreferrer">{translate("Watch trailer")}</a>}
        <Actions key={`${kind}${t.id}`} kind={kind} tmdb_id={t.id} title={name} poster_path={t.poster_path} meta={{ year: (t.release_date ?? t.first_air_date ?? "").slice(0, 4), genres: t.genres.map(g => g.name), countries: t.production_countries?.map(c => c.name) ?? [], makers: makers.map(m => m.name), actors: t.credits.cast.slice(0, 5).map(c => c.name), studios: studioRows.map(c => c.name), studioLogo: leadStudio?.logo_path ?? null, runtime: kind === "movie" ? t.runtime : t.episode_run_time?.[0], overview: t.overview || undefined }} />
        <RunPicker key={`run${kind}${t.id}`} kind={kind} tmdb_id={t.id} title={name} poster_path={t.poster_path} />
        <p className="detail-overview" dir="auto">{t.overview || translate("No synopsis available.")}</p>
        {makers.length > 0 && <p>{translate(kind === "movie" ? "Directed by" : "Created by")} {makers.map((m, i) => <span key={i}>{i > 0 && ", "}{m.id ? <a href={who(m, "with_crew")}>{m.name}</a> : m.name}</span>)}</p>}
      </div>
    </div>
    <Watch data={t["watch/providers"]} title={name} kind={kind} tmdbId={t.id} year={(t.release_date ?? t.first_air_date ?? "").slice(0, 4)} />
    {kind === "tv" && t.external_ids?.imdb_id && <Episodes imdb={t.external_ids.imdb_id} tmdbId={t.id} />}
    {kind === "movie" && t.credits.crew.length > 0 && <details><summary>{translate("Full crew")}</summary><ul className="cast">{t.credits.crew.slice(0, 40).map((c, i) => <li key={i}><a href={who(c, "with_crew")}>{c.name}</a> <span className="muted">{c.job}</span></li>)}</ul></details>}
    {t.credits.cast.length > 0 && <section><h2>{translate("Cast")}</h2><ul className="cast">{t.credits.cast.slice(0, 10).map(c => <li key={c.id}><a href={who(c, "with_cast")}>{c.name}</a> <span className="muted">{c.character}</span></li>)}</ul></section>}
    {t.similar.results.length > 0 && <section><h2>{translate("Similar titles")}</h2><Grid kind={kind} titles={t.similar.results.slice(0, 12)} /></section>}
  </>);
}
