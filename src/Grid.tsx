import { t as translate } from "./i18n";
import { Icon } from "./Art";
import { keyOf, saveTitle, useData } from "./store";
import { img, titleName, type Kind, type Title } from "./tmdb";
import FanartImg from "./FanartImg";

export default function Grid({ kind, titles }: { kind: Kind; titles: Title[] }) {
  const { titles: saved } = useData();
  return <div className="lib-grid">{titles.map(title => {
    const name = titleName(title) || translate("Untitled");
    const year = (title.release_date ?? title.first_air_date ?? "").slice(0, 4);
    const on = !!saved[keyOf(kind, title.id)]?.watchlist;
    return <div key={title.id} className="tile">
      <a href={`#title/${kind}/${title.id}`}>
        <FanartImg kind={kind} id={title.id} src={title.poster_path ? img(title.poster_path) : null} />
        {title.vote_count > 0 && <span className="tile-rating"><i aria-hidden="true">★</i> {title.vote_average.toFixed(1)}</span>}
        <span className="tile-text"><strong><bdi>{name}</bdi></strong><small>{year ? `${year} · ` : ""}{translate(kind === "movie" ? "Film" : "TV")}</small></span>
      </a>
      <button type="button" aria-pressed={on} aria-label={translate(on ? "Remove {name} from your watchlist" : "Add {name} to your watchlist", { name })} onClick={() => saveTitle({ kind, tmdb_id: title.id, title: name, poster_path: title.poster_path }, { watchlist: !on })}><Icon name={on ? "saved" : "bookmark"} size={22} /></button>
    </div>;
  })}</div>;
}
