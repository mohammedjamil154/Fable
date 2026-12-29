import { t } from "./i18n";
import { keyOf, saveTitle, useData, type Meta, type Pin, type Saved } from "./store";

type Base = Pin & { meta?: Meta | null };
const blank = { watchlist: false, favourite: false, watched_at: null, rating: null };
const actionIcons = { watchlist: "M12 3v18M5 8h14M7 13h10M9 18h6", watched: "M5 12l4 4L19 6", favourite: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" };

export default function Actions(base: Base) {
  const row: Saved = useData().titles[keyOf(base.kind, base.tmdb_id)] ?? { ...base, ...blank };
  const save = (change: Partial<Saved>) => saveTitle(base, change);
  const toggle = (kind: keyof typeof actionIcons, on: boolean, label: string, onLabel: string, change: Partial<Saved>) =>
    <button className={"action-icon" + (on ? " active" : "")} aria-pressed={on} onClick={() => save(change)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={actionIcons[kind]} /></svg><span>{t(on ? onLabel : label)}</span></button>;

  return (<div className="actions">
    <div className="row">
      {toggle("watchlist", row.watchlist, "Add to watchlist", "In watchlist", { watchlist: !row.watchlist })}
      {toggle("watched", !!row.watched_at, "Mark as watched", "Watched", { watched_at: row.watched_at ? null : new Date().toISOString() })}
      {toggle("favourite", row.favourite, "Add to favourites", "Favourite", { favourite: !row.favourite })}
    </div>
    <select aria-label={t("Your rating")} value={row.rating ?? ""} onChange={e => save({ rating: e.target.value ? Number(e.target.value) : null })}>
      <option value="">{t("Your rating")}</option>
      {Array.from({ length: 10 }, (_, i) => <option key={i} value={10 - i}>{t("{rating} out of 10", { rating: 10 - i })}</option>)}
    </select>
  </div>);
}
