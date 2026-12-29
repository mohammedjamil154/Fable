import { useEffect, useRef, useState } from "react";
import { t as translate } from "./i18n";
import { img, titleName, useTmdb, type Detail, type Kind } from "./tmdb";
import Actions from "./Actions";
import { Watch, Episodes, type Providers } from "./Watch";
import Grid from "./Grid";
import { Icon } from "./Art";
import { RunPicker } from "./Runs";
import { useFanart } from "./fanart";
import { saveTitle, setTitleArt, useData } from "./store";

// Opens the Library filtered to one person's films.
const who = (p: { id?: number; name: string }, role: "with_cast" | "with_crew") => `#library?person=${p.id}&who=${encodeURIComponent(p.name)}&role=${role}`;

export default function TitlePage({ kind, id }: { kind: Kind; id: string }) {
  const { data: t, error } = useTmdb<Detail & { "watch/providers"?: Providers; external_ids?: { imdb_id?: string }; production_countries?: { name: string }[] }>(`${kind}/${id}`, { append_to_response: "credits,videos,similar,watch/providers,external_ids" });
  const fanart = useFanart(kind, Number(id));
  const d = useData();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [menuOpen]);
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
  // Artwork choices: Fanart variants first (best first), TMDB last. The
  // user's own pick (saved on the title from the three-dots menu) wins and
  // is honoured here, in the Archive and on cards.
  const saved = d.titles[`${kind}:${t.id}`];
  const uniq = (arr: (string | null | undefined)[]) => [...new Set(arr.filter((u): u is string => !!u))];
  const posterOptions = uniq([...(fanart?.posters ?? []), fanart?.poster, saved?.artPoster, t.poster_path ? img(t.poster_path, 500) : null]);
  const backdropOptions = uniq([...(fanart?.backdrops ?? []), fanart?.backdrop, saved?.artBackdrop, t.backdrop_path ? img(t.backdrop_path, 1280) : null]);
  const currentPoster = saved?.artPoster ?? fanart?.poster ?? (t.poster_path ? img(t.poster_path, 500) : null);
  const currentBackdrop = saved?.artBackdrop ?? fanart?.backdrop ?? (t.backdrop_path ? img(t.backdrop_path, 1280) : null);
  const hasCustomArt = !!(saved?.artPoster || saved?.artBackdrop);
  const pickPoster = (url: string) => { saveTitle({ kind, tmdb_id: t.id, title: name, poster_path: t.poster_path }, { artPoster: url }); setMenuOpen(false); };
  const pickBackdrop = (url: string) => { saveTitle({ kind, tmdb_id: t.id, title: name, poster_path: t.poster_path }, { artBackdrop: url }); setMenuOpen(false); };
  const resetArt = () => { setTitleArt(kind, t.id, { artPoster: null, artBackdrop: null }); setMenuOpen(false); };
  return (<>
    <div className="title-top">
      {currentBackdrop && <img src={currentBackdrop} alt="" />}
      <button type="button" className="title-back" aria-label={translate("Back")} onClick={() => history.length > 1 ? history.back() : (location.hash = "#home")}><Icon name="back" /></button>
      <div className="title-menu-wrap" ref={menuRef}>
        <button type="button" className="title-menu-btn" aria-label={translate("Change artwork")} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(o => !o)}>
          <span className="title-dots" aria-hidden="true"><i /><i /><i /></span>
        </button>
        {menuOpen && (
          <div className="title-art-menu" role="menu" aria-label={translate("Change artwork")}>
            {posterOptions.length > 0 && (
              <section>
                <h3>{translate("Change poster")}</h3>
                <div className="title-art-row">
                  {posterOptions.map((p, i) => (
                    <button key={p} type="button" role="menuitemradio" aria-checked={currentPoster === p}
                      className={"title-art-thumb poster" + (currentPoster === p ? " on" : "")}
                      aria-label={`${translate("Poster")} ${i + 1}`} onClick={() => pickPoster(p)}>
                      <img src={p} alt="" />
                    </button>
                  ))}
                </div>
              </section>
            )}
            {backdropOptions.length > 0 && (
              <section>
                <h3>{translate("Change backdrop")}</h3>
                <div className="title-art-grid">
                  {backdropOptions.map((b, i) => (
                    <button key={b} type="button" role="menuitemradio" aria-checked={currentBackdrop === b}
                      className={"title-art-thumb backdrop" + (currentBackdrop === b ? " on" : "")}
                      aria-label={`${translate("Backdrop")} ${i + 1}`} onClick={() => pickBackdrop(b)}>
                      <img src={b} alt="" />
                    </button>
                  ))}
                </div>
              </section>
            )}
            {hasCustomArt && (
              <button type="button" className="title-art-reset" role="menuitem" onClick={resetArt}>{translate("Reset")} · {translate("Default")}</button>
            )}
          </div>
        )}
      </div>
    </div>
    <div className="detail detail-clean">
      <div className="detail-poster-clean">{currentPoster ? <img src={currentPoster} alt={name} /> : <span className="muted">{translate("No poster available.")}</span>}</div>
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
