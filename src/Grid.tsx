import { t as translate } from "./i18n";
import { img, type Kind, type Title } from "./tmdb";
export default function Grid({ kind, titles }: { kind: Kind; titles: Title[]; variant?: "poster" | "landscape" }) {
  return <div className="grid">{titles.map(title => {
    const name = title.title ?? title.name ?? translate("Untitled");
    const year = (title.release_date ?? title.first_air_date ?? "").slice(0, 4);
    return <a key={title.id} className="card grid-card" href={`#title/${kind}/${title.id}`}>
      <div className="art poster card-media">
        {title.poster_path && <img src={img(title.poster_path)} alt="" loading="lazy" />}
        {title.vote_count > 0 && <span className="card-rating">★ {title.vote_average.toFixed(1)}</span>}
      </div>
      <div className="card-info">
        <p dir="auto" className="card-title">{name}</p>
        <p className="card-meta muted">{year} <span aria-hidden="true">·</span> {translate(kind === "movie" ? "Film" : "TV")}</p>
        <p dir="auto" className="muted clamp card-description">{title.overview || translate("No synopsis available.")}</p>
      </div>
    </a>;
  })}</div>;
}
