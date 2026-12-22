import { useEffect, useRef } from "react";
import { saveTitle, useData } from "./store";
import { tmdb, type Detail } from "./tmdb";

// Stats need full details in one language, however the title was marked as watched.
export function useMetaBackfill() {
  const { titles } = useData();
  const tried = useRef(new Set<string>());
  useEffect(() => {
    Object.entries(titles).forEach(([key, row]) => {
      if (!row.watched_at || row.meta?.en || tried.current.has(key)) return;
      tried.current.add(key);
      tmdb<Detail & { production_countries?: { name: string }[] }>(`${row.kind}/${row.tmdb_id}`, { append_to_response: "credits", language: "en-US" }).then(d => {
        const makers = row.kind === "movie" ? d.credits.crew.filter(c => c.job === "Director") : d.created_by ?? [];
        saveTitle(row, { meta: { en: true, year: (d.release_date ?? d.first_air_date ?? "").slice(0, 4), genres: d.genres.map(g => g.name), countries: d.production_countries?.map(c => c.name) ?? [], makers: makers.map(m => m.name), actors: d.credits.cast.slice(0, 5).map(c => c.name) } });
      }).catch(() => { /* retried on the next visit */ });
    });
  }, [titles]);
}
