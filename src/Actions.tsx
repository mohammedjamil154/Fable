import { t } from "./i18n";
import { keyOf, saveTitle, useData, type Meta, type Pin, type Saved } from "./store";

type Base = Pin & { meta?: Meta | null };
const blank = { watchlist: false, favourite: false, watched_at: null, rating: null };

export default function Actions(base: Base) {
  const row: Saved = useData().titles[keyOf(base.kind, base.tmdb_id)] ?? { ...base, ...blank };
  const save = (change: Partial<Saved>) => saveTitle(base, change);
  const toggle = (on: boolean, label: string, onLabel: string, change: Partial<Saved>) =>
    <button className={"pill" + (on ? " gold" : "")} aria-pressed={on} onClick={() => save(change)}>{t(on ? onLabel : label)}</button>;

  return (<div className="actions">
    <div className="row">
      {toggle(row.watchlist, "Add to watchlist", "In watchlist", { watchlist: !row.watchlist })}
      {toggle(!!row.watched_at, "Mark as watched", "Watched", { watched_at: row.watched_at ? null : new Date().toISOString() })}
      {toggle(row.favourite, "Add to favourites", "Favourite", { favourite: !row.favourite })}
    </div>
    <select aria-label={t("Your rating")} value={row.rating ?? ""} onChange={e => save({ rating: e.target.value ? Number(e.target.value) : null })}>
      <option value="">{t("Your rating")}</option>
      {Array.from({ length: 10 }, (_, i) => <option key={i} value={10 - i}>{t("{rating} out of 10", { rating: 10 - i })}</option>)}
    </select>
  </div>);
}
