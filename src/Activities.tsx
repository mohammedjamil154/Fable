import { t as translate } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { img, useTmdb, type Kind, type Page, type Title } from "./tmdb";
import { keyOf, saveTitle, useData } from "./store";
import { Moon } from "./Bits";

type Pick = { id: number; kind: Kind; name: string };
const blank = { seen: [] as string[], liked: [] as Pick[], swipes: 0, battles: [] as string[], best: 0, done: [] as number[] };
const KEY = "fable";
const load = (): typeof blank => { try { return { ...blank, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return blank; } };
const trim = (n: typeof blank): typeof blank => ({ ...n, seen: n.seen.slice(-3000), liked: n.liked.slice(-500), battles: n.battles.slice(-1000) });
function useStore() {
  const [s, set] = useState(load);
  const ref = useRef(s);
  return [s, (c: Partial<typeof blank>) => {
    const n = trim({ ...ref.current, ...c });
    ref.current = n; set(n);
    try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* storage blocked */ }
  }] as const;
}
const nameOf = (t: Title) => t.title ?? t.name ?? "";
const year = (t: Title) => (t.release_date ?? t.first_air_date ?? "").slice(0, 4);
const Wait = ({ error }: { error?: string }) => <p role={error ? "alert" : "status"}>{translate(error ?? "Loading…")}</p>;
const rate = (t: Title) => t.vote_count ? `★ ${t.vote_average.toFixed(1)}` : translate("Not yet rated");

// Full-bleed artwork with the title laid over it.
const Shade = ({ t }: { t: Title }) => <div className="shade"><h3>{nameOf(t)} <span className="muted">{year(t)}</span></h3><p className="gold-text">{rate(t)}</p><p dir="auto" className="muted clamp">{t.overview}</p></div>;

const activities = [
  ["swipe", "Movie Swipe", "One title at a time. Like it or pass."],
  ["journey", "Movie Journey", "Follow a director or actor, film by film."],
  ["detective", "Movie Detective", "Name the title from stills and clues."],
  ["roulette", "Movie Roulette", "Set your limits and let chance choose."],
  ["battles", "Movie Battles", "Pick between two and build your ranking."],
] as const;

export function ActivityCards() {
  const backs = (useTmdb<Page>("trending/movie/week").data?.results ?? []).filter(t => t.backdrop_path);
  return <div className="acts">{activities.map(([k, n, d], i) => {
    const b = backs[i + 1]?.backdrop_path;
    return (<a key={k} className={"act" + (i === 0 ? " big" : "")} href={"#activities/" + k} style={b ? { backgroundImage: `linear-gradient(#0a090800,#0a0908f2 80%),url(${img(b, 780)})` } : undefined}>
      <span className="num">0{i + 1}</span><h3>{translate(n)}</h3><p>{translate(d)}</p><b>{translate("Play →")}</b></a>);
  })}</div>;
}

function useFilters() {
  const [kind, setKind] = useState<Kind>("movie");
  const [f, set] = useState({ genre: "", country: "", year: "", rating: "" });
  const genres = useTmdb<{ genres: { id: number; name: string }[] }>(`genre/${kind}/list`).data?.genres ?? [];
  const params: Record<string, string> = { sort_by: "popularity.desc", "vote_count.gte": "50" };
  if (f.genre) params.with_genres = f.genre;
  if (f.country) params.with_origin_country = f.country;
  if (f.year.length === 4) params[kind === "movie" ? "primary_release_year" : "first_air_date_year"] = f.year;
  if (f.rating) params["vote_average.gte"] = f.rating;
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const active = Object.values(f).filter(Boolean).length + (kind === "tv" ? 1 : 0);
  const ui = <details className="tune"><summary>{translate("Filters")}{active ? ` (${active})` : ""}</summary><div className="filters">
    <select aria-label={translate("Type")} value={kind} onChange={e => { setKind(e.target.value as Kind); set({ ...f, genre: "" }); }}><option value="movie">{translate("Movies")}</option><option value="tv">{translate("TV Shows")}</option></select>
    <select aria-label={translate("Genre")} value={f.genre} onChange={up("genre")}><option value="">{translate("All genres")}</option>{genres.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
    <select aria-label={translate("Country")} value={f.country} onChange={up("country")}><option value="">{translate("Any country")}</option>{[["US", "USA"], ["GB", "UK"], ["FR", "France"], ["IT", "Italy"], ["JP", "Japan"], ["KR", "South Korea"], ["IN", "India"]].map(([v, n]) => <option key={v} value={v}>{translate(n)}</option>)}</select>
    <input aria-label={translate("Year")} placeholder={translate("Year")} inputMode="numeric" maxLength={4} value={f.year} onChange={up("year")} />
    <select aria-label={translate("Minimum rating")} value={f.rating} onChange={up("rating")}><option value="">{translate("Any rating")}</option>{[6, 7, 8].map(n => <option key={n} value={n}>{n}+</option>)}</select>
  </div></details>;
  return { kind, params, ui };
}

const randomSwipePage = () => 1 + Math.floor(Math.random() * 15);

function Swipe() {
  const { kind, params, ui } = useFilters();
  const [page, setPage] = useState(randomSwipePage);
  const pkey = JSON.stringify(params);
  useEffect(() => setPage(randomSwipePage()), [pkey]);
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  const [s, save] = useStore();
  const { data, error } = useTmdb<Page>(`discover/${kind}`, { ...params, page: String(page) });
  const queue = data?.results.filter(x => !s.seen.includes(kind + x.id)) ?? [];
  const t = queue[0], next = queue[1];
  useEffect(() => {
    if (data && data.results.length > 0 && queue.length === 0 && page < Math.min(data.total_pages, 500)) setPage(current => current + 1);
  }, [data, queue.length, page]);
  useEffect(() => {
    if (data && data.results.length > 0 && queue.length === 0 && page < Math.min(data.total_pages, 500)) setPage(current => current + 1);
  }, [data, queue.length, page]);
  function choose(like: boolean) {
    if (!t) return;
    save({ seen: [...new Set([...s.seen, kind + t.id])], swipes: s.swipes + 1, liked: like ? [...s.liked, { id: t.id, kind, name: nameOf(t) }] : s.liked });
    setDx(0);
  }
  const act = useRef(choose); act.current = choose;
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.target instanceof Element && e.target.closest("input, select, textarea")) return; if (e.key === "ArrowRight") act.current(true); if (e.key === "ArrowLeft") act.current(false); };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  const end = () => { if (Math.abs(dx) > 90) choose(dx > 0); else setDx(0); start.current = null; };
  const art = (x: Title) => x.poster_path && <img src={img(x.poster_path, 780)} alt="" draggable={false} />;
  return (<>{ui}
    {!data ? <Wait error={error} /> : !t ? <div className="row center"><p>{translate("You’ve seen everything on this page.")}</p>{page < Math.min(data.total_pages, 500) && <button className="pill gold" onClick={() => setPage(page + 1)}>{translate("Show more")}</button>}</div> : <>
      <div className="stage">
        {next && <div className="swipecard under">{art(next)}</div>}
        <a key={t.id} className="swipecard" href={`#title/${kind}/${t.id}`} draggable={false} style={{ transform: `translateX(${dx}px) rotate(${dx / 24}deg)` }}
          onPointerDown={e => { start.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={e => start.current !== null && setDx(e.clientX - start.current)}
          onPointerUp={end} onPointerCancel={() => { start.current = null; setDx(0); }}
          onClickCapture={e => { if (Math.abs(dx) > 5) e.preventDefault(); }}>
          {art(t)}<Shade t={t} />
          <span className="stamp like" style={{ opacity: Math.min(1, Math.max(0, dx / 90)) }}>{translate("LIKE")}</span>
          <span className="stamp pass" style={{ opacity: Math.min(1, Math.max(0, -dx / 90)) }}>{translate("PASS")}</span>
        </a>
      </div>
      <div className="row center"><button className="round pass" aria-label={translate("Pass")} onClick={() => choose(false)}>✕</button><button className="round like" aria-label={translate("Like")} onClick={() => choose(true)}>♥</button></div>
    </>}
    <p className="muted center">{translate("{swipes} swipes · {liked} liked · drag the card or use the arrow keys", { swipes: s.swipes, liked: s.liked.length })}</p>
    <div className="row center"><button className="pill" onClick={() => { save({ seen: [] }); setPage(1); }}>{translate("Reset seen titles")}</button></div>
  </>);
}

function Roulette() {
  const { kind, params, ui } = useFilters();
  const [spin, setSpin] = useState({ page: 1, n: Math.random(), spun: false });
  const pkey = JSON.stringify(params);
  useEffect(() => setSpin(s => ({ ...s, page: 1, n: Math.random() })), [pkey]);
  const [rolling, setRolling] = useState(false);
  const [tick, setTick] = useState(0);
  const [stock, setStock] = useState<Title[]>([]);
  const { data, error } = useTmdb<Page>(`discover/${kind}`, { ...params, page: String(spin.page) });
  const d = useData();
  useEffect(() => { if (data?.results.length) setStock(data.results); }, [data]);
  useEffect(() => {
    if (!rolling) return;
    const i = setInterval(() => setTick(x => x + 1), 90), o = setTimeout(() => setRolling(false), 1400);
    return () => { clearInterval(i); clearTimeout(o); };
  }, [rolling]);
  const t = data?.results[Math.floor(spin.n * data.results.length)];
  const shown = rolling && stock.length ? stock[tick % stock.length] : t;
  const go = () => { setSpin({ page: 1 + Math.floor(Math.random() * Math.min(data?.total_pages ?? 1, 20)), n: Math.random(), spun: true }); setRolling(true); };
  const row = t && d.titles[keyOf(kind, t.id)];
  return (<>{ui}
    {!spin.spun ? <div className="reveal empty"><p>{translate("Set your limits above, then let chance choose tonight’s title.")}</p><button className="spinbtn" onClick={go}>{translate("Spin")}</button></div> :
      !shown ? <Wait error={error} /> : <div className={"reveal" + (rolling ? " rolling" : "")}>
        {(shown.backdrop_path ?? shown.poster_path) && <img src={img((shown.backdrop_path ?? shown.poster_path)!, 1280)} alt="" />}
        <div className="shade"><h2>{nameOf(shown)} <span className="muted">{year(shown)}</span></h2><p className="gold-text">{rate(shown)}</p>
          {!rolling && <><p dir="auto" className="clamp">{shown.overview}</p>
            <div className="row"><a className="pill gold" href={`#title/${kind}/${shown.id}`}>{translate("Details")}</a>
              <button className="pill" aria-pressed={!!row?.watchlist} onClick={() => t && saveTitle({ kind, tmdb_id: t.id, title: nameOf(t), poster_path: t.poster_path }, { watchlist: !row?.watchlist })}>{translate(row?.watchlist ? "In watchlist" : "Add to watchlist")}</button>
              <button className="pill" onClick={go}>{translate("Spin again")}</button></div></>}
        </div></div>}
    {data && !data.results.length && <p>{translate("Nothing matches. Loosen a filter and spin again.")}</p>}
  </>);
}

const randomPage = (pages = 15) => String(1 + Math.floor(Math.random() * Math.min(15, Math.max(1, pages))));

function Ranking({ battles }: { battles: string[] }) {
  const counts = battles.reduce<Record<string, number>>((o, n) => ({ ...o, [n]: (o[n] ?? 0) + 1 }), {});
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!top.length) return null;
  return <><h3>{translate("Battle ranking")}</h3><ol className="journey">{top.map(([n, c], i) => <li key={n}><span>{["🥇", "🥈", "🥉"][i] ?? i + 1 + "."} {n}</span><span className="muted">{translate("{count} wins", { count: c })}</span></li>)}</ol></>;
}

function Battles() {
  const [kind, setKind] = useState<Kind>("movie");
  const [page, setPage] = useState(randomPage);
  const [i, setI] = useState(0);
  const [s, save] = useStore();
  const [genre, setGenre] = useState("");
  const genres = useTmdb<{ genres: { id: number; name: string }[] }>(`genre/${kind}/list`).data?.genres ?? [];
  const { data, error } = useTmdb<Page>(`discover/${kind}`, { page, "vote_count.gte": "500", ...(genre && { with_genres: genre }) });
  const two = data?.results.slice(i, i + 2);
  return (<>
    <details className="tune"><summary>{translate("Filters")}</summary><div className="filters">
      <button className="pill" onClick={() => { setKind(kind === "movie" ? "tv" : "movie"); setGenre(""); setPage("1"); setI(0); }}>{translate(kind === "movie" ? "Switch to TV shows" : "Switch to movies")}</button>
      <select aria-label={translate("Genre")} value={genre} onChange={e => { setGenre(e.target.value); setPage("1"); setI(0); }}><option value="">{translate("All genres")}</option>{genres.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
    </div></details>
    <p className="muted center">{translate("Round {round}. Tap the one you’d rather watch.", { round: s.battles.length + 1 })}</p>
    {!two ? <Wait error={error} /> : two.length < 2 ? <p>{translate("Not enough titles here. Try another genre.")}</p> : <div className="duel">
      {two.map(t => <button key={t.id} className="duelcard" onClick={() => { save({ battles: [...s.battles, nameOf(t)] }); if (i + 4 > data!.results.length) { setPage(randomPage(data!.total_pages)); setI(0); } else setI(i + 2); }}>
        {t.poster_path && <img src={img(t.poster_path, 500)} alt="" draggable={false} />}
        <span className="shade"><b>{nameOf(t)}</b><i className="muted">{year(t)} · {rate(t)}</i></span></button>)}
      <span className="vs">VS</span></div>}
    <Ranking battles={s.battles} />
  </>);
}

function Detective() {
  const [page, setPage] = useState(randomPage);
  const [round, setRound] = useState({ i: Math.floor(Math.random() * 16), hints: 0, picked: 0 });
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [s, save] = useStore();
  const { data, error } = useTmdb<Page>("discover/movie", { page, "vote_count.gte": "1000" });
  if (!data) return <Wait error={error} />;
  const four = data.results.slice(round.i, round.i + 4);
  const answer = four[round.i % four.length];
  const clue = nameOf(answer).split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w.length > 2).reduce((o, w) => o.replace(new RegExp(w, "gi"), "____"), answer.overview);
  function guess(id: number) {
    const right = id === answer.id, n = right ? streak + 1 : 0;
    setRound({ ...round, picked: id }); setStreak(n);
    if (right) setScore(score + 3 - round.hints);
    if (n > s.best) save({ best: n });
  }
  const blur = round.picked ? 0 : [22, 10, 0][round.hints];
  return (<div className="case">
    <div className="row"><span className="badge">{translate("Score {score}", { score })}</span><span className="badge">{translate("Streak {streak}", { streak })}</span><span className="badge">{translate("Best {best}", { best: s.best })}</span></div>
    {answer.backdrop_path && <div className="still"><img src={img(answer.backdrop_path, 780)} alt={translate("Still from the mystery film")} style={{ filter: `blur(${blur}px) ${blur ? "grayscale(.6)" : ""}`, transform: blur ? "scale(1.1)" : "none" }} /></div>}
    <blockquote>{clue}</blockquote>
    {round.hints > 0 && <p className="gold-text">{translate("Released in {year}.", { year: year(answer) })}</p>}
    <div className="opts">{four.map(t => <button key={t.id} className={"opt" + (round.picked && t.id === answer.id ? " right" : round.picked === t.id ? " wrong" : "")} disabled={!!round.picked} onClick={() => guess(t.id)}>{nameOf(t)}</button>)}</div>
    {round.picked ? <div className="row"><button className="pill gold" onClick={() => { setPage(randomPage()); setRound({ i: Math.floor(Math.random() * 16), hints: 0, picked: 0 }); }}>{translate("Next case")}</button><a className="pill" href={`#title/movie/${answer.id}`}>{translate("See the film")}</a></div>
      : <button className="pill" disabled={round.hints > 1} onClick={() => setRound({ ...round, hints: round.hints + 1 })}>{translate("Give me a hint")}</button>}
  </div>);
}

type Credit = Title & { job?: string };
type Person = { id: number; name: string; profile_path?: string | null };
function Films({ person }: { person: Person }) {
  const { data, error } = useTmdb<{ cast: Credit[]; crew: Credit[] }>(`person/${person.id}/movie_credits`);
  const d = useData();
  const [, save] = useStore();
  const [shown, setShown] = useState(20);
  if (!data) return <Wait error={error} />;
  const directed = data.crew.filter(c => c.job === "Director");
  const byDirector = directed.length > 2, today = new Date().toISOString().slice(0, 10);
  const pool = (byDirector ? directed : data.cast.filter(c => c.vote_count >= 10)).filter(f => f.release_date && f.release_date <= today);
  const films = [...new Map(pool.map(f => [f.id, f])).values()].sort((a, b) => a.release_date!.localeCompare(b.release_date!));
  const isDone = (id: number) => !!d.titles[keyOf("movie", id)]?.watched_at;
  const done = films.filter(f => isDone(f.id)).length;
  const toggle = (f: Credit) => {
    const on = !isDone(f.id);
    saveTitle({ kind: "movie", tmdb_id: f.id, title: nameOf(f), poster_path: f.poster_path, meta: { year: year(f), genres: [], countries: [], makers: byDirector ? [person.name] : [], actors: [] } }, { watched_at: on ? new Date().toISOString() : null });
    save({ done: on ? [...new Set([...load().done, f.id])] : load().done.filter(x => x !== f.id) });
  };
  return (<>
    <div className="jhead">
      {person.profile_path ? <img className="avatar" src={img(person.profile_path, 185)} alt="" /> : <span className="avatar">🎬</span>}
      <div><h2>{person.name}</h2><p className="muted">{translate("{done} of {total} completed", { done, total: films.length })}</p></div>
      <Moon value={done} max={films.length} size={56} />
    </div>
    <ol className="timeline">{films.slice(0, shown).map(f => <li key={f.id} className={isDone(f.id) ? "seen" : ""}>
      <a href={`#title/movie/${f.id}`} className="tposter art">{f.poster_path && <img src={img(f.poster_path, 185)} alt="" loading="lazy" />}</a>
      <a href={`#title/movie/${f.id}`}><span className="muted">{year(f)}</span><p>{nameOf(f)}</p></a>
      <button className="tick" aria-label={translate("Mark {name} as watched", { name: nameOf(f) })} aria-pressed={isDone(f.id)} onClick={() => toggle(f)}>✓</button></li>)}</ol>
    {films.length > shown && <button className="pill" onClick={() => setShown(shown + 20)}>{translate("Show more")}</button>}
  </>);
}
function Journey() {
  const [query, setQuery] = useState("Christopher Nolan");
  const { data, error } = useTmdb<{ results: Person[] }>("search/person", { query });
  const person = data?.results[0];
  return (<>
    <form className="filters" onSubmit={e => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get("q")).trim(); if (q) setQuery(q); }}>
      <input name="q" placeholder={translate("Director or actor")} aria-label={translate("Director or actor")} /><button className="pill gold">{translate("Start journey")}</button>
    </form>
    {!data ? <Wait error={error} /> : !person ? <p>{translate("No one found by that name.")}</p> : <Films key={person.id} person={person} />}
  </>);
}

export function ActivityStats() {
  const [s] = useStore();
  return (<section><h2>{translate("Your activity")}</h2>
    <p>{translate("Swipes: {swipes}. Liked: {liked}. Battles: {battles}. Best Detective streak: {best}. Journey films done: {done}.", { swipes: s.swipes, liked: s.liked.length, battles: s.battles.length, best: s.best, done: s.done.length })}</p>
    {s.liked.length > 0 && <><h3>{translate("Recently liked")}</h3><ul>{s.liked.slice(-10).reverse().map(l => <li key={l.kind + l.id}><a href={`#title/${l.kind}/${l.id}`}>{l.name}</a></li>)}</ul></>}
    <Ranking battles={s.battles} />
  </section>);
}

const tools = { swipe: ["Movie Swipe", Swipe], journey: ["Movie Journey", Journey], detective: ["Movie Detective", Detective], roulette: ["Movie Roulette", Roulette], battles: ["Movie Battles", Battles] } as const;

export default function Activities({ tool }: { tool?: string }) {
  const found = tools[tool as keyof typeof tools];
  if (!found) return <><h1>{translate("Activities")}</h1><ActivityCards /></>;
  const [name, Tool] = found;
  return <><h1>{translate(name)}</h1><a href="#activities">{translate("← All activities")}</a><Tool key={tool} /></>;
}
