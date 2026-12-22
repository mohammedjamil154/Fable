import { t } from "./i18n";
import type { Saved } from "./store";

const tally = (values: string[]) => Object.entries(values.reduce<Record<string, number>>((o, v) => ({ ...o, [v]: (o[v] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

function Bars({ name, values }: { name: string; values: string[] }) {
  const top = tally(values).slice(0, 5);
  if (!top.length) return null;
  return <div><h3>{name}</h3>{top.map(([label, n]) => <label key={label} className="bar">{t(label)} ({n})<progress value={n} max={top[0][1]} /></label>)}</div>;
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
    <section><h2>{t("Runs and achievements")}</h2>{runs.map(([n, have, goal]) =>
      <label key={n} className="bar">{t("{name}: {have} of {goal}{achieved}", { name: t(n), have: Math.min(have, goal), goal, achieved: have >= goal ? ", achieved" : "" })}<progress value={Math.min(have, goal)} max={goal} /></label>)}
    </section>
    <section className="cards">
      <Bars name={t("Favourite genres")} values={meta.flatMap(m => m.genres)} />
      <Bars name={t("Decades")} values={meta.flatMap(m => m.year ? [m.year.slice(0, 3) + "0s"] : [])} />
      <Bars name={t("Directors and creators")} values={meta.flatMap(m => m.makers)} />
      <Bars name={t("Actors")} values={meta.flatMap(m => m.actors)} />
    </section>
  </>);
}
