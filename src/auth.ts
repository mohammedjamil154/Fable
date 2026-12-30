import { getActivity, getData, registerSync, replaceData, setActivity, type Data } from "./store";
import { APPEARANCE_VERSION, normalizeCustomTheme } from "./store";

// Accounts: sign in with email + password and the whole library (titles, runs,
// profile, activities) syncs to the server, so it survives reinstalls and new
// devices. Guests keep everything in this browser only.

export interface SessionUser { id: string; email: string; name: string }
interface Session { token: string; user: SessionUser }

const SESSION_KEY = "fable:session";
const GUEST_KEY = "fable:guest";
const ACTIVITY_EVENT = "fable-activity-changed";

export class AuthError extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}

const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
export const subscribeSession = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb); }; };

export function getStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && typeof s.token === "string" && s.user && typeof s.user.email === "string" ? s as Session : null;
  } catch { return null; }
}
const guestChosen = () => { try { return localStorage.getItem(GUEST_KEY) === "1"; } catch { return false; } };
export const getSessionKey = (): string => {
  const s = getStoredSession();
  return s ? "user:" + s.user.id : guestChosen() ? "guest" : "none";
};

function storeSession(token: string, user: SessionUser) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
    localStorage.removeItem(GUEST_KEY);
  } catch { /* storage blocked: session just won’t persist */ }
}
function clearSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
}

// ---- server calls -----------------------------------------------------------

async function apiJson(path: string, init: RequestInit = {}): Promise<any> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...((init.headers as Record<string, string>) ?? {}) },
    });
  } catch { throw new AuthError("network"); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new AuthError(typeof body?.error === "string" ? body.error : "server_error");
  return body;
}
const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });

// ---- merging local + server data -------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isDefaultAvatar = (a: Data["profile"]["avatar"]) => a.type === "emoji" && a.value === "🌙";

function mergeData(local: Data, remoteRaw: unknown): Data {
  if (!isObj(remoteRaw) || !isObj(remoteRaw.titles) || !isObj(remoteRaw.episodes) || !Array.isArray(remoteRaw.runs) || !isObj(remoteRaw.profile)) return local;
  const remote = remoteRaw as unknown as Data;
  const titles: Data["titles"] = { ...local.titles };
  for (const [k, rem] of Object.entries(remote.titles)) {
    const cur = titles[k];
    if (!cur) { titles[k] = rem; continue; }
    const watched = [cur.watched_at, rem.watched_at].filter(Boolean).sort().pop() ?? null;
    titles[k] = {
      ...cur,
      title: rem.title || cur.title,
      poster_path: rem.poster_path ?? cur.poster_path,
      artPoster: cur.artPoster !== undefined ? cur.artPoster : rem.artPoster,
      artBackdrop: cur.artBackdrop !== undefined ? cur.artBackdrop : rem.artBackdrop,
      watchlist: cur.watchlist || rem.watchlist,
      favourite: cur.favourite || rem.favourite,
      watched_at: watched,
      rating: rem.rating ?? cur.rating,
      meta: rem.meta?.en ? rem.meta : cur.meta?.en ? cur.meta : rem.meta ?? cur.meta,
    };
  }
  const episodes: Data["episodes"] = { ...local.episodes };
  for (const [k, list] of Object.entries(remote.episodes)) episodes[k] = [...new Set([...(episodes[k] ?? []), ...list])];
  const watchProgress: Data["watchProgress"] = { ...(local.watchProgress ?? {}) };
  for (const [k, progress] of Object.entries(remote.watchProgress ?? {})) {
    const current = watchProgress[k];
    if (!current || progress.updated_at >= current.updated_at) watchProgress[k] = progress;
  }
  const deletedRuns = [...new Set([...(local.deletedRuns ?? []), ...(remote.deletedRuns ?? [])])];
  const runsById = new Map(local.runs.filter(r => !deletedRuns.includes(r.id)).map(r => [r.id, r]));
  for (const rem of remote.runs) {
    if (deletedRuns.includes(rem.id)) continue;
    const cur = runsById.get(rem.id);
    if (!cur) { runsById.set(rem.id, rem); continue; }
    const winner = rem.items.length >= cur.items.length ? rem : cur;
    runsById.set(rem.id, {
      ...winner,
      about: winner.about ?? cur.about,
      cover: winner.cover ?? cur.cover,
      completed_at: winner.completed_at ?? cur.completed_at,
    });
  }
  const lp = local.profile, rp = remote.profile;
  const theme: Data["theme"] = local.theme === "custom" || remote.theme === "custom" ? "custom"
    : remote.appearanceVersion === APPEARANCE_VERSION || remote.themeSelected === true ? remote.theme ?? "classic"
    : local.appearanceVersion === APPEARANCE_VERSION || local.themeSelected === true ? local.theme ?? "classic"
    : "classic";
  return {
    titles,
    episodes,
    watchProgress,
    runs: [...runsById.values()],
    deletedRuns,
    language: local.language,
    theme,
    themeSelected: theme !== "classic" || local.themeSelected === true || remote.themeSelected === true,
    appearanceVersion: APPEARANCE_VERSION,
    customTheme: normalizeCustomTheme(local.theme === "custom" ? local.customTheme : remote.theme === "custom" ? remote.customTheme : local.customTheme ?? remote.customTheme),
    showBannerArt: local.showBannerArt !== false && remote.showBannerArt !== false,
    profile: {
      name: rp.name || lp.name,
      bio: rp.bio || lp.bio,
      avatar: isDefaultAvatar(rp.avatar) && !isDefaultAvatar(lp.avatar) ? lp.avatar : rp.avatar,
      banner: rp.banner || lp.banner,
      top: rp.top?.length ? rp.top : lp.top,
      goal: rp.goal && rp.goal !== 20 ? rp.goal : lp.goal || rp.goal || 20,
    },
  };
}

interface ActivityState { seen: string[]; liked: { id: number; kind: string; name: string }[]; swipes: number; battles: string[]; best: number; done: number[] }
const blankActivity = (): ActivityState => ({ seen: [], liked: [], swipes: 0, battles: [], best: 0, done: [] });
function asActivity(v: unknown): ActivityState {
  if (!isObj(v)) return blankActivity();
  const strList = (x: unknown) => Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : [];
  return {
    seen: strList(v.seen),
    liked: Array.isArray(v.liked) ? v.liked.filter(isObj).map(x => ({ id: Number(x.id) || 0, kind: String(x.kind ?? "movie"), name: String(x.name ?? "") })) : [],
    swipes: typeof v.swipes === "number" ? v.swipes : 0,
    battles: strList(v.battles),
    best: typeof v.best === "number" ? v.best : 0,
    done: Array.isArray(v.done) ? v.done.filter((y): y is number => typeof y === "number") : [],
  };
}
function mergeActivity(a: unknown, b: unknown): ActivityState {
  const x = asActivity(a), y = asActivity(b);
  const likedByKey = new Map<string, ActivityState["liked"][number]>();
  for (const l of [...x.liked, ...y.liked]) likedByKey.set(`${l.kind}:${l.id}`, l);
  return {
    seen: [...new Set([...x.seen, ...y.seen])],
    liked: [...likedByKey.values()],
    swipes: Math.max(x.swipes, y.swipes),
    battles: [...new Set([...x.battles, ...y.battles])],
    best: Math.max(x.best, y.best),
    done: [...new Set([...x.done, ...y.done])],
  };
}

function applyRemote(data: unknown, activity: unknown) {
  replaceData(mergeData(getData(), data));
  setActivity(mergeActivity(getActivity(), activity));
}

// ---- sync status (shown in the header) --------------------------------------
export type SyncState = "idle" | "saving" | "saved" | "error" | "offline";
let syncState: SyncState = "idle";
const syncSubs = new Set<() => void>();
export const subscribeSync = (cb: () => void) => { syncSubs.add(cb); return () => { syncSubs.delete(cb); }; };
export const getSyncState = (): SyncState => syncState;
function setSyncState(v: SyncState) { if (syncState !== v) { syncState = v; syncSubs.forEach(f => f()); } }

// ---- sync -------------------------------------------------------------------

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let pushing = false;

async function pushNow() {
  const session = getStoredSession();
  if (!session || pushing) return;
  pushing = true;
  setSyncState("saving");
  try {
    await apiJson("/api/auth/data", {
      method: "PUT",
      headers: authHeader(session.token),
      body: JSON.stringify({ data: getData(), activity: getActivity() }),
    });
    setSyncState("saved");
  } catch (e) {
    if (e instanceof AuthError && e.code === "unauthorized") { clearSession(); emit(); setSyncState("idle"); }
    else if (e instanceof AuthError && e.code === "network") setSyncState("offline");
    else setSyncState("error");
    // Offline or server hiccup: the next change (or reconnect) retries.
  } finally { pushing = false; }
}
function scheduleSync() {
  if (!getStoredSession()) return;
  setSyncState("saving");
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { void pushNow(); }, 700);
}

let restoreStarted = false;
export async function restoreSession() {
  if (restoreStarted) return;
  const session = getStoredSession();
  if (!session) return;
  restoreStarted = true;
  try {
    const res = await apiJson("/api/auth/me", { headers: authHeader(session.token) });
    applyRemote(res.data, res.activity);
  } catch (e) {
    if (e instanceof AuthError && e.code === "unauthorized") { clearSession(); emit(); }
  }
}

// Register sync hooks once (app module scope).
if (typeof window !== "undefined") {
  registerSync(scheduleSync);
  addEventListener(ACTIVITY_EVENT, scheduleSync);
  addEventListener("online", () => { void pushNow(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) void pushNow(); });
}

// ---- public actions ---------------------------------------------------------

export async function login(email: string, password: string): Promise<SessionUser> {
  const res = await apiJson("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  storeSession(res.token, res.user);
  applyRemote(res.data, res.activity);
  emit();
  return res.user;
}

export async function register(name: string, email: string, password: string): Promise<SessionUser> {
  const res = await apiJson("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password, data: getData(), activity: getActivity() }),
  });
  storeSession(res.token, res.user);
  applyRemote(res.data, res.activity);
  emit();
  return res.user;
}

export function continueAsGuest() {
  try { localStorage.setItem(GUEST_KEY, "1"); } catch { /* ignore */ }
  emit();
}

export async function logout() {
  const session = getStoredSession();
  clearSession();
  try { localStorage.removeItem(GUEST_KEY); } catch { /* ignore */ }
  emit();
  if (session) {
    try { await apiJson("/api/auth/logout", { method: "POST", headers: authHeader(session.token) }); } catch { /* already signed out locally */ }
  }
}
