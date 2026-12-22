import { useEffect, useLayoutEffect, useState } from "react";
import { Header, TabBar, pages, type Page } from "./Nav";
import { useData } from "./store";
import { t } from "./i18n";
import { useMetaBackfill } from "./meta";
import Home from "./Home";
import Activities from "./Activities";
import Profile from "./Profile";
import Library from "./Library";
import TitlePage from "./TitlePage";

const read = (): Page => pages.find(p => "#" + p === location.hash.split(/[/?]/)[0]) ?? "home";

export default function App() {
  const { language } = useData();
  useMetaBackfill();
  const [page, setPage] = useState(read);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => { setPage(read()); setHash(location.hash); scrollTo(0, 0); };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.lang = language === "ar" ? "ar" : "en";
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);
  const title = hash.match(/^#title\/(movie|tv)\/(\d+)$/);
  return (<>
    <Header page={title ? "library" : page} />
    <main>{title ? <TitlePage key={hash} kind={title[1] as "movie" | "tv"} id={title[2]} /> : page === "library" ? <Library key={hash} /> : hash.startsWith("#activities") ? <Activities tool={hash.split("/")[1]} /> : page === "profile" ? <Profile /> : page === "home" ? <Home /> : (
      <section className="soon">
        <h1>{t(page[0].toUpperCase() + page.slice(1))}</h1>
        <p>{t("This page isn’t built yet. It comes in a later stage.")}</p>
        <a className="pill" href="#home">{t("Back to Home")}</a>
      </section>)}
    </main>
    <footer>{t("This product uses the TMDB API but is not endorsed or certified by TMDB.")}</footer>
    <TabBar page={title ? "library" : page} />
  </>);
}
