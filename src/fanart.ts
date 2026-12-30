import { useEffect, useState } from "react";
import { tmdb, type Kind } from "./tmdb";

// Fanart.tv artwork, fetched through the server-only /api/fanart proxy.
// TMDB remains primary for metadata and default artwork; Fanart supplies a
// fallback when TMDB art is missing or a user-selected alternative.
export interface FanartArt {
  poster: string | null;
  posters?: string[];
  backdrop: string | null;
  backdrops?: string[];
  logo: string | null;
  clearart: string | null;
  banner: string | null;
  disc: string | null;
  thumb: string | null;
}

const memory = new Map<string, Promise<FanartArt | null>>();
const browserKey = (kind: Kind, id: number) => `fable:fanart:${kind}:${id}`;
// Fanart artwork itself is static per title, so it is cached persistently
// (localStorage, 30 days) instead of sessionStorage: after the first load
// every later visit is instant. Each fetch also carries a per-title
// cache-busting version so a deployed update takes effect immediately.
const DAY = 24 * 60 * 60 * 1000;
const CACHE_DAYS = 30;
const FANART_VERSION = "v3";

function readStored(kind: Kind, id: number): FanartArt | null | undefined {
  try {
    const raw = localStorage.getItem(browserKey(kind, id));
    if (!raw) return undefined;
    const entry = JSON.parse(raw) as { expires: number; v?: string; data: FanartArt };
    if (entry.v !== FANART_VERSION) { localStorage.removeItem(browserKey(kind, id)); return undefined; }
    if (entry.expires > Date.now()) return entry.data;
    localStorage.removeItem(browserKey(kind, id));
  } catch { /* storage is optional */ }
  return undefined;
}

function writeStored(kind: Kind, id: number, data: FanartArt) {
  try { localStorage.setItem(browserKey(kind, id), JSON.stringify({ expires: Date.now() + CACHE_DAYS * DAY, v: FANART_VERSION, data })); } catch { /* storage is optional */ }
}


export function fetchFanart(kind: Kind, id: number): Promise<FanartArt | null> {
  if (!id || !Number.isFinite(id)) return Promise.resolve(null);
  const key = `${kind}:${id}`;
  let hit = memory.get(key);
  if (!hit) {
    const stored = readStored(kind, id);
    // One combined server round trip: the proxy fetches TMDB detail +
    // external ids + Fanart artwork in parallel and returns the art inline
    // (with_art=1). Previously this chained TMDB -> Fanart -> image download
    // sequentially, and trimLogoUrl re-downloaded the logo a second time to
    // crop it on a canvas; the logo is now used as-is.
    const load = async (): Promise<FanartArt | null> => {
      try {
        const detail = await tmdb<{ fanart?: FanartArt }>(`${kind}/${id}`, { with_art: "1" });
        const data = detail.fanart;
        return data && (data.poster || data.backdrop || data.logo || data.disc) ? data : null;
      } catch { return null; }
    };
    hit = stored
      ? Promise.resolve(stored.poster || stored.backdrop || stored.logo ? stored : null)
      : load()
          .then((data: FanartArt | null) => {
            if (data) writeStored(kind, id, data);
            return data;
          })
          .catch(() => null);
    hit.catch(() => memory.delete(key));
    memory.set(key, hit);
  }
  return hit;
}

export function useFanart(kind: Kind, id: number): FanartArt | null {
  const [art, setArt] = useState<FanartArt | null>(null);
  useEffect(() => {
    let live = true;
    setArt(null);
    if (!id) return;
    fetchFanart(kind, id).then(a => { if (live) setArt(a); });
    return () => { live = false; };
  }, [kind, id]);
  return art;
}
