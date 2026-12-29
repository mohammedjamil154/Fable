import { useEffect, useState } from "react";
import { getLanguage } from "./store";
export type Kind = "movie" | "tv";
export interface Title { id: number; title?: string; name?: string; original_title?: string; original_name?: string; poster_path: string | null; backdrop_path?: string | null; original_language?: string; vote_average: number; vote_count: number; release_date?: string; first_air_date?: string; overview: string }
export interface Page { results: Title[]; total_pages: number; total_results: number }
export interface Detail extends Title {
  genres: { id: number; name: string }[]; runtime?: number; episode_run_time?: number[]; number_of_seasons?: number; number_of_episodes?: number;
  created_by?: { id?: number; name: string }[];
  production_companies?: { id: number; name: string; logo_path?: string | null }[];
  networks?: { id: number; name: string; logo_path?: string | null }[];
  credits: { cast: { id: number; name: string; character: string }[]; crew: { id: number; name: string; job: string }[] };
  videos: { results: { key: string; site: string; type: string }[] };
  similar: Page;
}
export const img = (p: string, w = 342) => `https://image.tmdb.org/t/p/w${w}${p}`;

// The name shown for a title. In the Arabic UI the localized (Arabic) name
// is hard to recognize, so titles are shown by their original name instead
// (English for most films and shows). Posters and overviews still come from
// the Arabic-localized request, so they are unchanged. In the English UI
// the localized name is used as before.
export const titleName = (t: Title): string =>
  getLanguage() === "ar"
    ? (t.original_title ?? t.original_name ?? t.title ?? t.name ?? "")
    : (t.title ?? t.name ?? "");

const cache = new Map<string, Promise<unknown>>();
const browserTtl = 5 * 60 * 1000;
const browserKey = (url: string) => `fable:tmdb:${url}`;
function readBrowserCache<T>(url: string): T | undefined {
  try {
    const raw = sessionStorage.getItem(browserKey(url));
    if (!raw) return;
    const entry = JSON.parse(raw) as { expires: number; data: T };
    if (entry.expires > Date.now()) return entry.data;
    sessionStorage.removeItem(browserKey(url));
  } catch { /* storage is optional */ }
  return;
}
function writeBrowserCache(url: string, data: unknown) {
  try { sessionStorage.setItem(browserKey(url), JSON.stringify({ expires: Date.now() + browserTtl, data })); } catch { /* storage is optional */ }
}

export function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = `/api/tmdb?${new URLSearchParams({ path, ...params })}`;
  let hit = cache.get(url);
  if (!hit) {
    const stored = readBrowserCache<T>(url);
    hit = stored !== undefined ? Promise.resolve(stored) : fetch(url)
      .then(r => { if (!r.ok) throw new Error("Couldn’t load titles. Try again shortly."); return r.json(); })
      .then(data => { writeBrowserCache(url, data); return data; });
    hit.catch(() => cache.delete(url));
    cache.set(url, hit);
  }
  return hit as Promise<T>;
}

export function useTmdb<T>(path: string | null, params: Record<string, string> = {}) {
  const [state, set] = useState<{ data?: T; error?: string }>({});
  const requestParams = { ...params, language: params.language ?? (getLanguage() === "ar" ? "ar-SA" : "en-US") };
  const key = (path ?? "") + JSON.stringify(requestParams);
  useEffect(() => {
    let live = true;
    set({});
    if (!path) return;
    tmdb<T>(path, requestParams).then(data => live && set({ data }), (e: Error) => live && set({ error: e.message }));
    return () => { live = false; };
  }, [key]);
  return state;
}
