import { t } from "./i18n";
import { getLanguage, useData } from "./store";
import { img } from "./tmdb";

export const pages = ["home", "library", "activities", "profile"] as const;
export type Page = (typeof pages)[number];

const icons: Record<Page, string> = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  library: "M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4",
  activities: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.700 19.4l1.200-6-4.500-4.1 6-.7z",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.600-6 8-6s8 2 8 6",
};

const Links = ({ page, withIcons = false }: { page: Page; withIcons?: boolean }) => <>{pages.map(p =>
  <a key={p} href={"#" + p} aria-current={p === page ? "page" : undefined}>
    {withIcons && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[p]} /></svg>}
    {t(p[0].toUpperCase() + p.slice(1))}</a>)} </>;

export const Header = ({ page }: { page: Page }) => {
  const { avatar } = useData().profile;
  return (
    <header>
      <a className="logo" href="#home" aria-label={getLanguage() === "ar" ? "FABLE - الرئيسية" : "FABLE home"}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M15 2a10 10 0 1 0 7 15A8 8 0 0 1 15 2z"/></svg>
        <span>FABLE</span>
      </a>
      <nav className="top"><Links page={page} /></nav>
      <div className="hactions">
        <a className="search" href="#library?focus=1">{t("Search")}</a>
        <a className="me" href="#profile" aria-label={t("Profile")}>
          {avatar.type === "emoji" ? avatar.value : <img src={avatar.type === "poster" ? img(avatar.value, 92) : avatar.value} alt="" />}
        </a>
      </div>
    </header>
  );
};

export const TabBar = ({ page }: { page: Page }) => <nav className="tabs"><Links page={page} withIcons /></nav>;
