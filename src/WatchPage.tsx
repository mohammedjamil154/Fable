import { useEffect, useRef, useState } from "react";
import { img, useTmdb, titleName, type Detail, type Kind } from "./tmdb";
import { Icon } from "./Art";
import { t } from "./i18n";
import { getData, getLanguage, keyOf, saveTitle, setWatchProgress, useData } from "./store";

const VIDARIUM_ORIGIN = new URL("https://vidarium.st").origin;
const VIDRIFT_ORIGIN = new URL("https://embed.vidrift.net").origin;
type Source = "BingeAPI" | "Vidlink" | "Vidly" | "YapGrid" | "Vidarium" | "Vidqueen" | "Vidmario" | "Vidrift";
const OTHER_SOURCES: Source[] = ["Vidlink", "Vidly", "YapGrid", "Vidarium", "Vidqueen", "Vidmario", "Vidrift"];
const BINGEAPI_SERVERS = "80,87,86,95,82,93,91,92,94,88,84,96,81,85";

interface SeasonSummary { season_number: number; name: string; episode_count: number; poster_path: string | null }
interface TvEpisode { id: number; episode_number: number; name: string; overview: string; air_date?: string | null; runtime?: number | null; still_path: string | null; vote_average?: number }
interface SeasonDetail { id: number; name: string; season_number: number; episodes: TvEpisode[] }
interface VidriftMedia { tmdbId: string | number; season?: number; episode?: number }

function vidriftKey(media: VidriftMedia): string {
  return ["pos", media.tmdbId, media.season, media.episode].join(":");
}

function readSavedTime(key: string): number {
  try {
    const saved = localStorage.getItem(key);
    if (saved === null) return 0;
    const seconds = Number(saved);
    return Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 0;
  } catch {
    return 0;
  }
}

export default function WatchPage({ kind, id }: { kind: Kind; id: string }) {
  const { data } = useTmdb<Detail & { seasons?: SeasonSummary[] }>(`${kind}/${id}`);
  const store = useData();
  const name = data ? titleName(data) : t("Watch");
  const trackKey = keyOf(kind, Number(id));
  const resumeKey = `at-${kind}-${id}`;
  const previous = store.watchProgress[trackKey];
  const availableSources: Source[] = ["BingeAPI", ...OTHER_SOURCES];
  const featuredSources: Source[] = ["BingeAPI"];
  const [source, setSource] = useState<Source>("BingeAPI");
  const [showOther, setShowOther] = useState(false);
  const [season, setSeason] = useState(previous?.season ?? 1);
  const [episode, setEpisode] = useState(previous?.episode ?? 1);
  const { data: seasonData, error: seasonError } = useTmdb<SeasonDetail>(kind === "tv" ? `tv/${id}/season/${season}` : null);
  const seasonOptions = (data?.seasons ?? []).filter(s => s.season_number >= 0 && s.episode_count > 0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const vidriftResumeTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastPersistedTime = useRef(previous?.position_seconds ?? 0);
  const [resumeAt, setResumeAt] = useState(() => kind === "movie" ? (previous?.completed_at ? 0 : Math.max(previous?.position_seconds ?? 0, readSavedTime(resumeKey))) : 0);
  const vidriftResumeKey = vidriftKey({ tmdbId: id, season: kind === "tv" ? season : undefined, episode: kind === "tv" ? episode : undefined });

  useEffect(() => () => {
    vidriftResumeTimers.current.forEach(clearTimeout);
    vidriftResumeTimers.current = [];
  }, [kind, id, source, season, episode]);

  useEffect(() => {
    if (kind !== "tv" || !seasonOptions.length || seasonOptions.some(s => s.season_number === season)) return;
    const firstSeason = seasonOptions.find(s => s.season_number > 0) ?? seasonOptions[0];
    setSeason(firstSeason.season_number);
    setEpisode(1);
  }, [kind, seasonOptions, season]);

  // Register each visit and remember the provider/episode so Continue Watching can reopen it.
  useEffect(() => {
    if (!data) return;
    const saved = getData().watchProgress[trackKey];
    const completed = saved?.completed_at;
    const tracksTime = source === "Vidrift" || (kind === "movie" && source === "Vidarium");
    const savedVidriftPosition = saved?.source === "Vidrift" && (kind === "movie" || (saved.season === season && saved.episode === episode)) ? saved.position_seconds : 0;
    const position = tracksTime
      ? completed ? 0 : source === "Vidrift"
        ? Math.max(savedVidriftPosition, readSavedTime(vidriftResumeKey))
        : Math.max(saved?.position_seconds ?? 0, resumeAt, readSavedTime(resumeKey))
      : 0;
    const updatedAt = new Date().toISOString();
    setWatchProgress({
      kind,
      tmdb_id: Number(id),
      title: name,
      poster_path: data.poster_path,
      position_seconds: position,
      source,
      season,
      episode,
      updated_at: updatedAt,
      completed_at: null,
    });
    lastPersistedTime.current = position;
  }, [data?.id, episode, id, kind, name, resumeAt, resumeKey, season, source, trackKey, vidriftResumeKey]);

  // Vidarium reports actual movie playback time; FABLE saves only resume-aware providers' positions.
  useEffect(() => {
    if (kind !== "movie" || source !== "Vidarium") return;
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== VIDARIUM_ORIGIN || event.source !== iframeRef.current?.contentWindow) return;
      if (!event.data || typeof event.data !== "object") return;
      const message = event.data as { type?: unknown; event?: unknown; id?: unknown; kind?: unknown; time?: unknown };
      if (message.type !== "vidarium" || message.event !== "time" || String(message.id) !== id || message.kind !== kind) return;
      const seconds = Number(message.time);
      if (!Number.isFinite(seconds) || seconds < 0) return;
      const saved = getData().watchProgress[trackKey];
      if (saved?.completed_at) return;
      const position = Math.floor(seconds);
      try { localStorage.setItem(resumeKey, String(position)); } catch { /* storage may be unavailable */ }
      const updatedAt = new Date().toISOString();
      const entry = {
        kind,
        tmdb_id: Number(id),
        title: name,
        poster_path: data?.poster_path ?? saved?.poster_path ?? null,
        position_seconds: position,
        source,
        season,
        episode,
        updated_at: updatedAt,
      } as const;
      const reachedEnd = Boolean(data?.runtime && seconds >= data.runtime * 60 * 0.9);
      if (reachedEnd) {
        const completedAt = saved?.completed_at ?? updatedAt;
        saveTitle({ kind: "movie", tmdb_id: Number(id), title: name, poster_path: data?.poster_path ?? null }, { watched_at: completedAt });
        setWatchProgress({ ...entry, completed_at: completedAt });
        try { localStorage.removeItem(resumeKey); } catch { /* storage may be unavailable */ }
        lastPersistedTime.current = position;
        return;
      }
      if (Math.abs(position - lastPersistedTime.current) >= 20) {
        lastPersistedTime.current = position;
        setWatchProgress({ ...entry, completed_at: null });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [data, episode, id, kind, name, resumeKey, season, source, trackKey]);

  // Vidrift progress is accepted only from the active player frame and the currently selected title/episode.
  useEffect(() => {
    if (source !== "Vidrift") return;
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== VIDRIFT_ORIGIN || event.source !== iframeRef.current?.contentWindow) return;
      if (!event.data || typeof event.data !== "object" || Array.isArray(event.data)) return;
      const message = event.data as { type?: unknown; tmdbId?: unknown; season?: unknown; episode?: unknown; currentTime?: unknown };
      if (message.type !== "vidrift:progress" && message.type !== "vidrift:ended") return;
      if (!Number.isSafeInteger(Number(message.tmdbId)) || Number(message.tmdbId) !== Number(id)) return;
      const eventSeason = message.season === undefined ? undefined : Number(message.season);
      const eventEpisode = message.episode === undefined ? undefined : Number(message.episode);
      if (kind === "tv" && (eventSeason !== season || eventEpisode !== episode)) return;

      const key = vidriftKey({ tmdbId: id, season: kind === "tv" ? season : undefined, episode: kind === "tv" ? episode : undefined });
      const saved = getData().watchProgress[trackKey];
      if (message.type === "vidrift:ended") {
        try { localStorage.removeItem(key); } catch { /* storage may be unavailable */ }
        lastPersistedTime.current = 0;
        const updatedAt = new Date().toISOString();
        const entry = {
          kind,
          tmdb_id: Number(id),
          title: name,
          poster_path: data?.poster_path ?? saved?.poster_path ?? null,
          position_seconds: 0,
          source,
          season,
          episode,
          updated_at: updatedAt,
        } as const;
        if (kind === "movie") {
          const completedAt = saved?.completed_at ?? updatedAt;
          saveTitle({ kind: "movie", tmdb_id: Number(id), title: name, poster_path: data?.poster_path ?? null }, { watched_at: completedAt });
          setWatchProgress({ ...entry, completed_at: completedAt });
        } else {
          setWatchProgress({ ...entry, completed_at: null });
        }
        return;
      }

      const seconds = Number(message.currentTime);
      if (!Number.isFinite(seconds) || seconds < 0 || saved?.completed_at) return;
      const position = Math.floor(seconds);
      try { localStorage.setItem(key, String(position)); } catch { /* storage may be unavailable */ }
      if (Math.abs(position - lastPersistedTime.current) < 20) return;
      lastPersistedTime.current = position;
      setWatchProgress({
        kind,
        tmdb_id: Number(id),
        title: name,
        poster_path: data?.poster_path ?? saved?.poster_path ?? null,
        position_seconds: position,
        source,
        season,
        episode,
        updated_at: new Date().toISOString(),
        completed_at: null,
      });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [data, episode, id, kind, name, season, source, trackKey]);

  const playerUrl = source === "Vidrift"
    ? kind === "tv"
      ? `https://embed.vidrift.net/embed/tv/${encodeURIComponent(id)}/${season}/${episode}?title=${encodeURIComponent(name)}`
      : `https://embed.vidrift.net/embed/movie/${encodeURIComponent(id)}?title=${encodeURIComponent(name)}`
    : source === "BingeAPI"
        ? kind === "tv"
          ? `https://bingeapi.st/embed/tv/${encodeURIComponent(id)}/${season}/${episode}?servers=${BINGEAPI_SERVERS}&color=d6a464&bg=120c07`
          : `https://bingeapi.st/embed/movie/${encodeURIComponent(id)}?servers=${BINGEAPI_SERVERS}&color=d6a464&bg=120c07`
        : source === "Vidlink"
          ? kind === "tv"
            ? `https://vidlink.pro/tv/${encodeURIComponent(id)}/${season}/${episode}`
            : `https://vidlink.pro/movie/${encodeURIComponent(id)}`
          : source === "Vidly"
          ? kind === "tv"
            ? `https://vidly.pro/tv/${encodeURIComponent(id)}/${season}/${episode}`
            : `https://vidly.pro/movie/${encodeURIComponent(id)}`
          : source === "YapGrid"
            ? kind === "tv"
              ? `https://yapgrid.com/embed/tv/${encodeURIComponent(id)}/${season}/${episode}?autoplay=0`
              : `https://yapgrid.com/embed/movie/${encodeURIComponent(id)}?autoplay=0`
        : kind === "tv"
      ? source === "Vidarium"
        ? `https://vidarium.st/embed/tv/${encodeURIComponent(id)}/${season}/${episode}`
        : source === "Vidmario"
          ? `https://player.vidmario.net/embed/tv/${encodeURIComponent(id)}/${season}/${episode}`
          : `https://vidqueen.st/embed/tv/${encodeURIComponent(id)}/${season}/${episode}`
      : source === "Vidarium"
        ? `https://vidarium.st/embed/movie/${encodeURIComponent(id)}?t=${resumeAt}`
        : source === "Vidmario"
          ? `https://player.vidmario.net/embed/movie/${encodeURIComponent(id)}`
          : `https://vidqueen.st/embed/movie/${encodeURIComponent(id)}`;

  return (
    <section className="watch-page" aria-label={`${t("Watch")} ${kind}`}>
      <div className="watch-page-head">
        <button
          type="button"
          className="watch-page-back"
          aria-label={t("Back to title details")}
          onClick={() => history.length > 1 ? history.back() : (location.hash = `#title/${kind}/${id}`)}
        >
          <Icon name="back" />
        </button>
        <div className="watch-page-heading">
          <p className="eyebrow">{t("NOW PLAYING")}</p>
          <h1 dir="auto">{name}</h1>
        </div>
        <a className="pill watch-page-details" href={`#title/${kind}/${id}`}>{t("Details")}</a>
      </div>
      <div className="watch-player-tools">
        <div className="watch-sources" role="group" aria-label={t("Playback source")}>
          {featuredSources.map(option => (
            <button key={option} type="button" aria-pressed={source === option} onClick={() => setSource(option)}>
              {option === "BingeAPI" ? (
                <span className="watch-source-brand" aria-label="FABLE">
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M15 2a10 10 0 1 0 7 15A8 8 0 0 1 15 2z" /></svg>
                  <span>FABLE</span>
                </span>
              ) : <span>{option}</span>}
              {option === "BingeAPI" && (
                <span className="watch-source-adfree" aria-label={t("No ads")} title={t("No ads")}>
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 13 3v4.1c0 3.2-2 5.6-5 7.4-3-1.8-5-4.2-5-7.4V3l5-1.5Z" /><path d="m5.6 7.8 1.6 1.6 3.3-3.5" /></svg>
                  {t("No ads")}
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            className="watch-source-toggle"
            aria-expanded={showOther}
            aria-controls="watch-other-sources"
            onClick={() => setShowOther(value => !value)}
          >
            {t("Other")}
          </button>
          {showOther && (
            <div className="watch-other-sources" id="watch-other-sources">
              {availableSources.filter(option => OTHER_SOURCES.includes(option)).map(option => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={source === option}
                  onClick={() => {
                    setSource(option);
                    if (option === "Vidarium") {
                      const saved = getData().watchProgress[trackKey];
                      setResumeAt(saved?.completed_at ? 0 : Math.max(saved?.position_seconds ?? 0, readSavedTime(resumeKey)));
                    }
                  }}
                >
                  <span>{option}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="watch-embed">
        <div className="watch-embed-inner">
          <iframe
            key={playerUrl}
            ref={iframeRef}
            src={playerUrl}
            title={`${name} player - ${source}`}
            onLoad={event => {
              if (source !== "Vidrift") return;
              const frame = event.currentTarget;
              const currentTime = readSavedTime(vidriftResumeKey);
              if (currentTime <= 0) return;
              vidriftResumeTimers.current.forEach(clearTimeout);
              vidriftResumeTimers.current = [];
              const resume = () => {
                if (iframeRef.current === frame) frame.contentWindow?.postMessage({ type: "vidrift:resume", currentTime }, VIDRIFT_ORIGIN);
              };
              // Vidrift's iframe `load` can precede player initialization; resend
              // briefly so its message listener receives the resume request.
              resume();
              [450, 1200, 2400].forEach(delay => {
                vidriftResumeTimers.current.push(setTimeout(resume, delay));
              });
            }}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            loading="eager"
          />
        </div>
      </div>
      {kind === "tv" && (
        <section className="watch-episodes-section" aria-label={t("Episodes")}>
          <div className="watch-episodes-heading">
            <div>
              <p className="section-kicker">{t("Season {season}", { season })}</p>
              <h2>{t("Episodes")}</h2>
            </div>
            {seasonOptions.length > 0 && (
              <select aria-label={t("Season")} value={season} onChange={e => { setSeason(Number(e.currentTarget.value)); setEpisode(1); }}>
                {seasonOptions.map(s => <option key={s.season_number} value={s.season_number}>{s.name || t("Season {season}", { season: s.season_number })}</option>)}
              </select>
            )}
          </div>
          {seasonError ? <p role="alert" className="muted">{t("Episode list unavailable.")}</p>
            : !seasonData ? <p role="status" className="muted">{t("Loading episodes…")}</p>
              : seasonData.episodes?.length ? (
                <div className="watch-episode-list">
                  {seasonData.episodes.map(item => {
                    const selected = item.episode_number === episode;
                    const still = item.still_path ? img(item.still_path, 342) : data?.poster_path ? img(data.poster_path, 342) : null;
                    const date = item.air_date ? new Date(`${item.air_date}T12:00:00Z`).toLocaleDateString(getLanguage() === "ar" ? "ar" : "en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }) : "";
                    return (
                      <button key={item.id} type="button" className={`watch-episode-item${selected ? " is-current" : ""}`} aria-pressed={selected}
                        aria-label={t("Play episode {number}: {name}", { number: item.episode_number, name: item.name })} onClick={() => setEpisode(item.episode_number)}>
                        <span className="watch-episode-thumb">
                          {still ? <img src={still} alt="" loading="lazy" /> : <span className="watch-episode-fallback">{String(item.episode_number).padStart(2, "0")}</span>}
                          {selected && <span className="watch-episode-now">{t("NOW PLAYING")}</span>}
                        </span>
                        <span className="watch-episode-copy">
                          <span className="watch-episode-meta">
                            <span>{t("Episode {number}", { number: item.episode_number })}</span>
                            {date && <span>{date}</span>}
                            {item.runtime ? <span>{t("{year} min", { year: item.runtime })}</span> : null}
                            {item.vote_average ? <span>★ {item.vote_average.toFixed(1)}</span> : null}
                          </span>
                          <strong dir="auto">{item.name || t("Episode {number}", { number: item.episode_number })}</strong>
                          {item.overview && <span className="watch-episode-overview" dir="auto">{item.overview}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : <p className="muted">{t("No episodes in this season.")}</p>}
        </section>
      )}
    </section>
  );
}
