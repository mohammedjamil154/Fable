import { useSyncExternalStore } from "react";
import type { Kind } from "./tmdb";

// User data lives in this browser (localStorage) and, when signed in, syncs to the server via src/auth.ts.
export interface Meta { year: string; genres: string[]; countries: string[]; makers: string[]; actors: string[]; en?: boolean; studios?: string[]; studioLogo?: string | null; runtime?: number; overview?: string }
export interface Pin { kind: Kind; tmdb_id: number; title: string; poster_path: string | null }
export interface Saved extends Pin { watchlist: boolean; favourite: boolean; watched_at: string | null; rating: number | null; meta?: Meta | null; artPoster?: string | null; artBackdrop?: string | null }
export interface Run { id: string; name: string; items: Pin[]; about?: string; cover?: string; preset?: string; completed_at?: string | null }
export interface WatchProgress { kind: Kind; tmdb_id: number; title: string; poster_path: string | null; position_seconds: number; source: string; season?: number; episode?: number; updated_at: string; completed_at?: string | null }
export interface Profile { name: string; bio: string; avatar: { type: "emoji" | "poster" | "photo"; value: string }; banner: string | null; top: Pin[]; goal: number }
export type Theme = "thmanyah" | "classic" | "custom";
export interface CustomTheme { bg: string; panel: string; text: string; accent: string }
export interface Data { titles: Record<string, Saved>; episodes: Record<string, string[]>; watchProgress: Record<string, WatchProgress>; runs: Run[]; profile: Profile; language: "en" | "ar"; theme?: Theme; themeSelected?: boolean; appearanceVersion?: number; customTheme?: CustomTheme; showBannerArt?: boolean; deletedRuns?: string[] }

const KEY = "fable:data", ACTIVITY = "fable";
export const APPEARANCE_VERSION = 1;
export const defaultCustomTheme: CustomTheme = { bg: "#090604", panel: "#130e0a", text: "#f1e2cf", accent: "#d6a564" };
const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
export function normalizeCustomTheme(v: unknown): CustomTheme {
  const c = (v ?? {}) as Partial<CustomTheme>;
  return { bg: isHex(c.bg) ? c.bg : defaultCustomTheme.bg, panel: isHex(c.panel) ? c.panel : defaultCustomTheme.panel, text: isHex(c.text) ? c.text : defaultCustomTheme.text, accent: isHex(c.accent) ? c.accent : defaultCustomTheme.accent };
}
const empty = (): Data => ({ titles: {}, episodes: {}, watchProgress: {}, runs: [], deletedRuns: [], language: "en", theme: "classic", themeSelected: false, appearanceVersion: APPEARANCE_VERSION, customTheme: { ...defaultCustomTheme }, showBannerArt: true, profile: { name: "", bio: "", avatar: { type: "emoji", value: "🌙" }, banner: null, top: [], goal: 20 } });
function normalizeWatchProgress(value: unknown): Record<string, WatchProgress> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, WatchProgress> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const item = raw as Partial<WatchProgress>;
    const id = Number(item.tmdb_id), seconds = Number(item.position_seconds);
    if ((item.kind !== "movie" && item.kind !== "tv") || !Number.isSafeInteger(id) || id < 1 || !Number.isFinite(seconds) || seconds < 0 || typeof item.updated_at !== "string") continue;
    result[key] = { kind: item.kind, tmdb_id: id, title: typeof item.title === "string" ? item.title : "", poster_path: typeof item.poster_path === "string" ? item.poster_path : null, position_seconds: Math.floor(seconds), source: typeof item.source === "string" ? item.source : "", season: Number.isSafeInteger(item.season) && Number(item.season) > 0 ? Number(item.season) : undefined, episode: Number.isSafeInteger(item.episode) && Number(item.episode) > 0 ? Number(item.episode) : undefined, updated_at: item.updated_at, completed_at: typeof item.completed_at === "string" ? item.completed_at : null };
  }
  return result;
}
const parse = (raw: string | null): Data => {
  try {
    const d = JSON.parse(raw ?? "null");
    if (!d || typeof d !== "object") return empty();
    const theme: Theme = d.theme === "custom" ? "custom" : d.theme === "classic" ? "classic" : d.theme === "thmanyah" && d.appearanceVersion === APPEARANCE_VERSION ? "thmanyah" : "classic";
    return {
      ...empty(), ...d,
      deletedRuns: Array.isArray(d.deletedRuns) ? d.deletedRuns.filter((x: unknown) => typeof x === "string") : [],
      watchProgress: normalizeWatchProgress(d.watchProgress),
      language: d.language === "ar" ? "ar" : "en",
      theme,
      themeSelected: d.themeSelected === true,
      appearanceVersion: APPEARANCE_VERSION,
      customTheme: normalizeCustomTheme(d.customTheme),
      showBannerArt: d.showBannerArt !== false,
      profile: { ...empty().profile, ...d.profile },
    };
  } catch { return empty(); }
};
const read = () => { try { return parse(localStorage.getItem(KEY)); } catch { return empty(); } };

let state = read();
const subs = new Set<() => void>();
const notify = () => subs.forEach(f => f());
export const storageWorks = (() => { try { localStorage.setItem("fable:t", "1"); localStorage.removeItem("fable:t"); return true; } catch { return false; } })();

let syncListener: (() => void) | null = null;
// The auth layer registers here so signed-in data also syncs to the server.
export function registerSync(fn: (() => void) | null) { syncListener = fn; }

export function update(fn: (d: Data) => Data) {
  state = fn(state);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  notify();
  syncListener?.();
}
addEventListener("storage", e => { if (e.key === KEY) { state = read(); notify(); } });
export const useData = () => useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => state);
export const getRuns = (): Run[] => state.runs;
export const getLanguage = () => state.language;
export const setLanguage = (language: Data["language"]) => update(d => ({ ...d, language }));
export const getTheme = (): Theme => state.theme ?? "classic";
export const setTheme = (theme: Theme) => update(d => ({ ...d, theme, themeSelected: true, appearanceVersion: APPEARANCE_VERSION }));
export const getCustomTheme = (): CustomTheme => normalizeCustomTheme(state.customTheme);
export const setCustomTheme = (customTheme: CustomTheme) => update(d => ({ ...d, theme: "custom", themeSelected: true, appearanceVersion: APPEARANCE_VERSION, customTheme: normalizeCustomTheme(customTheme) }));
export const getShowBannerArt = (): boolean => state.showBannerArt !== false;
export const setShowBannerArt = (showBannerArt: boolean) => update(d => ({ ...d, showBannerArt }));

// Persist a user-selected Fanart/TMDB poster or backdrop with the title.
export function setTitleArt(kind: Kind, tmdb_id: number, change: { artPoster?: string | null; artBackdrop?: string | null }) {
  update(d => {
    const k = keyOf(kind, tmdb_id);
    const cur = d.titles[k];
    if (!cur) return d;
    return { ...d, titles: { ...d.titles, [k]: { ...cur, ...change } } };
  });
}

export const keyOf = (kind: Kind, id: number) => `${kind}:${id}`;
const uid = () => globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16).slice(2);

type Base = Pin & { meta?: Meta | null };
export function saveTitle(base: Base, change: Partial<Saved>) {
  update(d => {
    const k = keyOf(base.kind, base.tmdb_id);
    const cur: Saved = d.titles[k] ?? { kind: base.kind, tmdb_id: base.tmdb_id, title: base.title, poster_path: base.poster_path, watchlist: false, favourite: false, watched_at: null, rating: null };
    const meta = cur.meta?.en
      ? { ...cur.meta, studios: cur.meta.studios?.length ? cur.meta.studios : base.meta?.studios, studioLogo: cur.meta.studioLogo ?? base.meta?.studioLogo ?? null, runtime: cur.meta.runtime ?? base.meta?.runtime, overview: cur.meta.overview ?? base.meta?.overview }
      : base.meta ?? cur.meta ?? null;
    return { ...d, titles: { ...d.titles, [k]: { ...cur, meta, ...change } } };
  });
}

export function setWatchProgress(progress: WatchProgress) {
  const key = keyOf(progress.kind, progress.tmdb_id);
  update(d => ({ ...d, watchProgress: { ...d.watchProgress, [key]: { ...progress, position_seconds: Math.max(0, Math.floor(progress.position_seconds)) } } }));
}

export function markEpisodes(tmdbId: number, keys: string[], on: boolean) {
  update(d => {
    const cur = new Set(d.episodes[tmdbId] ?? []);
    keys.forEach(k => on ? cur.add(k) : cur.delete(k));
    return { ...d, episodes: { ...d.episodes, [tmdbId]: [...cur] } };
  });
}

const same = (a: Pin, b: Pin) => a.kind === b.kind && a.tmdb_id === b.tmdb_id;
export function addRun(name: string): string {
  const id = uid();
  update(d => ({ ...d, runs: [...d.runs, { id, name: name.slice(0, 80), items: [] }] }));
  return id;
}
export const renameRun = (id: string, name: string) => update(d => ({ ...d, runs: d.runs.map(r => r.id === id ? { ...r, name: name.slice(0, 80) } : r) }));
export const updateRun = (id: string, change: Partial<Pick<Run, "about" | "cover">>) => update(d => ({ ...d, runs: d.runs.map(r => r.id === id ? { ...r, ...change } : r) }));
export const deleteRun = (id: string) => update(d => ({ ...d, runs: d.runs.filter(r => r.id !== id), deletedRuns: [...new Set([...(d.deletedRuns ?? []), id])] }));
// Create a run already filled (ready-made lists), optionally remembering which preset made it.
export function addRunWithItems(name: string, items: Pin[], preset?: string, about?: string): string {
  const id = uid();
  update(d => ({ ...d, runs: [...d.runs, { id, name: name.slice(0, 80), about, preset, items: items.map(p => ({ kind: p.kind, tmdb_id: p.tmdb_id, title: p.title, poster_path: p.poster_path })) }] }));
  return id;
}
// Undo helpers: restore a run's exact item order, bring a deleted run back, patch one item (poster backfill).
export const setRunItems = (id: string, items: Pin[]) => update(d => ({ ...d, runs: d.runs.map(r => r.id === id ? { ...r, items } : r) }));
export const restoreRun = (run: Run, index: number) => update(d => { const runs = [...d.runs]; runs.splice(Math.min(Math.max(index, 0), runs.length), 0, run); return { ...d, runs, deletedRuns: (d.deletedRuns ?? []).filter(x => x !== run.id) }; });
export const patchRunItem = (id: string, p: Pin, change: Partial<Pin>) => update(d => ({ ...d, runs: d.runs.map(r => r.id !== id ? r : { ...r, items: r.items.map(i => same(i, p) ? { ...i, ...change } : i) }) }));
export const markRunComplete = (id: string, at: string | null) => update(d => ({ ...d, runs: d.runs.map(r => r.id === id ? { ...r, completed_at: at } : r) }));
export const addToRun = (id: string, p: Pin) => update(d => ({ ...d, runs: d.runs.map(r => r.id !== id || r.items.some(i => same(i, p)) ? r : { ...r, items: [...r.items, { kind: p.kind, tmdb_id: p.tmdb_id, title: p.title, poster_path: p.poster_path }] }) }));
export const removeFromRun = (id: string, p: Pin) => update(d => ({ ...d, runs: d.runs.map(r => r.id === id ? { ...r, items: r.items.filter(i => !same(i, p)) } : r) }));
export function moveInRun(id: string, from: number, to: number) {
  update(d => ({ ...d, runs: d.runs.map(r => {
    if (r.id !== id || to < 0 || to >= r.items.length) return r;
    const items = [...r.items]; const [x] = items.splice(from, 1); items.splice(to, 0, x);
    return { ...r, items };
  }) }));
}
export const setProfile = (p: Partial<Profile>) => update(d => ({ ...d, profile: { ...d.profile, ...p } }));

// Backup: one JSON file holding everything, including Activities progress.
export function exportAll() {
  let activity: unknown = null;
  try { activity = JSON.parse(localStorage.getItem(ACTIVITY) ?? "null"); } catch { /* ignore */ }
  return JSON.stringify({ app: "fable", version: 1, data: state, activity }, null, 2);
}
export function importAll(text: string): string | null {
  try {
    const f = JSON.parse(text);
    if (f?.app !== "fable" || typeof f.data !== "object" || f.data === null) return "That doesn’t look like a FABLE backup file.";
    const d = parse(JSON.stringify(f.data));
    const obj = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
    if (!obj(d.titles) || !Object.values(d.titles).every(obj) || !obj(d.episodes) || !Object.values(d.episodes).every(Array.isArray) || !Array.isArray(d.runs) || !d.runs.every(r => obj(r) && Array.isArray(r.items)) || !Array.isArray(d.profile.top) || !obj(d.profile.avatar)) return "That doesn’t look like a FABLE backup file.";
    localStorage.setItem(KEY, JSON.stringify(d));
    if (f.activity && typeof f.activity === "object") localStorage.setItem(ACTIVITY, JSON.stringify(f.activity));
    return null;
  } catch { return "Couldn’t read that file."; }
}
export function wipe() { try { localStorage.removeItem(KEY); localStorage.removeItem(ACTIVITY); } catch { /* ignore */ } state = empty(); notify(); syncListener?.(); }
export const getData = (): Data => state;
// Replace everything (used when signing in and pulling the server copy down).
export function replaceData(d: Data) {
  state = parse(JSON.stringify(d));
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  notify();
  syncListener?.();
}
export function getActivity(): unknown { try { return JSON.parse(localStorage.getItem(ACTIVITY) ?? "null"); } catch { return null; } }
export function setActivity(v: unknown) {
  try { if (v == null) localStorage.removeItem(ACTIVITY); else localStorage.setItem(ACTIVITY, JSON.stringify(v)); } catch { /* ignore */ }
  dispatchEvent(new Event("fable-activity-changed"));
}
