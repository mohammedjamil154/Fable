import { t as translate } from "./i18n";
import { useState } from "react";
import { img, titleName, useTmdb, type Kind, type Page, type Title } from "./tmdb";
import type { Pin } from "./store";

export interface Found { kind: Kind; t: Title }
export const pinOf = ({ kind, t }: Found): Pin => ({ kind, tmdb_id: t.id, title: titleName(t), poster_path: t.poster_path });

// Search box that finds movies and TV shows and hands the chosen one back.
export function TitlePicker({ onPick, label = "Search for a film or show" }: { onPick: (f: Found) => void; label?: string }) {
  const [q, setQ] = useState("");
  const [go, setGo] = useState("");
  const m = useTmdb<Page>(go ? "search/movie" : null, { query: go });
  const v = useTmdb<Page>(go ? "search/tv" : null, { query: go });
  const found: Found[] = [...(m.data?.results ?? []).slice(0, 5).map(t => ({ kind: "movie" as Kind, t })), ...(v.data?.results ?? []).slice(0, 5).map(t => ({ kind: "tv" as Kind, t }))];
  const error = m.error ?? v.error;
  return (<div className="picker">
    <form className="filters" onSubmit={e => { e.preventDefault(); setGo(q.trim()); }}>
      <input type="search" value={q} placeholder={translate(label)} aria-label={translate(label)} onChange={e => { setQ(e.target.value); if (!e.target.value) setGo(""); }} />
      <button className="pill">{translate("Search")}</button>
    </form>
    {go && error && <p role="alert">{translate(error)}</p>}
    {go && !error && (!m.data || !v.data) && <p role="status">{translate("Searching…")}</p>}
    {go && m.data && v.data && !found.length && <p className="muted">{translate("Nothing found. Try another spelling.")}</p>}
    <ul className="found">{found.map(({ kind, t }) => <li key={kind + t.id}>
      <button type="button" onClick={() => onPick({ kind, t })}>
        <span className="art thumb">{t.poster_path && <img src={img(t.poster_path, 92)} alt="" />}</span>
        <span><bdi>{titleName(t)}</bdi> <span className="muted">{(t.release_date ?? t.first_air_date ?? "").slice(0, 4)} {kind === "tv" ? translate("TV") : translate("Film")}</span></span>
      </button></li>)}</ul>
  </div>);
}

// A moon that fills as a run is completed, echoing the FABLE logo.
export function Moon({ value, max, size = 44 }: { value: number; max: number; size?: number }) {
  const p = max ? Math.min(1, value / max) : 0;
  const rx = Math.abs(1 - 2 * p) * 19;
  return (<svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={translate("{count} of {total} watched", { count: value, total: max })}>
    <circle cx="20" cy="20" r="19" fill="#14100d" stroke="var(--line)" />
    {p >= 1 ? <circle cx="20" cy="20" r="19" fill="var(--gold)" /> : p > 0 && <path d={`M20 1A19 19 0 0 1 20 39A${rx} 19 0 0 ${p < 0.5 ? 0 : 1} 20 1Z`} fill="var(--gold)" />}
  </svg>);
}
