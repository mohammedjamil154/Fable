import { t as translate } from "./i18n";
import { useState, type FormEvent } from "react";
import { addRun, addToRun, deleteRun, keyOf, moveInRun, removeFromRun, renameRun, saveTitle, useData, type Pin, type Run } from "./store";
import { Moon, TitlePicker, pinOf } from "./Bits";

const has = (r: Run, p: Pin) => r.items.some(i => i.kind === p.kind && i.tmdb_id === p.tmdb_id);

// "Add to a run" on a title page.
export function RunPicker(t: Pin) {
  const d = useData();
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (!name) return;
    addToRun(addRun(name), t);
    e.currentTarget.reset();
  }
  return (<details><summary>{translate("Add to a run")}</summary>
    {d.runs.map(r => <label key={r.id} className="bar"><input type="checkbox" checked={has(r, t)} onChange={() => has(r, t) ? removeFromRun(r.id, t) : addToRun(r.id, t)} />{r.name}</label>)}
    <form className="filters" onSubmit={create}>
      <input name="name" placeholder={translate("New run name")} aria-label={translate("New run name")} maxLength={80} />
      <button className="pill">{translate("Create and add")}</button>
    </form>
  </details>);
}

function RunCard({ run }: { run: Run }) {
  const d = useData();
  const [adding, setAdding] = useState(false);
  const watched = (p: Pin) => !!d.titles[keyOf(p.kind, p.tmdb_id)]?.watched_at;
  const done = run.items.filter(watched).length;
  const queue = Object.values(d.titles).filter(t => t.watchlist && !has(run, t)).slice(0, 8);
  return (<div className="run">
    <div className="runhead">
      <Moon value={done} max={run.items.length} size={52} />
      <div>
        <input className="runname" aria-label={translate("Run name")} value={run.name} maxLength={80} onChange={e => renameRun(run.id, e.target.value)} />
        <p className="muted">{run.items.length ? `${translate("{done} of {total} watched", { done, total: run.items.length })}${done === run.items.length ? translate(". Run complete!") : ""}` : translate("Empty. Add your first title.")}</p>
      </div>
    </div>
    {run.items.length > 0 && <progress value={done} max={run.items.length} />}
    <ol className="runlist run-cards">{run.items.map((p, i) => {
      const isWatched = watched(p);
      return <li key={p.kind + p.tmdb_id} className={`run-item-card${isWatched ? " seen" : ""}`}>
        <div className="run-poster-wrap">
          <a href={`#title/${p.kind}/${p.tmdb_id}`} className="run-poster art">
            {p.poster_path ? <img src={p.poster_path.startsWith("http") ? p.poster_path : `https://image.tmdb.org/t/p/w185${p.poster_path}`} alt="" loading="lazy" /> : <span>FABLE</span>}
          </a>
          <button className="run-check" type="button" aria-label={translate("Mark {name} as watched", { name: p.title })} aria-pressed={isWatched} onClick={() => saveTitle(p, { watched_at: isWatched ? null : new Date().toISOString() })}><span aria-hidden="true">{isWatched ? "✓" : ""}</span></button>
        </div>
        <div className="run-item-copy">
          <span className="run-item-type">{translate(p.kind === "movie" ? "Film" : "TV")}</span>
          <a href={`#title/${p.kind}/${p.tmdb_id}`}><p>{p.title}</p></a>
          <span className="muted">{isWatched ? translate("Watched") : translate("Not watched")}</span>
        </div>
        <div className="run-item-actions">
          <button className="mini" aria-label={translate("Move {title} up", { title: p.title })} disabled={i === 0} onClick={() => moveInRun(run.id, i, i - 1)}>↑</button>
          <button className="mini" aria-label={translate("Move {title} down", { title: p.title })} disabled={i === run.items.length - 1} onClick={() => moveInRun(run.id, i, i + 1)}>↓</button>
          <button className="mini" aria-label={translate("Remove {title} from the run", { title: p.title })} onClick={() => removeFromRun(run.id, p)}>✕</button>
        </div>
      </li>;
    })}</ol>
    <div className="row">
      <button className="pill" aria-pressed={adding} onClick={() => setAdding(!adding)}>{translate(adding ? "Done adding" : "Add titles")}</button>
      <button className="pill" onClick={() => { if (confirm(translate("Delete the run “{name}”? Your watched titles stay saved.", { name: run.name }))) deleteRun(run.id); }}>{translate("Delete run")}</button>
    </div>
    {adding && <>
      <TitlePicker onPick={f => addToRun(run.id, pinOf(f))} />
      {queue.length > 0 && <><p className="muted">{translate("From your watchlist")}</p><div className="row">{queue.map(t => <button key={t.kind + t.tmdb_id} className="pill" onClick={() => addToRun(run.id, t)}>+ {t.title}</button>)}</div></>}
    </>}
  </div>);
}

// Profile: build your own run (an ordered list of titles) and tick off what you've watched.
export function MyRuns() {
  const d = useData();
  return (<section>
    <h2>{translate("Your runs ({count})", { count: d.runs.length })}</h2>
    <p className="muted">{translate("A run is your own ordered list of films or shows to get through. Tick a title and it counts as watched everywhere.")}</p>
    <form className="filters" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const n = String(f.get("name")).trim(); if (n) { addRun(n); e.currentTarget.reset(); } }}>
      <input name="name" placeholder={translate("Name a new run, like Studio Ghibli marathon")} aria-label={translate("New run name")} maxLength={80} />
      <button className="pill gold">{translate("Create run")}</button>
    </form>
    {d.runs.map(r => <RunCard key={r.id} run={r} />)}
  </section>);
}
