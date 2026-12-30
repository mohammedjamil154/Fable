import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { Header, TabBar, pages, type Page } from "./Nav";
import { useData } from "./store";
import { t } from "./i18n";
import { useMetaBackfill } from "./meta";
import Home from "./Home";
import Activities from "./Activities";
import Profile, { SettingsPage } from "./Profile";
import Library from "./Library";
import TitlePage from "./TitlePage";
import Archive from "./Archive";
import WatchPage from "./WatchPage";
import AuthGate from "./AuthGate";
import { getSessionKey, restoreSession, subscribeSession } from "./auth";

const read = (): Page => location.hash.split(/[/?]/)[0] === "#archive" ? "archive" : pages.find(p => "#" + p === location.hash.split(/[/?]/)[0]) ?? "home";

export default function App() {
  const { language, theme, customTheme } = useData();
  const sessionKey = useSyncExternalStore(subscribeSession, getSessionKey, () => "none");
  useEffect(() => { void restoreSession(); }, []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = language === "ar" ? "ar" : "en";
    root.dir = language === "ar" ? "rtl" : "ltr";
    const active = theme === "custom" || theme === "thmanyah" ? theme : "classic";
    root.dataset.theme = active;
    if (active === "custom" && customTheme) {
      const hex = (v: string, fallback: string) => /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
      const bg = hex(customTheme.bg, "#090604"), panel = hex(customTheme.panel, "#130e0a"), text = hex(customTheme.text, "#f1e2cf"), accent = hex(customTheme.accent, "#d6a564");
      const mix = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;
      root.style.setProperty("--bg", bg);
      root.style.setProperty("--panel", panel);
      root.style.setProperty("--ink", text);
      root.style.setProperty("--text", text);
      root.style.setProperty("--muted", mix(text, 72));
      root.style.setProperty("--soft", mix(text, 72));
      root.style.setProperty("--accent", accent);
      root.style.setProperty("--accent-soft", accent);
      root.style.setProperty("--gold", accent);
      root.style.setProperty("--line", mix(accent, 25));
      root.style.setProperty("--rule", mix(text, 15));
    } else {
      ["--bg", "--panel", "--ink", "--text", "--muted", "--soft", "--accent", "--accent-soft", "--gold", "--line", "--rule"].forEach(k => root.style.removeProperty(k));
    }
  }, [language, theme, customTheme]);
  if (sessionKey === "none") return <AuthGate />;
  return <Shell key={sessionKey} />;
}

function Shell() {
  useMetaBackfill();
  const [page, setPage] = useState(read);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => { setPage(read()); setHash(location.hash); scrollTo(0, 0); };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const watch = hash.match(/^#watch\/(movie|tv)\/(\d+)$/);
  const title = hash.match(/^#title\/(movie|tv)\/(\d+)$/);
  const view = watch ? "watch" : title ? "title" : hash.startsWith("#settings") ? "settings" : page === "profile" ? (hash.startsWith("#profile/runs") ? "runs" : hash.startsWith("#profile/run/") ? "run" : "profile") : "";
  return (<div className={view ? `cine cine-${view}` : "cine"}>
    <Header page={watch || title ? "library" : page === "archive" ? "profile" : page} />
    <main>{watch ? <WatchPage key={hash} kind={watch[1] as "movie" | "tv"} id={watch[2]} /> : title ? <TitlePage key={hash} kind={title[1] as "movie" | "tv"} id={title[2]} /> : hash.startsWith("#settings") ? <SettingsPage section={hash.split("/")[1]} /> : page === "library" ? <Library key={hash} /> : hash.startsWith("#activities") ? <Activities tool={hash.split("/")[1]} /> : page === "archive" ? <Archive /> : page === "profile" ? <Profile key={hash} route={hash.slice("#profile".length)} /> : page === "home" ? <Home /> : (
      <section className="soon">
        <h1>{t(page[0].toUpperCase() + page.slice(1))}</h1>
        <p>{t("This page isn’t built yet. It comes in a later stage.")}</p>
        <a className="pill" href="#home">{t("Back to Home")}</a>
      </section>)}
    </main>
    <TabBar page={watch || title ? "library" : page === "archive" ? "profile" : page} />
  </div>);
}
