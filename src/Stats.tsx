import { t } from "./i18n";
import type { Saved } from "./store";

const tally = (values: string[]) => Object.entries(values.reduce<Record<string, number>>((o, v) => ({ ...o, [v]: (o[v] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

function Bars({ name, values }: { name: string; values: string[] }) {
  const top = tally(values).slice(0, 5);
  if (!top.length) return null;
  const max = top[0][1];
  return <section className="prog-card">
    <h3>{name}</h3>
    <div className="prog-bars">{top.map(([label, n]) =>
      <div className="prog-bar-row" key={label}>
        <span className="prog-bar-label">{t(label)}</span>
        <span className="prog-bar-track" role="img" aria-label={t("{label} ({count})", { label: t(label), count: n })}><i style={{ width: `${Math.max(4, Math.round(n / max * 100))}%` }} /></span>
        <b className="prog-bar-count">{n}</b>
      </div>)}
    </div>
  </section>;
}

export function runsFor(watched: Saved[]): [string, number, number][] {
  const meta = watched.flatMap(w => w.meta ? [w.meta] : []);
  const films = watched.filter(w => w.kind === "movie");
  return [
    ["Christopher Nolan: 10 films", films.filter(w => w.meta?.makers.includes("Christopher Nolan")).length, 10],
    ["1990s: 15 films", films.filter(w => w.meta?.year.startsWith("199")).length, 15],
    ["World tour: 10 countries", new Set(meta.flatMap(m => m.countries)).size, 10],
    ["First series completed", watched.filter(w => w.kind === "tv").length, 1],
    ["Century: 100 titles", watched.length, 100],
  ];
}

export default function Stats({ watched }: { watched: Saved[] }) {
  const meta = watched.flatMap(w => w.meta ? [w.meta] : []);
  const runs = runsFor(watched);
  return (<>
    <section className="prog-card">
      <h2>{t("Runs and achievements")}</h2>
      <div className="prog-runs">{runs.map(([n, have, goal]) => {
        const done = have >= goal;
        const pct = Math.min(100, Math.round(have / goal * 100));
        return <div className={`prog-run${done ? " done" : ""}`} key={n}>
          <div className="prog-run-top">
            <span className="prog-run-name">{t(n)}</span>
            <span className="prog-run-count">{t("{have} of {goal}", { have: Math.min(have, goal), goal })}</span>
          </div>
          <div className="prog-track" role="progressbar" aria-label={t(n)} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
          {done && <span className="prog-badge">✓ {t("Achieved")}</span>}
        </div>;
      })}
      </div>
    </section>
    <div className="prog-grid">
      <Bars name={t("Favourite genres")} values={meta.flatMap(m => m.genres)} />
      <Bars name={t("Decades")} values={meta.flatMap(m => m.year ? [m.year.slice(0, 3) + "0s"] : [])} />
      <Bars name={t("Directors and creators")} values={meta.flatMap(m => m.makers)} />
      <Bars name={t("Actors")} values={meta.flatMap(m => m.actors)} />
    </div>
  </>);
}
