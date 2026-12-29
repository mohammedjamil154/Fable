import { useEffect, useMemo, useState } from "react";
import { t as translate } from "./i18n";
import { saveTitle, useData, type Saved } from "./store";
import { img } from "./tmdb";
import FanartImg from "./FanartImg";

/*
 * The Archive — a wooden DVD shelf.
 * Every title the user has watched, rated, favourited, put on the watchlist
 * or added to a run becomes a DVD case on the shelf. When the tracking
 * integrations arrive (Letterboxd, Trakt, …) their records will land here
 * too: this shelf is the one place where everything is kept.
 * Clicking a case pulls it out of the shelf and shows its card.
 *
 * Each spine is built from the title itself: theme colours sampled from
 * its poster, the real production studio logo (from TMDB), the vertical
 * title, and a lettering style picked per title. The poster art itself
 * only shows when a case is pulled out of the shelf.
 *
 * The title is sized in code so it always fits the spine exactly: the font
 * size is derived from the title length and the face's letter width, then
 * centred vertically on the spine. Every spine gets its own face, reading
 * direction, accent rule and colours, so no two look alike.
 */

const PER_ROW = 17;
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

// Hand-set palettes: [spine background, ink]. Used when a title has no poster
// to sample, and to sanity-check sampled colours.
const PALETTES: [string, string][] = [
  ["#111216", "#d52b27"], ["#a89d90", "#161310"], ["#1b1b26", "#d94a66"],
  ["#15110d", "#dc9a22"], ["#4a080b", "#e02a27"], ["#8d431b", "#e9b77a"],
  ["#0f1114", "#9b9690"], ["#101a28", "#d0b07e"], ["#b89f83", "#17110d"],
  ["#4a1f1f", "#d9c9b0"], ["#0f1a24", "#a8c2d8"], ["#1a1a1a", "#e0c060"],
  ["#101217", "#d8d2c8"], ["#a85d68", "#3a171d"], ["#2b3864", "#c3cbe8"],
  ["#121011", "#a9a198"], ["#8e1c22", "#e8d8cc"], ["#343b4c", "#d7d9df"],
  ["#2a1f12", "#d9b878"], ["#7c1a17", "#160c0a"],
];

const STUDIOS: Record<string, string> = {
  wb: `<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.7" d="M5 3h14l2 4-3 14H6L3 7z"/><text x="12" y="16.5" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="9.5" fill="currentColor">WB</text></svg>`,
  par: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 4l5 11h-3l-2-4-2 4H7z"/><circle cx="6" cy="6" r="1"/><circle cx="9" cy="4" r=".8"/><circle cx="15" cy="4" r=".8"/><circle cx="18" cy="6" r="1"/><text x="12" y="21" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="5.5" fill="currentColor">PARAMOUNT</text></svg>`,
  uni: `<svg viewBox="0 0 24 24"><circle cx="12" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><ellipse cx="12" cy="11" rx="2.8" ry="6.5" fill="none" stroke="currentColor" stroke-width="1"/><line x1="5.5" y1="11" x2="18.5" y2="11" stroke="currentColor" stroke-width="1"/><text x="12" y="22" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="5" fill="currentColor">UNIVERSAL</text></svg>`,
  fox: `<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.5" d="M4 18L8 6h8l4 12"/><text x="12" y="15" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="7" fill="currentColor">20th</text><text x="12" y="22" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="5" fill="currentColor">FOX</text></svg>`,
  mir: `<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M4 20V9l8 6 8-6v11"/><text x="12" y="12" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="8" fill="currentColor">M</text></svg>`,
  dis: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3l2 3 2-2 1 3 2 1v5h-2v5H7v-5H5V8l2-1 1-3 2 2z"/><text x="12" y="22" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="6" fill="currentColor">DISNEY</text></svg>`,
  neon: `<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="10" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><text x="12" y="14" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="6.5" fill="currentColor">NEON</text></svg>`,
  sony: `<svg viewBox="0 0 24 24"><circle cx="12" cy="10" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path fill="currentColor" d="M10 7h2.2c1.6 0 2.5.8 2.5 2s-.9 2-2.5 2H10zm1.2 1v2h1c.8 0 1.3-.4 1.3-1s-.5-1-1.3-1z"/><text x="12" y="21" text-anchor="middle" font-family="serif" font-weight="700" font-size="6" fill="currentColor">SONY</text></svg>`,
  search: `<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M5 16a7 7 0 0114 0"/><line x1="12" y1="5" x2="12" y2="16" stroke="currentColor" stroke-width="1.4"/><line x1="7" y1="8" x2="12" y2="16" stroke="currentColor" stroke-width="1.2"/><line x1="17" y1="8" x2="12" y2="16" stroke="currentColor" stroke-width="1.2"/><text x="12" y="22" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="5" fill="currentColor">SEARCHLIGHT</text></svg>`,
  ghib: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 13c0-3 3-5 7-5s7 2 7 5c0 2-2 4-4 4h-6c-2 0-4-2-4-4z"/><path fill="currentColor" d="M7 9l-1-5 3 3M17 9l1-5-3 3"/><text x="12" y="22" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="5.5" fill="currentColor">STUDIO GHIBLI</text></svg>`,
  mad: `<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M4 18V7l8 7 8-7v11"/><text x="12" y="11" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="6" fill="currentColor">MAD</text></svg>`,
  poly: `<svg viewBox="0 0 24 24"><circle cx="12" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path fill="none" stroke="currentColor" stroke-width="1.4" d="M6 11h12M12 5c-2 2-2 10 0 12"/></svg>`,
  nm: `<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="11" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="12" y="14" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="6.5" fill="currentColor">NM</text></svg>`,
  nl: `<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M5 5h14v13H5z"/><text x="12" y="14.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="7.5" fill="currentColor">NL</text></svg>`,
  se: `<svg viewBox="0 0 24 24"><circle cx="12" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="12" y="13.5" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="6" fill="currentColor">SE</text></svg>`,
  lion: `<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M5 17V9a7 7 0 0114 0v8"/><circle cx="12" cy="11" r="3" fill="none" stroke="currentColor" stroke-width="1.3"/><text x="12" y="22" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="5" fill="currentColor">LIONSGATE</text></svg>`,
  a24: `<svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="17" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><text x="12" y="14" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="7" letter-spacing=".5" fill="currentColor">A24</text></svg>`,
  or: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 17L12 6l6 11H6z"/><text x="12" y="15" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="5.5" fill="currentColor">OR</text></svg>`,
  orion: `<svg viewBox="0 0 24 24"><circle cx="12" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="5" r="1" fill="currentColor"/><circle cx="7" cy="7" r=".8" fill="currentColor"/><circle cx="17" cy="7" r=".8" fill="currentColor"/><text x="12" y="13.5" text-anchor="middle" font-family="serif" font-weight="700" font-size="6.5" fill="currentColor">O</text></svg>`,
};
const STUDIO_KEYS = Object.keys(STUDIOS);

function studioMark(name: string | undefined): string | null {
  const n = (name ?? "").toLowerCase();
  if (!n) return null;
  if (/warner|legendary|new line|dc films|bronha|ratpac|syncopy|team downey/.test(n)) return "wb";
  if (/paramount|skydance|nickelodeon|mtv|amblin/.test(n)) return "par";
  if (/universal|dreamworks|illumination|focus features|working title|blumhouse/.test(n)) return "uni";
  if (/20th|fox|century/.test(n)) return "fox";
  if (/miramax/.test(n)) return "mir";
  if (/disney|pixar|marvel|lucasfilm/.test(n)) return "dis";
  if (/neon/.test(n)) return "neon";
  if (/columbia|sony|screen gems|tri-star/.test(n)) return "sony";
  if (/searchlight/.test(n)) return "search";
  if (/ghibli/.test(n)) return "ghib";
  if (/madhouse/.test(n)) return "mad";
  if (/polygram|studio canal/.test(n)) return "poly";
  if (/newmarket/.test(n)) return "nm";
  if (/lionsgate/.test(n)) return "lion";
  if (/a24/.test(n)) return "a24";
  if (/orion/.test(n)) return "orion";
  if (/open road/.test(n)) return "or";
  return null;
}

const DVD_SVG = `<svg class="arch-dvd" viewBox="0 0 132 56" aria-hidden="true"><path d="M8 4 L28 4 C40 4 46 9 44 16 C42 23 34 28 20 28 L6 28 Z M15 8 L13 24 L20 24 C28 24 34 21 36 16 C37.5 11 34 8 26 8 Z M40 4 L52 4 L58 18 L64 4 L76 4 L60 37 Z M86 4 L106 4 C118 4 124 9 122 16 C120 23 112 28 98 28 L84 28 Z M93 8 L91 24 L98 24 C106 24 112 21 114 16 C115.5 11 112 8 104 8 Z M60 36 C30 36 8 39 8 43 C8 47 30 50 60 50 C90 50 112 47 112 43 C112 39 90 36 60 36 Z M60 41 C50 41 43 41.8 43 43 C43 44.2 50 45 60 45 C70 45 77 44.2 77 43 C77 41.8 70 41 60 41 Z"/></svg>`;

// cw = average advance width of a capital letter, in ems, for measuring titles.
interface Face { ff: string; fw: number; ls: number; up: boolean; it: string; dir: "v" | "vr"; cw: number; kind: "cond" | "serif" | "ital" }
const FACES: Face[] = [
  { kind: "cond", ff: "'Oswald'", fw: 300, ls: 0.05, up: true, it: "normal", dir: "v", cw: 0.52 },
  { kind: "cond", ff: "'Oswald'", fw: 600, ls: 0.07, up: true, it: "normal", dir: "vr", cw: 0.54 },
  { kind: "cond", ff: "'Bebas Neue'", fw: 400, ls: 0.09, up: true, it: "normal", dir: "v", cw: 0.48 },
  { kind: "serif", ff: "'Playfair Display'", fw: 700, ls: 0.02, up: true, it: "normal", dir: "v", cw: 0.6 },
  { kind: "ital", ff: "'Playfair Display'", fw: 600, ls: 0.02, up: false, it: "italic", dir: "vr", cw: 0.57 },
  { kind: "serif", ff: "'Cormorant Garamond'", fw: 600, ls: 0.04, up: true, it: "normal", dir: "v", cw: 0.52 },
  { kind: "cond", ff: "'Archivo'", fw: 700, ls: 0.06, up: true, it: "normal", dir: "vr", cw: 0.57 },
  { kind: "ital", ff: "'Archivo'", fw: 500, ls: 0.04, up: true, it: "italic", dir: "v", cw: 0.55 },
  { kind: "cond", ff: "'Space Grotesk'", fw: 700, ls: 0.04, up: true, it: "normal", dir: "v", cw: 0.59 },
  { kind: "cond", ff: "'Oswald'", fw: 400, ls: 0.14, up: true, it: "normal", dir: "vr", cw: 0.52 },
];

// The vertical title zone on a 300-unit spine (between logo and DVD mark).
const TITLE_ZONE = 240;

const SERIF_GENRES = /drama|history|romance|war|western|biography/i;
const COND_GENRES = /action|sci-fi|science fiction|thriller|horror|crime|adventure|animation|fantasy/i;
function facePool(genres: string[]): Face[] {
  const g = genres.join(" ");
  const cond = FACES.filter(f => f.kind === "cond");
  const serif = FACES.filter(f => f.kind === "serif");
  const ital = FACES.filter(f => f.kind === "ital");
  if (SERIF_GENRES.test(g)) return [...serif, ...serif, ...cond.slice(0, 2), ...ital];
  if (COND_GENRES.test(g)) return [...cond, ...cond, ...serif.slice(0, 1)];
  return [...cond, ...serif, ...ital];
}

function fitSize(text: string, face: Face): number {
  const len = Math.max(1, text.length);
  // Each character advances (cw + letter-spacing) ems; sizing the font so
  // the whole title spans the zone makes it as large as the spine allows
  // while always fitting exactly, whatever its length.
  const perChar = face.cw + face.ls;
  const fs = (TITLE_ZONE * 0.84) / (len * perChar);
  return Math.round(Math.min(31, Math.max(7.5, fs)) * 2) / 2;
}

type RGB = [number, number, number];
const hex = ([r, g, b]: RGB) => `#${[r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const lum = ([r, g, b]: RGB) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const satOf = ([r, g, b]: RGB) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };


const mixRgb = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// Push a sampled colour into a clear, readable spine theme: more saturation,
// lightness kept in a band where the title ink stays legible.
function themeColour(c: RGB): RGB {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  let sat = mx ? d / mx : 0;
  let lig = (mx + mn) / 2;
  if (sat > 0.12) sat = Math.min(0.88, sat * 1.45 + 0.1);
  lig = Math.min(0.55, Math.max(0.26, lig));
  const ch = Math.min(0.85, Math.max(0.08, sat));
  const k = ch * (1 - Math.abs(2 * lig - 1));
  const x = k * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lig - k / 2;
  let rr = 0, gg = 0, bb = 0;
  if (h < 60) { rr = k; gg = x; } else if (h < 120) { rr = x; gg = k; }
  else if (h < 180) { gg = k; bb = x; } else if (h < 240) { gg = x; bb = k; }
  else if (h < 300) { rr = x; bb = k; } else { rr = k; bb = x; }
  return [(rr + m) * 255, (gg + m) * 255, (bb + m) * 255];
}

interface Sampled { bg: RGB; ink: RGB; accent: RGB }

function samplePoster(src: string): Promise<Sampled | null> {
  return new Promise(resolve => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => {
      try {
        const W = 48, H = 72;
        const cv = document.createElement("canvas");
        cv.width = W; cv.height = H;
        const ctx = cv.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(im, 0, 0, W, H);
        const data = ctx.getImageData(0, 0, W, H).data;
        const px: RGB[] = [];
        for (let i = 0; i < data.length; i += 4) px.push([data[i], data[i + 1], data[i + 2]]);
        const border = px.filter((_, i) => { const x = i % W, y = (i / W) | 0; return x < 5 || x >= W - 5 || y < 6 || y >= H - 6; });
        const avg = (list: RGB[]): RGB => {
          const s = list.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0] as RGB);
          return [s[0] / list.length, s[1] / list.length, s[2] / list.length];
        };
        const darks = border.filter(c => lum(c) < 0.42);
        const lights = border.filter(c => lum(c) > 0.55);
        const vivid = px.filter(c => satOf(c) > 0.35 && lum(c) > 0.12 && lum(c) < 0.85);
        const vividAvg = vivid.length >= 24 ? avg(vivid) : null;
        // Theme colours sampled from the whole poster: the spine is a solid
        // colour taken from the film's own artwork (vivid tones mixed toward
        // its dark edge), with the title printed in the poster's light tone.
        const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        const darkAvg = darks.length >= 24 ? avg(darks) : avg(border);
        const bgRaw = vividAvg ? mix(vividAvg, darkAvg, 0.22) : darkAvg;
        const bg = themeColour(bgRaw);
        let ink = lights.length >= 24 ? avg(lights) : (lum(bg) < 0.5 ? [235, 229, 220] as RGB : [24, 20, 16] as RGB);
        // Keep the title readable on its own theme colour.
        if (lum(bg) < 0.5 && lum(ink) < 0.62) ink = mixRgb(ink, [242, 238, 230], 0.55);
        if (lum(bg) >= 0.5 && lum(ink) > 0.5) ink = mixRgb(ink, [26, 22, 18], 0.55);
        const accent = vividAvg ? themeColour(vividAvg) : ink;
        resolve({ bg, ink, accent });
      } catch { resolve(null); }
    };
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

const sampleCache = new Map<string, Promise<Sampled | null>>();
function samplePosterCached(src: string): Promise<Sampled | null> {
  let hit = sampleCache.get(src);
  if (!hit) {
    hit = samplePoster(src);
    sampleCache.set(src, hit);
  }
  return hit;
}

interface Case {
  item: Saved;
  upper: string;
  pretty: string;
  face: Face;
  fontSize: number;
  fallbackBg: string;
  fallbackInk: string;
  shade: number;
  theme: number;
  studioName: string;
  studioLogo: string | null;
  studioMarkKey: string | null;
}

const stripArticle = (t: string) => t.replace(/^(the|a|an)\s+/i, "");

type Filter = "all" | "favourites" | "watched" | "watchlist";
interface Group { key: string; label: string; cases: Case[] }

const groupHeight = (n: number) => Math.max(773, 393 * Math.max(1, Math.ceil(n / PER_ROW)) + 380);

const ICONS: Record<Filter, string> = {
  all: `<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>`,
  favourites: `<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>`,
  watched: `<path d="M4 12.5l5 5L20 6.5"/>`,
  watchlist: `<path d="M6 3.5h12V21l-6-4.2L6 21z"/>`,
};

export default function Archive() {
  const d = useData();
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sampled, setSampled] = useState<Record<string, Sampled>>({});
  const [copied, setCopied] = useState(false);
  const ar = d.language === "ar";

  const allCases = useMemo<Case[]>(() => {
    const inRuns = new Set(d.runs.flatMap(r => r.items.map(p => `${p.kind}:${p.tmdb_id}`)));
    const rows = Object.values(d.titles)
      .filter(r => r.watched_at || r.rating || r.favourite || r.watchlist || inRuns.has(`${r.kind}:${r.tmdb_id}`))
      .sort((a, b) => (b.watched_at ?? "").localeCompare(a.watched_at ?? "") || a.title.localeCompare(b.title));
    let lastFaceKey = "";
    return rows.map(r => {
      const h = hash(`${r.kind}:${r.tmdb_id}`);
      const pool = facePool(r.meta?.genres ?? []);
      let face = pool[h % pool.length];
      const faceKey = `${face.ff}|${face.fw}|${face.dir}`;
      if (faceKey === lastFaceKey) face = pool[(h + 3) % pool.length];
      lastFaceKey = `${face.ff}|${face.fw}|${face.dir}`;
      // Clean Cinematic: favourites get the thin frame, ~1 in 8 others a subtle band, the rest stay clean.
      const theme = r.favourite ? 2 : (h % 8 === 3 ? 1 : 0);
      const pal = PALETTES[h % PALETTES.length];
      const studioName = r.meta?.studios?.[0] ?? "";
      const upper = stripArticle(r.title).toUpperCase();
      return {
        item: r,
        upper,
        pretty: r.title,
        face,
        fontSize: fitSize(face.up ? upper : r.title, face),
        fallbackBg: pal[0],
        fallbackInk: pal[1],
        shade: 0.1 + ((h >> 7) % 35) / 100,
        theme,
        studioName,
        studioLogo: r.meta?.studioLogo ?? null,
        studioMarkKey: studioMark(studioName),
      };
    });
  }, [d.titles, d.runs]);

  const groups = useMemo<Group[]>(() => {
    switch (filter) {
      case "favourites": return [{ key: "favourites", label: "", cases: allCases.filter(c => c.item.favourite) }];
      case "watched": return [{ key: "watched", label: "", cases: allCases.filter(c => c.item.watched_at) }];
      case "watchlist": return [{ key: "watchlist", label: "", cases: allCases.filter(c => c.item.watchlist) }];
      default: return [{ key: "all", label: "", cases: allCases }];
    }
  }, [allCases, filter]);

  useEffect(() => {
    let live = true;
    const todo = allCases.filter(c => c.item.poster_path && !sampled[c.item.tmdb_id]);
    if (!todo.length) return;
    Promise.all(todo.map(async c => {
      const s = await samplePosterCached(img(c.item.poster_path as string, 92));
      return [c.item.tmdb_id, s] as const;
    })).then(list => {
      if (!live) return;
      setSampled(prev => {
        const next = { ...prev };
        list.forEach(([id, s]) => { if (s) next[id] = s; });
        return next;
      });
    });
    return () => { live = false; };
  }, [allCases, sampled]);

  const visible = groups.flatMap(g => g.cases);
  const selected: Case | undefined = visible.find(c => `${c.item.kind}:${c.item.tmdb_id}` === sel) ?? visible.find(c => c.item.poster_path) ?? visible[0];
  const selGroupIdx = selected ? groups.findIndex(g => g.cases.includes(selected)) : -1;
  const selRow = selected && selGroupIdx >= 0 ? Math.floor(groups[selGroupIdx].cases.indexOf(selected) / PER_ROW) : 0;
  const panelTopUnits = (selGroupIdx > 0 ? groups.slice(0, selGroupIdx).reduce((a, g) => a + groupHeight(g.cases.length), 0) + selGroupIdx * 36 : 0)
    + [389, 782, 700][Math.min(selRow, 2)];

  const watchedMinutes = allCases.filter(c => c.item.watched_at).reduce((a, c) => a + (c.item.meta?.runtime ?? 0), 0);
  const watchTime = watchedMinutes >= 60 ? translate("{hours}h", { hours: Math.round(watchedMinutes / 60) }) : `${watchedMinutes}m`;

  const shareSelected = () => {
    if (!selected) return;
    const url = `${location.origin}${location.pathname}#title/${selected.item.kind}/${selected.item.tmdb_id}`;
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 1600); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done).catch(done);
    else done();
  };

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: translate("All Films") },
    { id: "favourites", label: translate("Favorites") },
    { id: "watched", label: translate("Watched") },
    { id: "watchlist", label: translate("Watchlist") },
  ];

  const renderShelf = (g: Group, gi: number) => {
    const rows: Case[][] = [];
    for (let i = 0; i < g.cases.length; i += PER_ROW) rows.push(g.cases.slice(i, i + PER_ROW));
    const grouped = groups.length > 1;
    return (
      <div className="arch-group" key={g.key}>
        {grouped && <h3 className="arch-group-title">{g.label} <span>• {g.cases.length}</span></h3>}
        <div className="arch-shelfbox">
          <div className={"arch-shelf" + (selected && g.cases.includes(selected) ? " has-on" : "")} style={{ height: `calc(var(--u) * ${filter === "all" ? Math.max(1150, 393 * rows.length + 380) : groupHeight(g.cases.length)})` }}>
            <div className="arch-side" style={{ left: 0 }} /><div className="arch-side" style={{ right: 0 }} />
            <div className="arch-wood arch-wood-top" style={{ top: 0 }} />
            {rows.map((row, r) => (
              <div key={r}>
                <div className="arch-row" style={{ top: `calc(var(--u) * ${59 + r * 393})` }}>
                  {row.map(c => {
                    const key = `${c.item.kind}:${c.item.tmdb_id}`;
                    const on = selected && `${selected.item.kind}:${selected.item.tmdb_id}` === key;
                    const s = sampled[c.item.tmdb_id];
                    const bg = s ? hex(s.bg) : c.fallbackBg;
                    const ink = s ? hex(s.ink) : c.fallbackInk;
                    const accent = s ? hex(s.accent) : c.fallbackInk;
                    const style = {
                      "--w": 42, "--h": 300,
                      "--c": bg, "--i": ink, "--acc": accent,
                      "--f": c.fontSize,
                      "--fw": c.face.fw, "--ff": c.face.ff,
                      "--ls": c.face.ls, "--fst": c.face.it,
                      "--shade": c.shade,
                    } as React.CSSProperties;
                    const titleText = c.face.up ? c.upper : c.pretty;
                    return (
                      <button key={key} type="button" className={"arch-disc th" + c.theme + (on ? " on" : "") + (c.face.dir === "vr" ? " rev" : "")} style={style}
                        aria-label={c.pretty} aria-pressed={on}
                        onClick={() => setSel(on ? null : key)}>
                        <span className="arch-pat" aria-hidden="true" />
                      <span className="arch-logo">
                          {c.studioLogo ? (
                            <img className="arch-studio-img" src={img(c.studioLogo, 92)} alt="" loading="lazy" />
                          ) : c.studioMarkKey ? (
                            <span dangerouslySetInnerHTML={{ __html: STUDIOS[c.studioMarkKey] }} />
                          ) : null}
                        </span>
                        {c.studioName && !c.studioLogo && !c.studioMarkKey && (
                          <span className="arch-studio-name">{c.studioName}</span>
                        )}
                        <span className="arch-t">{titleText}</span>
                        <span className={`arch-rule s${c.theme % 3}`} />
                        <span className="arch-dvdwrap" dangerouslySetInnerHTML={{ __html: DVD_SVG }} />
                        <span className="arch-hinge" />
                        <span className="arch-sleeve">
                          {on ? <FanartImg kind={c.item.kind} id={c.item.tmdb_id} src={c.item.poster_path ? img(c.item.poster_path, 342) : null} /> : c.item.poster_path && <img src={img(c.item.poster_path, 342)} alt="" loading="lazy" />}
                          <span className="arch-heading">{c.upper}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className={"arch-wood" + (r === 0 ? "" : " arch-wood-low")} style={{ top: `calc(var(--u) * ${365 + r * 393})` }} />
              </div>
            ))}
            <div className="arch-wood arch-wood-low" style={{ top: `calc(var(--u) * ${365 + rows.length * 393 - 28})` }} />
          </div>
        </div>
      </div>
    );
  };

  const panelFacts = selected ? [
    selected.item.rating ? `★ ${selected.item.rating} / 10` : null,
    selected.item.meta?.year || null,
    selected.item.meta?.runtime ? translate("{count} min", { count: selected.item.meta.runtime }) : null,
  ].filter(Boolean).join("  •  ") : "";

  return (
    <section className="archive-page">
      <div className="arch-hero">
        <div className="arch-hero-title">
          {!ar && <p className="arch-kicker">{translate("THE")}</p>}
          <h1>{translate("ARCHIVE")}</h1>
          <p className="arch-sub">{translate("YOUR PERSONAL CINEMA COLLECTION")}</p>
        </div>
        <div className="arch-stats">
          <div><b>{allCases.length}</b><span>{translate("Films")}</span></div>
          <div><b>{d.runs.length}</b><span>{translate("Collections")}</span></div>
          <div><b>{watchTime}</b><span>{translate("Watch Time")}</span></div>
        </div>
      </div>

      <nav className="arch-filters" aria-label={translate("Archive")}>
        {filters.map(f => (
          <button key={f.id} type="button" className={filter === f.id ? "on" : ""} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[f.id] }} />
            {f.label}
          </button>
        ))}
      </nav>

      {!allCases.length ? (
        <>
          <div className="arch-main" dir="ltr">
            <div className="arch-groups">
              <div className="arch-shelfbox">
                <div className="arch-shelf" style={{ height: "calc(var(--u) * 1150)" }}>
                  <div className="arch-side" style={{ left: 0 }} /><div className="arch-side" style={{ right: 0 }} />
                  <div className="arch-wood arch-wood-top" style={{ top: 0 }} />
                  <div className="arch-wood" style={{ top: "calc(var(--u) * 365)" }} />
                  <div className="arch-wood arch-wood-low" style={{ top: "calc(var(--u) * 760)" }} />
                  <div className="arch-wood arch-wood-low" style={{ top: "calc(var(--u) * 1119)" }} />
                </div>
              </div>
            </div>
          </div>
          <p className="archive-empty-note">{translate("Your shelf is empty for now. Titles you watch, rate or save will take their place here — and when tracking sites connect, everything they know will be kept on this shelf too.")}</p>
          <p className="archive-empty-note"><a className="pill gold" href="#library">{translate("Browse the Library")}</a></p>
        </>
      ) : !visible.length ? (
        <p className="archive-empty-note">{translate("Nothing here yet.")}</p>
      ) : (
        <div className="arch-main" dir="ltr">
          <div className="arch-groups">
            {groups.map((g, gi) => renderShelf(g, gi))}
          </div>
          {selected && (
            <aside className="arch-panel" style={{ "--ptop": `calc(var(--mu) * ${panelTopUnits})` } as React.CSSProperties}>
              <p className="arch-panel-genres">{(selected.item.meta?.genres ?? []).slice(0, 2).map(g => translate(g).toUpperCase()).join("  •  ") || (selected.item.kind === "tv" ? translate("TV series").toUpperCase() : translate("Movie").toUpperCase())}</p>
              <h2 dir="auto">{selected.pretty}</h2>
              {panelFacts && <p className="arch-panel-facts">{panelFacts}</p>}
              <p className="arch-panel-overview" dir="auto">{selected.item.meta?.overview || translate("No synopsis available.")}</p>
              <div className="arch-panel-actions">
                <a href={`#title/${selected.item.kind}/${selected.item.tmdb_id}`}>
                  <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5l13 7.5-13 7.5z"/></svg>
                  {translate("Play Details")}
                </a>
                <button type="button" onClick={() => saveTitle(selected.item, { watchlist: !selected.item.watchlist })}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M3.8 6h.01M3.8 12h.01M3.8 18h.01"/></svg>
                  {selected.item.watchlist ? translate("In Watchlist") : translate("Add to Watchlist")}
                </button>
                <button type="button" onClick={() => saveTitle(selected.item, { favourite: !selected.item.favourite })}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill={selected.item.favourite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M12 20.5S3.5 15.6 3.5 9.6C3.5 6.9 5.5 5 8 5c1.7 0 3.2.9 4 2.2C12.8 5.9 14.3 5 16 5c2.5 0 4.5 1.9 4.5 4.6 0 6-8.5 10.9-8.5 10.9z"/></svg>
                  {selected.item.favourite ? translate("Marked as Favorite") : translate("Mark as Favorite")}
                </button>
                <button type="button" onClick={shareSelected}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3.5m0 0L8.2 7.3M12 3.5l3.8 3.8M5 12v7.5h14V12"/></svg>
                  {copied ? translate("Copied!") : translate("Share")}
                </button>
              </div>
            </aside>
          )}
        </div>
      )}

      {d.runs.length > 0 && (
        <div className="arch-collections">
          <div className="arch-collections-head">
            <h2>{translate("COLLECTIONS")}</h2>
            <a href="#profile/runs">{translate("View all")} →</a>
          </div>
          <div className="arch-collections-row">
            {d.runs.map(run => {
              const first = run.items.find(i => i.poster_path) ?? run.items[0];
              const cover = run.cover || first?.poster_path;
              return (
                <button key={run.id} type="button" className="arch-collection-card"
                  onClick={() => { location.hash = "#profile/runs"; }} aria-label={run.name}>
                  <span className="arch-collection-thumb">
                    {cover && <img src={cover.startsWith("http") ? cover : img(cover, 185)} alt="" loading="lazy" />}
                  </span>
                  <span className="arch-collection-text"><b dir="auto">{run.name}</b><small>{translate("{count} films", { count: run.items.length })}</small></span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
