import type { Pin } from "./store";

// Ready-made runs the user can add with one tap. Only TMDB ids are stored here;
// titles and posters are fetched fresh from TMDB, so the run always shows the
// wording and artwork for the current language and never goes stale.
export interface Preset { id: string; name: string; about: string; cover: string; ids: number[] }

const film = (tmdb_id: number, title: string, poster_path: string | null = null): Pin => ({ kind: "movie", tmdb_id, title, poster_path });

export const PRESETS: Preset[] = [
  {
    id: "nolan",
    name: "Christopher Nolan",
    about: "Every feature film, in release order — from Memento to Oppenheimer.",
    cover: "/art/run-city.webp",
    ids: [55, 320, 272, 1124, 155, 157336, 374720, 577922, 872585],
  },
  {
    id: "nineties",
    name: "Best of the 90s",
    about: "The decade-defining classics: crime, sci-fi, and one very big ship.",
    cover: "/art/run-road.webp",
    ids: [680, 278, 13, 550, 603, 280, 197, 597],
  },
  {
    id: "oscar",
    name: "Best Picture Winners",
    about: "Recent Oscar Best Picture winners, newest first.",
    cover: "/art/run-moon.webp",
    ids: [872585, 776503, 490132, 496243],
  },
  {
    id: "lotr",
    name: "The Lord of the Rings",
    about: "Peter Jackson's trilogy in order — extended journeys, one sitting each.",
    cover: "/art/run-moon.webp",
    ids: [120, 121, 122],
  },
];

// Fallback wording used until TMDB answers (and if it is unreachable). The
// picker replaces these with the live TMDB title/poster as soon as it loads.
const SEED_TITLES: Record<number, string> = {
  55: "Memento", 320: "Insomnia", 272: "Batman Begins", 1124: "The Prestige",
  155: "The Dark Knight", 157336: "Interstellar", 374720: "Dunkirk",
  577922: "Tenet", 872585: "Oppenheimer",
  680: "Pulp Fiction", 278: "The Shawshank Redemption", 13: "Forrest Gump",
  550: "Fight Club", 603: "The Matrix", 280: "Terminator 2: Judgment Day",
  197: "Braveheart", 597: "Titanic",
  776503: "CODA", 490132: "Green Book", 496243: "Parasite",
  120: "The Lord of the Rings: The Fellowship of the Ring",
  121: "The Lord of the Rings: The Two Towers",
  122: "The Lord of the Rings: The Return of the King",
};

export const seedPin = (id: number): Pin => film(id, SEED_TITLES[id] ?? String(id));

export const presetIdsInUse = (used: (string | undefined)[]): Set<string> => new Set(used.filter((x): x is string => !!x));
