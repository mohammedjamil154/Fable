import { useSyncExternalStore } from "react";
import type { Kind } from "./tmdb";

// Everything the user saves lives in this browser (localStorage). No accounts, no server.
export interface Meta { year: string; genres: string[]; countries: string[]; makers: string[]; actors: string[]; en?: boolean }
export interface Pin { kind: Kind; tmdb_id: number; title: string; poster_path: string | null }
export interface Saved extends Pin { watchlist: boolean; favourite: boolean; watched_at: string | null; rating: number | null; meta?: Meta | null }
export interface Run { id: string; name: string; items: Pin[] }
export interface Profile { name: string; bio: string; avatar: { type: "emoji" | "poster" | "photo"; value: string }; banner: string | null; top: Pin[] }
export interface Data { titles: Record<string, Saved>; episodes: Record<string, string[]>; runs: Run[]; profile: Profile; language: "en" | "ar" }

const KEY = "fable:data", ACTIVITY = "fable";
const empty = (): Data => ({ titles: {}, episodes: {}, runs: [], language: "en", profile: { name: "", bio: "", avatar: { type: "emoji", value: "🌙" }, banner: null, top: [] } });
const parse = (raw: string | null): Data => {
  try { const d = JSON.parse(raw ?? "null"); return d && typeof d === "object" ? { ...empty(), ...d, language: d.language === "ar" ? "ar" : "en", profile: { ...empty().profile, ...d.profile } } : empty(); } catch { return empty(); }
};
const read = () => { try { return parse(localStorage.getItem(KEY)); } catch { return empty(); } };

let state = read();
const subs = new Set<() => void>();
const notify = () => subs.forEach(f => f());
export const storageWorks = (() => { try { localStorage.setItem("fable:t", "1"); localStorage.removeItem("fable:t"); return true; } catch { return false; } })();

export function update(fn: (d: Data) => Data) {
  state = fn(state);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  notify();
}
addEventListener("storage", e => { if (e.key === KEY) { state = read(); notify(); } });
export const useData = () => useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => state);
export const getLanguage = () => state.language;
export const setLanguage = (language: Data["language"]) => update(d => ({ ...d, language }));

export const keyOf = (kind: Kind, id: number) => `${kind}:${id}`;
const uid = () => globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16).slice(2);

type Base = Pin & { meta?: Meta | null };
export function saveTitle(base: Base, change: Partial<Saved>) {
  update(d => {
    const k = keyOf(base.kind, base.tmdb_id);
    const cur: Saved = d.titles[k] ?? { kind: base.kind, tmdb_id: base.tmdb_id, title: base.title, poster_path: base.poster_path, watchlist: false, favourite: false, watched_at: null, rating: null };
    return { ...d, titles: { ...d.titles, [k]: { ...cur, meta: cur.meta?.en ? cur.meta : base.meta ?? cur.meta ?? null, ...change } } };
  });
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
export const deleteRun = (id: string) => update(d => ({ ...d, runs: d.runs.filter(r => r.id !== id) }));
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
export function wipe() { try { localStorage.removeItem(KEY); localStorage.removeItem(ACTIVITY); } catch { /* ignore */ } state = empty(); notify(); }
