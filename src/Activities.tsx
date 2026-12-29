import { t as translate } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { img, titleName, useTmdb, type Kind, type Page, type Title } from "./tmdb";
import { keyOf, saveTitle, useData } from "./store";
import { Moon } from "./Bits";
import { Icon } from "./Art";

type Pick = { id: number; kind: Kind; name: string };
const blank = { seen: [] as string[], liked: [] as Pick[], swipes: 0, battles: [] as string[], best: 0, done: [] as number[] };
const KEY = "fable";
const load = (): typeof blank => { try { return { ...blank, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return blank; } };
const trim = (n: typeof blank): typeof blank => ({ ...n, seen: n.seen.slice(-3000), liked: n.liked.slice(-500), battles: n.battles.slice(-1000) });
function useStore() {
  const [s, set] = useState(load);
  const ref = useRef(s);
  useEffect(() => {
    const on = () => { const n = load(); ref.current = n; set(n); };
    addEventListener("fable-activity-changed", on);
    return () => removeEventListener("fable-activity-changed", on);
  }, []);
  return [s, (c: Partial<typeof blank>) => {
    const n = trim({ ...ref.current, ...c });
    ref.current = n; set(n);
    try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* storage blocked */ }
    dispatchEvent(new Event("fable-activity-changed"));
  }] as const;
}
const nameOf = titleName;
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
      <div className="row center swipe-actions"><button className="round pass" aria-label={translate("Pass")} onClick={() => choose(false)}><Icon name="close" size={26} /></button><button className="round like" aria-label={translate("Like")} onClick={() => choose(true)}><Icon name="heart" size={28} /></button></div>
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

function Battles() {
  const [kind, setKind] = useState<Kind>("movie");
  const [page, setPage] = useState(randomPage);
  const [i, setI] = useState(0);
  const [s, save] = useStore();
  const [genre, setGenre] = useState("");
  const [mode, setMode] = useState<"endless" | "knockout">("endless");
  const [size, setSize] = useState(8);
  const [bracket, setBracket] = useState<Title[] | null>(null);
  const [koIndex, setKoIndex] = useState(0);
  const [koWinners, setKoWinners] = useState<Title[]>([]);
  const genres = useTmdb<{ genres: { id: number; name: string }[] }>(`genre/${kind}/list`).data?.genres ?? [];
  const { data, error } = useTmdb<Page>(`discover/${kind}`, { page, "vote_count.gte": "500", ...(genre && { with_genres: genre }) });
  const two = data?.results.slice(i, i + 2);
  const koPair = bracket ? [bracket[koIndex], bracket[koIndex + 1]] as const : null;
  const koChampion = bracket && bracket.length === 1 ? bracket[0] : null;
  const koRoundName = bracket ? (bracket.length === 2 ? translate("Final") : bracket.length === 4 ? translate("Semi-finals") : translate("Quarter-finals")) : "";
  const resetBracket = () => { setBracket(null); setKoIndex(0); setKoWinners([]); };
  const startKnockout = () => {
    const pool = (data?.results ?? []).filter(t => t.poster_path);
    if (pool.length < size) return;
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, size);
    setBracket(shuffled); setKoIndex(0); setKoWinners([]);
  };
  const pickKo = (winner: Title) => {
    if (!bracket) return;
    save({ battles: [...s.battles, nameOf(winner)] });
    const winners = [...koWinners, winner];
    setKoWinners(winners);
    if (koIndex + 2 < bracket.length) setKoIndex(koIndex + 2);
    else { setBracket(winners); setKoIndex(0); setKoWinners([]); }
  };
  const duelCard = (t: Title, onPick: () => void) => <button key={t.id} className="duelcard" onClick={onPick}>
    {t.poster_path && <img src={img(t.poster_path, 500)} alt="" draggable={false} />}
    <span className="shade"><b>{nameOf(t)}</b><i className="muted">{year(t)} · {rate(t)}</i></span></button>;
  return (<>
    <details className="tune"><summary>{translate("Filters")}</summary><div className="filters">
      <button className="pill" onClick={() => { setKind(kind === "movie" ? "tv" : "movie"); setGenre(""); setPage("1"); setI(0); resetBracket(); }}>{translate(kind === "movie" ? "Switch to TV shows" : "Switch to movies")}</button>
      <select aria-label={translate("Genre")} value={genre} onChange={e => { setGenre(e.target.value); setPage("1"); setI(0); resetBracket(); }}><option value="">{translate("All genres")}</option>{genres.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
    </div></details>
    <div className="segment battle-mode" role="group" aria-label={translate("Movie Battles")}>
      <button aria-pressed={mode === "endless"} onClick={() => { setMode("endless"); resetBracket(); }}>{translate("Endless battles")}</button>
      <button aria-pressed={mode === "knockout"} onClick={() => { setMode("knockout"); resetBracket(); }}>{translate("Knockout")}</button>
    </div>
    {mode === "endless" ? <>
      <p className="muted center">{translate("Round {round}. Tap the one you’d rather watch.", { round: s.battles.length + 1 })}</p>
      {!two ? <Wait error={error} /> : two.length < 2 ? <p>{translate("Not enough titles here. Try another genre.")}</p> : <div className="duel">
        {two.map(t => duelCard(t, () => { save({ battles: [...s.battles, nameOf(t)] }); if (i + 4 > data!.results.length) { setPage(randomPage(data!.total_pages)); setI(0); } else setI(i + 2); }))}
        <span className="vs">VS</span></div>}
    </> : !data ? <Wait error={error} /> : !bracket ? <div className="ko-start">
      <p className="muted center">{translate("Pick a bracket size, then tap your winner in each duel until one champion remains.")}</p>
      <div className="segment ko-size" role="group" aria-label={translate("Knockout")}>
        {[4, 8, 16].map(n => <button key={n} aria-pressed={size === n} onClick={() => setSize(n)}>{translate("{count} titles", { count: n })}</button>)}
      </div>
      {(data.results.filter(t => t.poster_path).length < size) && <p className="muted center">{translate("Not enough titles here. Try another genre.")}</p>}
      <div className="row center"><button className="pill gold" disabled={data.results.filter(t => t.poster_path).length < size} onClick={startKnockout}>{translate("Start knockout")}</button></div>
    </div> : koChampion ? <div className="ko-champion">
      <Icon name="trophy" size={44} />
      <p className="gold-text">{translate("Champion")}</p>
      <h2>{nameOf(koChampion)}</h2>
      <p className="muted center">{translate("Your champion is {name}.", { name: nameOf(koChampion) })}</p>
      <div className="row center"><a className="pill gold" href={`#title/${kind}/${koChampion.id}`}>{translate("Details")}</a><button className="pill" onClick={() => { resetBracket(); }}>{translate("Play again")}</button></div>
    </div> : koPair && koPair[0] && koPair[1] ? <>
      <p className="muted center">{translate("Knockout: {round} · {left} left. Tap the one you’d rather watch.", { round: koRoundName, left: bracket!.length - koWinners.length })}</p>
      <div className="duel">{[koPair[0], koPair[1]].map(t => duelCard(t, () => pickKo(t)))}<span className="vs">VS</span></div>
    </> : <p>{translate("Not enough titles here. Try another genre.")}</p>}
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
  const clueWords = [answer.title ?? answer.name ?? "", titleName(answer)].flatMap(n => n.split(/[^\p{L}\p{M}\p{N}]+/u)).filter(w => w.length > 2);
  const clue = clueWords.reduce((o, w) => o.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "____"), answer.overview);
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
  const cells: [string, number][] = [
    [translate("Swipes"), s.swipes],
    [translate("Liked"), s.liked.length],
    [translate("Battles"), s.battles.length],
    [translate("Best Detective streak"), s.best],
    [translate("Journey films done"), s.done.length],
  ];
  return (<section className="prog-card"><h2>{translate("Your activity")}</h2>
    <dl className="prog-counters prog-counters-inline">{cells.map(([label, value]) => <div key={label}><dd>{value}</dd><dt>{label}</dt></div>)}</dl>
    {s.liked.length > 0 && <><h3>{translate("Recently liked")}</h3><ul className="prog-liked">{s.liked.slice(-10).reverse().map(l => <li key={l.kind + l.id}><a href={`#title/${l.kind}/${l.id}`}>{l.name}</a></li>)}</ul></>}
  </section>);
}

const tools = { swipe: ["Movie Swipe", Swipe], journey: ["Movie Journey", Journey], detective: ["Movie Detective", Detective], roulette: ["Movie Roulette", Roulette], battles: ["Movie Battles", Battles] } as const;

export default function Activities({ tool }: { tool?: string }) {
  const found = tools[tool as keyof typeof tools];
  if (!found) return <>
    <section className="banner banner-small"><h1>{translate("Activities")}</h1><p>{translate("Five ways to find your next watch.")}</p></section>
    <ActivityCards />
  </>;
  const [name, Tool] = found;
  return <>
    <div className="cine-bar"><a className="cine-back" href="#activities" aria-label={translate("Back")}><Icon name="back" /></a><h1>{translate(name)}</h1></div>
    <Tool key={tool} />
  </>;
}
