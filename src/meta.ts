import { useEffect, useRef } from "react";
import { getData, patchRunItem, saveTitle, setProfile, useData } from "./store";
import { tmdb, type Detail } from "./tmdb";

type FullDetail = Detail & { production_countries?: { name: string }[] };

const studioRowsOf = (kind: string, d: FullDetail) =>
  kind === "movie" ? (d.production_companies ?? []) : (d.networks ?? d.production_companies ?? []);

const minutesOf = (kind: string, d: FullDetail) =>
  kind === "movie" ? (d.runtime ?? 0) : (d.episode_run_time?.[0] ?? 0);

// Stats need full details in one language, however the title was marked as watched.
// The Archive shelf also needs each title's real production studio, so any
// title sitting on the shelf gets its studio fetched once and saved.
export function useMetaBackfill() {
  const { titles, runs } = useData();
  const tried = useRef(new Set<string>());
  const triedStudio = useRef(new Set<string>());
  useEffect(() => {
    const inRuns = new Set(runs.flatMap(r => r.items.map(p => `${p.kind}:${p.tmdb_id}`)));
    Object.entries(titles).forEach(([key, row]) => {
      if (!row.meta?.en && !tried.current.has(key)) {
        tried.current.add(key);
        tmdb<FullDetail>(`${row.kind}/${row.tmdb_id}`, { append_to_response: "credits", language: "en-US" }).then(d => {
          const makers = row.kind === "movie" ? d.credits.crew.filter(c => c.job === "Director") : d.created_by ?? [];
          const englishTitle = d.title ?? d.name ?? row.title;
          const studioRows = studioRowsOf(row.kind, d);
          const lead = studioRows.find(c => c.logo_path) ?? studioRows[0];
          saveTitle(row, { title: englishTitle, meta: { en: true, year: (d.release_date ?? d.first_air_date ?? "").slice(0, 4), genres: d.genres.map(g => g.name), countries: d.production_countries?.map(c => c.name) ?? [], makers: makers.map(m => m.name), actors: d.credits.cast.slice(0, 5).map(c => c.name), studios: studioRows.map(c => c.name), studioLogo: lead?.logo_path ?? null, runtime: minutesOf(row.kind, d) || undefined, overview: d.overview || undefined } });
          // Keep the copies of this title inside runs and the Top-4 in sync.
          getData().runs.forEach(r => { const it = r.items.find(i => i.kind === row.kind && i.tmdb_id === row.tmdb_id); if (it && it.title !== englishTitle) patchRunItem(r.id, it, { title: englishTitle }); });
          const top = getData().profile.top;
          if (top.some(i => i.kind === row.kind && i.tmdb_id === row.tmdb_id)) setProfile({ top: top.map(i => i.kind === row.kind && i.tmdb_id === row.tmdb_id ? { ...i, title: englishTitle } : i) });
        }).catch(() => { /* retried on the next visit */ });
      }
      const onShelf = row.watched_at || row.rating || row.favourite || row.watchlist || inRuns.has(key);
      if (onShelf && (!row.meta?.studios?.length || !row.meta?.makers?.length || !row.meta?.runtime) && !triedStudio.current.has(key)) {
        triedStudio.current.add(key);
        tmdb<FullDetail>(`${row.kind}/${row.tmdb_id}`, { append_to_response: "credits", language: "en-US" }).then(d => {
          const studioRows = studioRowsOf(row.kind, d);
          const lead = studioRows.find(c => c.logo_path) ?? studioRows[0];
          const makers = row.kind === "movie"
            ? d.credits.crew.filter(c => c.job === "Director").map(m => m.name)
            : (d.created_by ?? []).map(m => m.name);
          saveTitle(row, { meta: {
            en: row.meta?.en,
            year: row.meta?.year || (d.release_date ?? d.first_air_date ?? "").slice(0, 4),
            genres: row.meta?.genres?.length ? row.meta.genres : d.genres.map(g => g.name),
            countries: row.meta?.countries?.length ? row.meta.countries : d.production_countries?.map(c => c.name) ?? [],
            makers: row.meta?.makers?.length ? row.meta.makers : makers,
            actors: row.meta?.actors?.length ? row.meta.actors : d.credits.cast.slice(0, 5).map(c => c.name),
            studios: studioRows.map(c => c.name),
            studioLogo: lead?.logo_path ?? null,
            runtime: row.meta?.runtime || minutesOf(row.kind, d) || undefined,
            overview: row.meta?.overview || d.overview || undefined,
          } });
        }).catch(() => { triedStudio.current.delete(key); });
      }
    });
  }, [titles, runs]);
}
